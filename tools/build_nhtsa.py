"""Builds the offline NHTSA data from a vPICList_lite_*.sql dump (PostgreSQL).
Usage: python3 build_nhtsa.py dump.sql ../public/nhtsa

What goes into the data (the same rules as vpic.spvindecode_core in the dump itself):
  * VIN patterns for every public element except the service ones (26, 27, 29, 39);
  * formula patterns: keys with "#", the value comes from the VIN characters themselves (trailer length, axles and so on);
  * engine properties by engine model name (enginemodelpattern);
  * Vehicle Specs: equipment by make, model, year and vehicle type (ABS, ESC, airbags, dimensions…);
  * defaults for the vehicle type (defaultvalue).
Parsing the dump takes about a minute; with VPIC_CACHE=file.pickle the first run only saves the parsed tables,
the second (with the same VPIC_CACHE) builds the data from them. VPIC_NOW=YYYY-MM-DD fixes the WMI publication date.
The output is deterministic: the same dump gives byte-identical files.
"""
import sys, collections, json, os, re, shutil, datetime
SRC = sys.argv[1] if len(sys.argv) > 1 else 'vPICList_lite.sql'
OUT = sys.argv[2] if len(sys.argv) > 2 else '../public/nhtsa'
# "today" date for publicavailabilitydate; can be fixed for a reproducible build
NOW = os.environ.get('VPIC_NOW') or datetime.date.today().isoformat()
WANT = {'pattern', 'element', 'wmi', 'wmi_vinschema', 'vinschema', 'make', 'model', 'make_model', 'manufacturer', 'country', 'vehicletype', 'enginemodel',
        'enginemodelpattern', 'vindescriptor', 'vinexception', 'wmi_make', 'vehiclespecschema', 'vehiclespecschema_model', 'vehiclespecschema_year',
        'vspecschemapattern', 'vehiclespecpattern', 'grossvehicleweightrating', 'defaultvalue'}
def parse(src):
    T = {}; COLS = {}; cur = None
    for line in open(src, encoding='utf-8', errors='replace'):
        if cur is None:
            if line.startswith('COPY vpic.'):
                nm = line.split('(')[0].replace('COPY vpic.', '').strip()
                cols = [c.strip().strip('"') for c in line[line.index('(') + 1:line.index(')')].split(',')]
                cur = nm if nm in WANT or cols == ['id', 'name'] else '__skip__'   # plus every "id — name" lookup
                if cur != '__skip__': T[cur] = []; COLS[cur] = cols
        elif line.startswith('\\.'): cur = None
        elif cur != '__skip__': T[cur].append([unesc(x) for x in line.rstrip('\n').split('\t')])
    return T, COLS
# the COPY text format escapes special characters with a backslash (\r, \n, \t, \\); \N is NULL, leave it alone
ESC = {'b': '\b', 'f': '\f', 'n': '\n', 'r': '\r', 't': '\t', 'v': '\v', '\\': '\\'}
def unesc(x):
    if '\\' not in x or x == '\\N': return x
    return re.sub(r'\\([bfnrtv\\]|[0-7]{1,3}|x[0-9A-Fa-f]{1,2})', lambda m: ESC.get(m.group(1)) or (chr(int(m.group(1)[1:], 16)) if m.group(1)[0] == 'x' else chr(int(m.group(1), 8))), x)
# VPIC_CACHE=file.pickle: parsed tables are saved and read back on the next build (parsing the dump is the slowest part)
CACHE = os.environ.get('VPIC_CACHE')
if CACHE and os.path.exists(CACHE):
    import pickle
    with open(CACHE, 'rb') as f: T, COLS = pickle.load(f)
else:
    T, COLS = parse(SRC)
    if CACHE:
        import pickle
        with open(CACHE, 'wb') as f: pickle.dump((T, COLS), f, protocol=pickle.HIGHEST_PROTOCOL)
        print('tables saved to', CACHE); sys.exit(0)
NA = '\\N'
def d(x): return None if x == NA else x
def days(ts):
    if not ts or ts == NA: return 0
    y, m, dd = int(ts[:4]), int(ts[5:7]), int(ts[8:10]); return (datetime.date(y, m, dd) - datetime.date(2015, 1, 1)).days
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT + '/shards'); os.makedirs(OUT + '/specs')
def dump(path, obj):
    with open(f'{OUT}/{path}', 'w', encoding='utf-8') as f: f.write(json.dumps(obj, ensure_ascii=False, separators=(',', ':')))
    return os.path.getsize(f'{OUT}/{path}')
dump('exceptions.json', sorted(r[1] for r in T['vinexception'] if r[2] == 't'))

# --- elements
ELEM = {int(r[0]): r for r in T['element']}
EC = COLS['element']
def ecol(r, name): return r[EC.index(name)]
# the original set (before the extension): pattern order and labels are built from it so old decodings do not change
CORE = {28, 34, 38, 5, 14, 15, 9, 13, 11, 12, 71, 125, 21, 18, 24, 66, 64, 37, 63, 25, 75, 77, 31, 76, 10, 135, 126, 67, 62, 17, 146}
# every public element with decoding, except the service ones (26 make, 27 manufacturer, 29 year, 39 vehicle type are handled separately)
used_el = {int(r[3]) for r in T['pattern']} | {int(r[3]) for r in T['vehiclespecpattern']} | {int(r[2]) for r in T['enginemodelpattern']}
KEEP = {i for i, r in ELEM.items() if d(ecol(r, 'decode')) and ecol(r, 'isprivate') != 't' and i not in (26, 27, 29, 39) and i in used_el}
print('elements:', len(KEEP), '| new among them:', len(KEEP - CORE))

# --- WMI
W = {}   # id -> row
for r in T['wmi']:
    pub = d(r[8])
    if pub and pub[:10] <= NOW: W[r[0]] = r
vs_ok = {r[0] for r in T['vinschema'] if r[5] != 't'}
wvs = collections.defaultdict(list)
for r in T['wmi_vinschema']:
    if r[1] in W and r[2] in vs_ok: wvs[r[1]].append((int(r[3]) if d(r[3]) else 0, int(r[4]) if d(r[4]) else 0, r[2]))

# --- patterns by scheme: schema -> key -> [(el, attr, ts, core_order)]
groups = collections.defaultdict(lambda: collections.defaultdict(list))
used_schema = {s for v in wvs.values() for _, _, s in v}
n_formula = 0
for n, r in enumerate(T['pattern']):   # dump order: the key order in the shards depends on it
    el = int(r[3])
    if r[1] in used_schema and el in KEEP:
        if '#' in r[2]: n_formula += 1
        groups[r[1]][r[2].upper()].append((el, r[4].strip(), max(days(r[5]), days(r[6])), n))
print('schemes with patterns:', len(groups), 'of', len(used_schema), '| formula patterns:', n_formula)

# --- scheme order and shards: by WMI, alphabetically
wmi_order = sorted(W.values(), key=lambda r: r[1])
schema_pos = {}; order = []
for r in wmi_order:
    for _, _, s in sorted(wvs.get(r[0], [])):
        if s not in schema_pos and s in groups: schema_pos[s] = len(order); order.append(s)

def shard_rows(s):
    """Pattern rows of a scheme. Keys with original elements come first and in the old order,
    and the key timestamp is computed from them: this keeps the decoding of the original fields unchanged."""
    rows = []
    for key, pairs in groups[s].items():
        core = [p for p in pairs if p[0] in CORE]
        extra = [p for p in pairs if p[0] not in CORE]
        ts = max(p[2] for p in (core or extra))
        rows.append(((0, core[0][3]) if core else (1, extra[0][3]), key, ts, core + extra))
    rows.sort(key=lambda x: x[0])   # keys with original elements, by their first appearance in the dump, as before
    return rows

def shard_json(schemas):
    strs = {}; S = []
    def si(a):
        if a not in strs: strs[a] = len(S); S.append(a)
        return strs[a]
    G = []
    for s in schemas:
        items = []
        for _, key, ts, pairs in shard_rows(s):
            row = [key, ts]
            for e, a, _, _ in pairs: row += [e, si(a)]
            items.append(row)
        G.append([schema_pos[s], items])
    return {'s': S, 'g': G}
shards = []; cur = []; cursz = 0
for s in order:
    sz = sum(len(k) + 12 * len(p) for k, p in groups[s].items())
    if cur and cursz + sz > 220000: shards.append(cur); cur = []; cursz = 0
    cur.append(s); cursz += sz
if cur: shards.append(cur)
shard_of = {}
total = 0
for i, sch in enumerate(shards):
    total += dump(f'shards/{i:03d}.json', shard_json(sch))
    for s in sch: shard_of[s] = i
print('shards:', len(shards), '| bytes:', total)

# --- WMI index
def has_core(s): return any(p[0] in CORE and '#' not in k for k, ps in groups[s].items() for p in ps)
IDX = {}
for r in wmi_order:
    sc = []
    for yf, yt, s in sorted(wvs.get(r[0], [])):
        # fifth element 0: the scheme has no patterns of original elements (only trailers, axles…); the number generator skips those
        if s in shard_of: sc.append([yf, yt, shard_of[s], schema_pos[s]] + ([] if has_core(s) else [0]))
    IDX[r[1]] = [int(r[2]), int(r[3]) if d(r[3]) else 0, int(r[4]) if d(r[4]) else 0, int(r[9]) if d(r[9]) else 0, int(r[7]) if d(r[7]) else 0, sc]
print('index.json', dump('index.json', IDX), 'WMI:', len(IDX))

# --- Vehicle Specs: scheme -> patterns [[key el, attr…], [el, attr, ts…]]
vss = {r[0]: r for r in T['vehiclespecschema'] if r[6] != 't'}
vss_models = collections.defaultdict(set)
for r in T['vehiclespecschema_model']:
    if r[1] in vss: vss_models[r[1]].add(int(r[2]))
vss_years = collections.defaultdict(set)
for r in T['vehiclespecschema_year']:
    if r[1] in vss: vss_years[r[1]].add(int(r[2]))
vsp_schema = {r[0]: r[1] for r in T['vspecschemapattern'] if r[1] in vss}
spat = collections.defaultdict(lambda: ([], []))
for r in sorted(T['vehiclespecpattern'], key=lambda r: int(r[0])):
    p = r[1]
    if p not in vsp_schema: continue
    el = int(r[3])
    if el not in KEEP: continue   # private elements (NCSA) are invisible to the public decoder
    if r[2] == 't': spat[p][0].append((el, r[4].strip()))
    else: spat[p][1].append((el, r[4].strip(), max(days(r[5]), days(r[6]))))
# the procedure never applies a pattern without keys (it selects by IsKey = true); a key with a private element never matches
priv_key = {r[1] for r in T['vehiclespecpattern'] if r[2] == 't' and int(r[3]) not in KEEP}
by_schema = collections.defaultdict(list)
for p in sorted(spat, key=int):
    keys, vals = spat[p]
    if keys and vals and p not in priv_key: by_schema[vsp_schema[p]].append((keys, vals))
spec_order = sorted(by_schema, key=int)
spec_shards = []; cur = []; cursz = 0
for s in spec_order:
    sz = sum(20 * (len(k) + len(v)) for k, v in by_schema[s])
    if cur and cursz + sz > 220000: spec_shards.append(cur); cur = []; cursz = 0
    cur.append(s); cursz += sz
if cur: spec_shards.append(cur)
SPEC_IDX = collections.defaultdict(list)   # model -> [[make, vehicle type, [years], shard, scheme index]]
stotal = 0
for i, sch in enumerate(spec_shards):
    strs = {}; S = []
    def si(a):
        if a not in strs: strs[a] = len(S); S.append(a)
        return strs[a]
    G = []
    for j, s in enumerate(sch):
        pats = []
        for keys, vals in by_schema[s]:
            kr = []; vr = []
            for e, a in keys: kr += [e, si(a)]
            for e, a, ts in vals: vr += [e, si(a), ts]
            pats.append([kr, vr])
        G.append(pats)
        r = vss[s]
        for m in sorted(vss_models[s]): SPEC_IDX[str(m)].append([int(r[1]), int(r[4]), sorted(vss_years[s]), i, j])
    stotal += dump(f'specs/{i:03d}.json', {'s': S, 'g': G})
stotal += dump('specs/index.json', dict(sorted(SPEC_IDX.items(), key=lambda x: int(x[0]))))
print('Vehicle Specs: schemes', len(spec_order), '| patterns', sum(len(v) for v in by_schema.values()), '| shards', len(spec_shards), '| bytes', stotal)

# --- lookups
mm = {}
for r in T['make_model']: mm.setdefault(r[2], r[1])   # modelid -> makeid
make = {r[0]: r[1] for r in T['make']}; model = {r[0]: r[1] for r in T['model']}
need_models = {a for s in groups.values() for pairs in s.values() for e, a, _, _ in pairs if e == 28}
need_make = {mm[m] for m in need_models if m in mm} | {r[3] for r in W.values() if d(r[3])} | {r[1] for r in T['wmi_make'] if r[0] in W} | {r[3] for r in W.values()} \
    | {vss[s][1] for s in spec_order}
mfr = {r[0]: r[1] for r in T['manufacturer']}
need_mfr = {r[2] for r in W.values()}
wmi_make = collections.defaultdict(list)
for r in T['wmi_make']:
    if r[0] in W: wmi_make[W[r[0]][1]].append(int(r[1]))
def simple(t): return {r[0]: r[1] for r in T[t]}
def ordered(dct): return dict(sorted(dct.items(), key=lambda x: (len(x[0]), x[0])))
L = {'make': ordered({k: make[k] for k in need_make if k in make}), 'mfr': ordered({k: mfr[k] for k in need_mfr if k in mfr}),
     'model': ordered({m: [model[m], int(mm[m]) if m in mm else 0] for m in need_models if m in model}),
     'wmiMake': dict(sorted(wmi_make.items())),
     'country': simple('country'), 'vtype': {r[0]: r[1] for r in T['vehicletype']}}
# value lookup for every element with a lookup table (body, drive, airbags, ABS…)
for el in sorted(KEEP):
    lt = d(ecol(ELEM[el], 'lookuptable'))
    if not lt or el == 28: continue
    tab = lt.lower()
    if tab in T and tab not in ('make', 'model'): L[str(el)] = simple(tab)
    else: print('no table', lt, 'for element', el)
# elements: [name, group, data type]
L['el'] = {str(el): [ecol(ELEM[el], 'name'), d(ecol(ELEM[el], 'groupname')) or '', ecol(ELEM[el], 'datatype')] for el in sorted(KEEP)}
# engines: name -> extra pairs (original elements first, as before)
em = {r[0]: r[1] for r in T['enginemodel']}
EM = collections.defaultdict(list)
for r in sorted(T['enginemodelpattern'], key=lambda r: int(r[2]) not in CORE):   # stable: dump order within groups
    if int(r[2]) in KEEP: EM[em[r[1]].strip().lower()].append([int(r[2]), r[3].strip()])
L['engmodel'] = dict(sorted(EM.items()))
L['desc'] = {r[1]: int(r[2]) for r in T['vindescriptor']}
# defaults for the vehicle type (vPIC adds them last when the element is not decoded); "0" in lookups = Not Applicable, skipped
DEF = collections.defaultdict(list)
for r in sorted(T['defaultvalue'], key=lambda r: int(r[0])):
    if d(r[3]) and r[3] != '0' and int(r[1]) in KEEP: DEF[r[2]].append([int(r[1]), r[3]])
L['defaults'] = dict(sorted(DEF.items(), key=lambda x: int(x[0])))
print('lookup.json', dump('lookup.json', L), '| models', len(L['model']), 'makes', len(L['make']), 'manufacturers', len(L['mfr']))
tot = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
print('TOTAL bytes:', tot)
