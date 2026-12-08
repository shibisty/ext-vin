// Comparing the offline decoder with the live vPIC API. The fixtures/vpic-api.json fixture was taken on 2026-11-11 with requests to
// https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVin/<VIN>?format=json: [element id, value, value id].
// The numbers are chosen to cover cars, trucks, trailers, buses and a motorcycle.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nhtsaDecode, type NhtsaResult } from '../src/nhtsa';

const API: Record<string, [number, string, string][]> = JSON.parse(readFileSync(new URL('./fixtures/vpic-api.json', import.meta.url), 'utf8'));
// service elements (make, manufacturer, year, vehicle type, error codes) and displacement/power converted into other units
const SKIP = new Set([26, 27, 29, 39, 142, 143, 144, 156, 191, 196, 204, 11, 12, 21, 125]);
// main elements -> NhtsaResult field
const FIELDS: Record<number, keyof NhtsaResult> = { 28: 'model', 34: 'series', 38: 'trim', 5: 'body', 14: 'doors', 15: 'drive', 9: 'cyl', 18: 'engModel', 24: 'fuel',
  66: 'fuel2', 64: 'engCfg', 135: 'turbo', 126: 'elec', 67: 'fuelInj', 62: 'valve', 37: 'trans', 63: 'speeds', 25: 'gvwr', 75: 'plantCountry', 77: 'plantState',
  31: 'plantCity', 76: 'plantCompany', 10: 'dest', 146: 'engMfr', 13: 'dispL', 71: 'hp' };
// known differences: the live database was edited after the 2026-10 dump (the Bentley plant address moved from "Note" to "Plant Address")
const KNOWN: Record<string, number[]> = { SJAAJ4ZV3LC383265: [114], SJAAR5ZV8LC726439: [114] };

const norm = (v: string): string => {
  const t = v.trim();
  return /^\d+(\.\d+)?$/.test(t) ? String(Math.round(parseFloat(t) * 10) / 10) : t.toLowerCase();
};
function ours(nh: NhtsaResult): Map<number, Set<string>> {
  const m = new Map<number, Set<string>>();
  const add = (el: number, v: unknown) => {
    if (v == null || v === '') return;
    const s = m.get(el) || new Set<string>(); s.add(norm(String(v))); m.set(el, s);
  };
  for (const [el, k] of Object.entries(FIELDS)) add(+el, k === 'hp' ? String(nh.hp || '').split('–')[0] : nh[k]);
  for (const x of nh.extra || []) add(x.el, x.value);
  return m;
}

describe('comparison with the vPIC API', () => {
  for (const [vin, rows] of Object.entries(API)) {
    it(vin, async () => {
      const nh = (await nhtsaDecode(vin))!;
      const mine = ours(nh);
      const theirs = new Map<number, Set<string>>();
      for (const [el, v] of rows) {
        if (SKIP.has(el) || v === 'Not Applicable') continue;
        const s = theirs.get(el) || new Set<string>(); s.add(norm(v)); theirs.set(el, s);
      }
      const diff: string[] = [];
      for (const [el, s] of theirs) {
        if ((KNOWN[vin] || []).includes(el)) continue;
        const o = mine.get(el);
        if (!o) diff.push(`нет ${el}: ${[...s].join(' | ')}`);
        else if ([...s].sort().join('\n') !== [...o].sort().join('\n')) diff.push(`${el}: api ${[...s].join(' | ')} / наш ${[...o].join(' | ')}`);
      }
      // extra: what the API does not return (except displacement and power, which the API converts into other units)
      for (const el of mine.keys()) if (!theirs.has(el) && !SKIP.has(el) && !(KNOWN[vin] || []).includes(el) && el !== 13 && el !== 71) diff.push(`лишнее ${el}`);
      expect(diff).toEqual([]);
    });
  }
});
