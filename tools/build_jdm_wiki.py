"""Chassis codes of Japanese models (型式) from the Japanese Wikipedia (CC BY-SA 4.0).
Usage: python3 build_jdm_wiki.py sources/jawiki-models-<date>.json ../src/data/jdm-wiki.ts

The source is a JSON collected through the MediaWiki API from the articles of the categories "トヨタの車種", "日産の車種" and so on:
{fetched, pages: {title: {maker, revid, ts, en, boxes: [{head, name, sub, sale, prod, code}]}}},
where boxes are the fields of the "Infobox 自動車のスペック表" infoboxes (車名, 車名補, 販売期間, 製造期間, 型式) and the section heading above the infobox.
Each infobox gives chassis codes (BNR34, ZZT231, JB64W…) and years on sale; the model is the English article title
(interlanguage link), otherwise the Japanese one; the generation comes from the section heading ("5代目").
"""
import json, re, sys
SRC, OUT = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else None)
d = json.load(open(SRC, encoding='utf-8'))
BRAND = {'トヨタの車種': 'Toyota', '日産の車種': 'Nissan', 'ホンダの車種': 'Honda', 'マツダの車種': 'Mazda', 'スバルの車種': 'Subaru',
         '三菱の車種': 'Mitsubishi', 'スズキの車種': 'Suzuki', 'ダイハツの車種': 'Daihatsu', 'レクサスの車種': 'Lexus'}
KANJI_NUM = {'初': 1, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10}

def clean(s):
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    s = re.sub(r'<ref[^>/]*/>', '', s)
    s = re.sub(r'<ref[^>]*>.*?</ref>', '', s, flags=re.S)
    s = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', s)
    s = re.sub(r'\{\{[^{}]*\}\}', ' ', s)
    s = re.sub(r'<[^>]+>', ' ', s)
    s = s.translate(str.maketrans('ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺ０１２３４５６７８９－／', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/'))
    return s

# Chassis code: 1–5 Latin letters, 1–3 digits, up to 3 letters at the end (BNR34, ZZT231, JB64W, NA6CE, CT9A, R35).
# "#" in Wikipedia is any digit: "NCP6#" = NCP60, NCP61, NCP65; such codes are kept as is, the decoder matches them as a pattern.
# A leading "*" is a Toyota series ("*X10#" from "X100系"): 1–3 engine letters before the series letter.
# The certification prefix ("GF-", "DBA-", "E-") is cut off. Shorthands like "ZZT230/231", "AE85/86" are expanded.
TOKEN = re.compile(r'(?<![A-Za-z0-9])(?:[A-Z0-9]{1,4}-)?([A-Z]{1,5})(\d{1,3}#{0,2}|\d?#{1,2})([A-Z]{0,3})(?![a-z0-9])')
SLASH = re.compile(r'/([A-Z]{0,5})(\d{1,3}#{0,2})([A-Z]{0,3})(?![a-z0-9])')
def codes_in(text, need_kata=False):
    """Codes from text. need_kata: only with "型" after the code (for headings and free text)."""
    out = []
    t = clean(text)
    # "SCP/NCP/NLP1#型" is a numeric tail shared by several letter parts: SCP1#, NCP1#, NLP1#
    t = re.sub(r'(?<![A-Z0-9])((?:[A-Z]{2,5}/)+)([A-Z]{2,5})(\d{1,3}#{0,2}[A-Z]{0,3})',
               lambda m: '/'.join(x + m.group(3) for x in m.group(1).rstrip('/').split('/') + [m.group(2)]), t)
    for m in TOKEN.finditer(t):
        code = m.group(1) + m.group(2) + m.group(3)
        tail = t[m.end():m.end() + 12]
        if need_kata and not re.match(r'(?:/[A-Z0-9]+)*型', tail): continue
        # "E30系", "X100系" are series (a family of codes at Toyota), not chassis codes; series are handled separately
        if len(m.group(1)) == 1 and re.match(r'(?:/[A-Z]?\d+)*系', tail): continue
        if len(code) < 3: continue
        out.append(code)
        # "/231" or "/KPGC10" after a code
        pos = m.end()
        while (s := SLASH.match(t, pos)):
            out.append((s.group(1) or m.group(1)) + s.group(2) + s.group(3))
            pos = s.end()
    # letter codes of Subaru and others ("GDB型", "VAB型") only before "型"
    for m in re.finditer(r'(?<![A-Za-z0-9-])([A-Z]{3,4})型', t):
        out.append(m.group(1))
    return out

NOT_CODE = {'MT', 'AT', 'CVT', 'DOHC', 'SOHC', 'SUV', 'FF', 'FR', 'MR', 'RR', 'AWD', 'PS', 'RPM', 'GT', 'JPN', 'USA', 'EV', 'HV', 'PHEV'}
def years(*texts):
    ys = []
    for t in texts:
        for y in re.findall(r'(?<!\d)((?:19|20)\d\d)年', t or ''): ys.append(int(y))
    if not ys: return ''
    open_end = any(re.search(r'(現在|販売中|-\s*$|－\s*$|–\s*$)', clean(t or '')) for t in texts if t)
    a, b = min(ys), max(ys)
    if open_end and a == b: return f'{a}–'
    return f'{a}' if a == b else f'{a}–{b}'
def generation(head, sub):
    t = clean(head) + ' ' + clean(sub)
    if re.search(r'初代', t): return 1
    m = re.search(r'(\d+|[一二三四五六七八九十]+)代目', t)
    if not m: return None
    g = m.group(1)
    if g.isdigit(): return int(g)
    if g == '初': return 1
    if g.startswith('十'): return 10 + (KANJI_NUM.get(g[1:], 0) if len(g) > 1 else 0)
    return KANJI_NUM.get(g)

# Make by the English article title when it is another make (Mitsuoka Viewt in the Nissan category is a Mitsuoka)
MAKES = ['Toyota', 'Lexus', 'Nissan', 'Datsun', 'Infiniti', 'Prince', 'Honda', 'Acura', 'Mazda', 'Subaru', 'Mitsubishi', 'Suzuki', 'Daihatsu',
         'Mitsuoka', 'Isuzu', 'Hino', 'Scion', 'Eunos', 'Autozam', 'Efini']
def english_name(title, pages):
    """English name: its own, otherwise that of the "parent" article ("日産・マーチ K12" -> "日産・マーチ" -> Nissan March) with a note in brackets"""
    p = pages[title]
    if p.get('en'): return re.sub(r'\s*\((car|automobile|vehicle)\)$', '', p['en'])
    best = None
    for t, q in pages.items():
        if q.get('en') and t != title and title.startswith(t) and (best is None or len(t) > len(best)): best = t
    if not best: return None
    rest = title[len(best):].strip(' ・()（）')
    rest = re.sub(r'\(?\d+代目\)?', '', rest).strip()   # the generation is taken separately (from the article heading)
    base = re.sub(r'\s*\((car|automobile|vehicle)\)$', '', pages[best]['en'])
    return f'{base} ({rest})' if rest and not re.search(r'[\u3040-\u30ff\u4e00-\u9fff]', rest) else base

def merge_years(a, b):
    ys = [int(x) for x in re.findall(r'\d{4}', a + ' ' + b)]
    open_end = a.endswith('–') or b.endswith('–')
    lo, hi = min(ys), max(ys)
    return f'{lo}–' if open_end else (f'{lo}' if lo == hi else f'{lo}–{hi}')

M = {}
stats = {'pages': 0, 'boxes': 0, 'codes': 0, 'ja_names': 0}
for title, p in sorted(d['pages'].items()):
    brand = BRAND.get(p['maker'] or '')
    if not brand: continue
    stats['pages'] += 1
    name = english_name(title, d['pages'])
    if name:
        first = name.split(' ')[0]
        if first in MAKES: brand = first
    else:
        name = title; stats['ja_names'] += 1
    tgen = re.search(r'(\d+)代目', title)
    base = re.split(r'[ （(]', title.split('・', 1)[-1])[0]
    for b in p['boxes']:
        # an infobox of another car inside the article (the tuned "トムス・T020" in the MR2 article): skip
        nm = clean(b['name']).strip()
        if nm and base and base not in nm and b['head'].startswith('==='): stats['skipped'] = stats.get('skipped', 0) + 1; continue
        found = []
        for f in ('code', 'sub'): found += codes_in(b[f])
        found += codes_in(b['head'], need_kata=True)
        found = [c for c in dict.fromkeys(found) if c not in NOT_CODE and not re.fullmatch(r'[A-Z]+\d{4}', c)]
        # "E5#", "R3#" (one letter and "#") are series too: in a real code engine letters come before the letter (TE51, YR30)
        found = [('*' + c) if re.fullmatch(r'[A-Z]\d+#', c) else c for c in found]
        # Toyota often gives a series instead of a code: "X100系" = every X10x code (JZX100, GX100…), "E100系" = AE101, CE100…
        # Three-digit series only: two-digit ones ("H10系", the first HiAce) would match modern codes like ANH10.
        if brand in ('Toyota', 'Lexus'):
            for sm in re.finditer(r'(?<![A-Z0-9])([A-Z])(\d{2})0系', clean(b['sub']) + ' ' + clean(b['head'])):
                found.append(f'*{sm.group(1)}{sm.group(2)}#')
            found = list(dict.fromkeys(found))
        if not found: continue
        stats['boxes'] += 1
        y = years(b['sale'], b['prod']) or years(b['head'])
        g = generation(b['head'], b['sub']) or (int(tgen.group(1)) if tgen else None)
        for c in found:
            e = [brand, name, g or 0, y, title, p['revid']]
            lst = M.setdefault(c, [])
            same = next((x for x in lst if x[1] == e[1] and x[2] == e[2]), None)
            if not same: lst.append(e)
            elif y and same[3] != y: same[3] = merge_years(same[3], y)   # several infoboxes of one model (Evolution VII, VIII, IX)
            stats['codes'] += 1
# the article-wide infobox (no generation, years over the whole model history) is not needed when a generation infobox has the same code
for c, lst in M.items():
    with_gen = {e[4] for e in lst if e[2]}
    M[c] = [e for e in lst if e[2] or e[4] not in with_gen]
print(stats, 'codes:', len(M), file=sys.stderr)
if OUT:
    rev = {t: p['revid'] for t, p in d['pages'].items()}
    head = ("// Chassis codes of Japanese models (型式) from the Japanese Wikipedia (CC BY-SA 4.0): \"Infobox 自動車のスペック表\" infoboxes\n"
            f"// in the make category articles, data as of {d['fetched'][:10]}. Built by tools/build_jdm_wiki.py; source in tools/sources. See NOTICE.txt\n"
            "import type { Dict } from './types';\n"
            "/** code -> [make, model (English Wikipedia article title, or the Japanese one), generation (0 = none), years on sale, ja.wikipedia article] */\n")
    out = {c: [e[:5] for e in v] for c, v in sorted(M.items())}
    open(OUT, 'w', encoding='utf-8').write(head + 'export const JDM_WIKI: Dict<[string, string, number, string, string][]> = ' +
                                            json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
else:
    json.dump(M, sys.stdout, ensure_ascii=False)
