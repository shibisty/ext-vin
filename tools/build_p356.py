#!/usr/bin/env python3
"""Builds src/data/p356.ts — Porsche 356 chassis number ranges from the official Porsche Classic parts catalogues
(KAT071 "356/356A 1950–1959" and KAT072 "356B/356C 1960–1965", V-Pages / ORDER-INFO, section VEHICLE IDENT.NR.).

The PDFs are not stored in the project. Get the text with `pdftotext -layout file.pdf file.txt`.
Run: python3 tools/build_p356.py kat071.txt kat072.txt > src/data/p356.ts

Taken: the "model, body, model year, number>number" lines of the summaries before the engine number tables. KAT071 has two summaries
(by engine type and the final "VEHICLE IDENT.-NOS.-SUMMARY") that disagree on years in places: both are kept,
the decoder shows every match. An open "number>" range ends at the next known block start.
"""
import json
import re
import sys

LINE = re.compile(r'^\s*\*?\s*(356(?: [ABC])?)\s{1,}(.+?)\s{2,}(\d\d)\s+(\d{4,6})(?:(>)(\d{4,6})?)?(?:\s|$)')


def body(s):
    s = re.sub(r'\s+', ' ', s.strip()).replace('SPEDDSTER', 'SPEEDSTER').replace('540.1/T.2)', '540.1(T.2)')
    t = re.search(r'\(T\.?(\d)\)', s)
    base = re.sub(r'\s*540(?:\.1)?\s*', ' ', re.sub(r'\(T\.?\d\)', '', s)).strip()
    base = {'COUPE': 'Coupe', 'CABRIO': 'Cabrio', 'SPEEDSTER': 'Speedster', 'ROADSTER': 'Roadster', 'HARDTOP': 'Hardtop',
            'CONVERTIBLE D': 'Convertible D', 'COUPE -KARMANN-': 'Coupe (Karmann)', 'HARDTOP -KARMANN-': 'Hardtop (Karmann)',
            'CABRIO (GLAESER-HEUER)': 'Cabrio (Gläser-Heuer)', 'COUPE/CABRIO': 'Coupe / Cabrio'}[base]
    return base + (f' T{t.group(1)}' if t else '')


def read(path):
    out, src = [], path.rsplit('/', 1)[-1][:6].upper()
    for line in open(path, encoding='utf-8', errors='replace'):
        if 'ENGINE NO.' in line: break  # what follows are engine and transmission numbers
        m = LINE.match(line)
        if not m: continue
        model, b, my, a, gt, z = m.groups()
        if '/' in b and b.split()[0] not in ('COUPE/CABRIO',): continue
        out.append([int(a), int(z) if z else None if gt else int(a), model, body(b), 1900 + int(my), src])
    return out


rows = []
for p in sys.argv[1:]:
    for r in read(p):
        if r not in rows: rows.append(r)
# pdftotext gives line continuations ("05411>05600" under the previous line) separately: read them here
for p in sys.argv[1:]:
    prev = None
    for line in open(p, encoding='utf-8', errors='replace'):
        if 'ENGINE NO.' in line: break
        m = LINE.match(line)
        if m: prev = m.groups(); continue
        c = re.match(r'^\s{30,}(\d{5,6})>(\d{5,6})\s*$', line)
        if c and prev:
            model, b, my = prev[:3]
            r = [int(c.group(1)), int(c.group(2)), model, body(b), 1900 + int(my), p.rsplit('/', 1)[-1][:6].upper()]
            if r not in rows: rows.append(r)
starts = sorted({r[0] for r in rows})
for r in rows:
    if r[1] is None:
        nxt = [s for s in starts if s > r[0]]
        r[1] = min(nxt[0] - 1, r[0] + 9999) if nxt else r[0] + 9999
rows.sort(key=lambda r: (r[0], r[1], r[4], r[3]))
print('// Porsche 356 chassis number ranges (1950–1965) from the Porsche Classic parts catalogues KAT071 and KAT072 (V-Pages).')
print('// Built by tools/build_p356.py, see NOTICE.txt. [start, end, model, body, model year, catalogue]')
print('export const P356: [number, number, string, string, number, string][] = ' + json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + ';')
