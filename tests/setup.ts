// Shared test setup: the NHTSA database is read from disk (public/nhtsa), not through fetch.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setJsonLoader } from '../src/nhtsa';
import { useMitchell } from '../src/decode';
import { MITCHELL } from '../src/mitchell';

// from the project root: in happy-dom import.meta.url is not a file URL
const PUBLIC = resolve(process.cwd(), 'public') + '/';

/** JSON loader for tests: paths like './nhtsa/…' are read from public/ */
export const diskLoader = async (path: string): Promise<unknown> => JSON.parse(await readFile(PUBLIC + path.replace(/^\.\//, ''), 'utf8'));

setJsonLoader(diskLoader);
// the golden snapshot was taken with the Mitchell 1 reference enabled; tests without it disable the package themselves (tests/mitchell.test.ts)
useMitchell(MITCHELL);

/** Deterministic Math.random (the same LCG as in the snapshot script) */
export function seedRandom(seed: number): () => void {
  const orig = Math.random;
  let s = seed;
  Math.random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  return () => { Math.random = orig; };
}

/** The date of the golden snapshot: model year rules depend on the current year */
export const GOLDEN_DATE = new Date('2026-11-10T21:00:00Z');
