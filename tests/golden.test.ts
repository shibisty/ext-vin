// Comparison with the golden snapshot. The snapshot (fixtures/golden.json) was taken from the original JS version before the TypeScript port
// with the same set of numbers (fixtures/vins.json + 60 generated) and the same seed. Any difference = a change in behaviour.
// If the behaviour changes on purpose: UPDATE_GOLDEN=1 npm test rewrites the fixture from the current code.
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { decodeLocal } from '../src/decode';
import { generateVin, isCheckException, nhtsaDecode } from '../src/nhtsa';
import { explainPositions, explainSegments, jdmRules, positionTitles, sourcesOf } from '../src/explain';
import { setLang, tr } from '../src/i18n';
import { cellHint, explainHidden, newRound } from '../src/game';
import { GOLDEN_DATE, seedRandom } from './setup';

const FIXTURE = new URL('./fixtures/golden.json', import.meta.url);
const FIXED: string[] = JSON.parse(readFileSync(new URL('./fixtures/vins.json', import.meta.url), 'utf8'));
const REGIONS = ['any', 'na', 'eu', 'as'];

interface Golden { date: string; records: (Record<string, unknown> | null)[]; rounds: unknown[] }

// JSON round trip: undefined fields disappear the same way as when the snapshot was saved
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x));

async function build(): Promise<Golden> {
  const restore = seedRandom(20261110);
  try {
    const vins: (string | null)[] = [...FIXED];
    for (let i = 0; i < 60; i++) { const r = await generateVin({ region: REGIONS[i % 4] }); vins.push(r ? r.vin : null); }
    const records: Golden['records'] = [];
    for (const [idx, v] of vins.entries()) {
      if (!v) { records.push(null); continue; }
      const d = decodeLocal(v);
      const rec: Record<string, unknown> = { v, local: d };
      let titles: string[] = [], sources: string[] = [];
      if (d.jdm) { rec.rules = jdmRules(d); rec.sources = sources = sourcesOf(d, null, 'jdm'); }
      else if (d.legacy) { rec.titles = titles = explainSegments(d.vin, d.segments, d.rows, d.format); rec.sources = sources = sourcesOf(d, null, 'legacy'); }
      else if (d.partial || !d.errors.length) {
        const n = await nhtsaDecode(d.partial ? d.vin.padEnd(17, '*') : d.vin);
        rec.nh = n;
        if (!d.partial) rec.exc = await isCheckException(d.vin);
        rec.titles = titles = positionTitles(explainPositions(d.vin, d, n));
        if (!d.partial) rec.sources = sources = sourcesOf(d, n, 'iso');
      }
      if (idx < FIXED.length) { setLang('en'); rec.en = [...titles, ...sources, ...(d.errors || [])].map(t => tr(t)); setLang('ru'); }
      records.push(plain(rec));
    }
    const rounds = [];
    for (let i = 0; i < 4; i++) {
      const r = await newRound({ region: REGIONS[i] });
      rounds.push(r && plain({ vin: r.vin, hidden: r.hidden, info: r.info, explain: explainHidden(r), hints: r.hidden.map(p => cellHint(r, p)) }));
    }
    return { date: GOLDEN_DATE.toISOString().slice(0, 10), records, rounds };
  } finally { restore(); }
}

describe('matches the original JS version', () => {
  let actual: Golden;
  let expected: Golden;
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(GOLDEN_DATE);
    actual = await build();
    if (process.env.UPDATE_GOLDEN) writeFileSync(FIXTURE, JSON.stringify(actual));
    expected = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  }, 120_000);
  afterAll(() => { vi.useRealTimers(); });

  it('the generator yields the same sequence of numbers', () => {
    expect(actual.records.map(r => r && r.v)).toEqual(expected.records.map(r => r && r.v));
  });
  it('the set covers every kind of number', () => {
    const kinds = new Set(expected.records.map(r => {
      const d = r && (r.local as { jdm?: boolean; legacy?: boolean; partial?: boolean; errors: string[] });
      return !d ? 'none' : d.jdm ? 'jdm' : d.legacy ? 'legacy' : d.partial ? 'partial' : d.errors.length ? 'error' : 'iso';
    }));
    expect([...kinds].sort()).toEqual(expect.arrayContaining(['error', 'iso', 'jdm', 'legacy', 'partial']));
  });
  // one test per number: a difference shows exactly which VIN diverged
  for (let i = 0; i < FIXED.length + 60; i++) {
    it(`record ${i}`, () => {
      expect(actual.records[i]).toEqual(expected.records[i]);
    });
  }
  it('game rounds', () => {
    expect(actual.rounds).toEqual(expected.rounds);
  });
});
