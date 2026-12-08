"""WMI dictionary from the Wikipedia article "Vehicle identification number" (section "List of common WMI", CC BY-SA 4.0).
Usage: python3 build_wmi_wiki.py sources/wikipedia-vin-<revid>.json ../src/data/wmi-wiki.ts
The source file is JSON {title, revid, timestamp, source, text} with the article wiki markup (downloaded through the MediaWiki API).
When a code has several rows (e.g. SAD: Daimler until 1987 and Jaguar SUV), the values are joined with "; ".
Small manufacturers ("SA9 048") are written with six characters: WMI + VIN characters 12–14.
"""
import json, re, sys
SRC = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else None
d = json.load(open(SRC, encoding='utf-8'))
t = d['text']
t = t[t.index('==List of common WMI=='):t.index('==See also==')]

def strip_templates(s):
    while True:
        n = re.sub(r'\{\{[^{}]*\}\}', '', s)
        if n == s: return n
        s = n
def clean(s):
    s = re.sub(r'<ref[^>/]*/>', '', s)
    s = re.sub(r'<ref[^>]*>.*?</ref>', '', s, flags=re.S)
    s = strip_templates(s)
    s = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', s)          # [[link|text]] -> text
    s = re.sub(r'\[https?://\S+ ([^\]]*)\]', r'\1', s)                # [url text] -> text
    s = re.sub(r"'{2,}", '', s)
    s = re.sub(r'<br\s*/?>', ' ', s)
    s = re.sub(r'<[^>]+>', '', s)
    s = s.replace('&nbsp;', ' ').replace('&ndash;', '–')
    s = re.sub(r',?\s*see also:.*$', '', s)                          # "Porsche car, see also: …" is a link to an article, not a name
    return re.sub(r'\s+', ' ', s).strip()

M = {}
for row in re.split(r'\n\|-[^\n]*', t):
    row = row.strip('\n')
    if not row.startswith('|') or row.startswith('|}'): continue
    # cells separated by "||" on one line or one per line ("|cell")
    cells = [c.strip() for c in (row[1:].split('||') if '||' in row else re.split(r'\n\|', row[1:]))]
    if len(cells) < 2: continue
    head = clean(cells[0])
    small = re.fullmatch(r'([A-Z0-9]{2}9) (\d{3})', head)       # small manufacturer: "SA9 048" -> key SA9048 (characters 1–3 and 12–14)
    if small: codes = [small.group(1) + small.group(2)]
    else:
        codes = re.findall(r'\b[A-Z0-9]{2,3}\b', head)
        if not codes or re.sub(r'[\s,/]', '', head) != ''.join(codes): continue
    rest = cells[1:]
    if len(rest) >= 2: rest = rest[1:]                                   # country column (with or without rowspan)
    last = rest[-1]
    name = clean(last.split('|', 1)[1] if re.match(r'\s*(rowspan|colspan|style)\s*=', last) else last)
    if not name: continue
    for c in codes:
        if c in M:
            if name not in M[c].split('; '): M[c] += '; ' + name
        else: M[c] = name
print('codes:', len(M), file=sys.stderr)
if OUT:
    head = (f"// WMI dictionary from the Wikipedia article \"Vehicle identification number\", section \"List of common WMI\" (CC BY-SA 4.0),\n"
            f"// revision {d['revid']} of {d['timestamp'][:10]}: {d['source']}. Built by tools/build_wmi_wiki.py; several rows per code are joined with \"; \".\n"
            f"// Names are kept in English: they are manufacturer names. See NOTICE.txt\n"
            f"import type {{ Dict }} from './types';\n")
    open(OUT, 'w', encoding='utf-8').write(head + 'export const WMI_WIKI: Dict = ' + json.dumps(dict(sorted(M.items())), ensure_ascii=False, separators=(',', ':')) + ';\n')
else:
    json.dump(M, sys.stdout, ensure_ascii=False)
