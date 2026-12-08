import { describe, expect, it } from 'vitest';
import { generateVin, isCheckException, keyPositions, nhtsaDecode, nhtsaYears, setJsonLoader, wmiKey } from '../src/nhtsa';
import { checkDigit } from '../src/decode';
import { diskLoader, seedRandom } from './setup';

describe('pattern keys', () => {
  it('positions: characters 4–8 before "|", then 10–17; "*" is skipped', () => {
    expect(keyPositions('*****|*G')).toEqual([11]);
    expect(keyPositions('[BFGS]')).toEqual([4]);
    expect(keyPositions('C*2')).toEqual([4, 6]);
  });
  it('the WMI of a small manufacturer includes characters 12–14', () => {
    expect(wmiKey('1G9GDM9AXKP042788')).toBe('1G9042');
    expect(wmiKey('1HGCM82633A004352')).toBe('1HG');
  });
});

describe('offline vPIC decoder', () => {
  it('Honda Accord 2003', async () => {
    const nh = (await nhtsaDecode('1HGCM82633A004352'))!;
    expect(nh.make).toBe('Honda');
    expect(nh.model).toBe('Accord');
    expect(nh.year).toBe(2003);
    expect(nh.matched).toBeGreaterThan(0);
    expect(nh.trace.length).toBeGreaterThan(0);
  });
  it('Tesla Model 3 2019', async () => {
    const nh = (await nhtsaDecode('5YJ3E1EA7KF317000'))!;
    expect([nh.make, nh.model, nh.year]).toEqual(['Tesla', 'Model 3', 2019]);
  });
  it('a manufacturer code missing from the database gives null', async () => {
    expect(await nhtsaDecode('XTA21099033567890')).toBeNull();
  });
  it('year by the NHTSA rule: a digit in position 7 moves it 30 years back', async () => {
    await nhtsaDecode('1HGCM82633A004352');   // loads the database
    expect(nhtsaYears('1HGCM82633A004352')).toEqual({ rmy: 2003, omy: null, conclusive: true });
  });
  it('check digit exception list', async () => {
    expect(await isCheckException('1C9FA2625R1257006')).toBe(true);
    expect(await isCheckException('1HGCM82633A004352')).toBe(false);
  });
  it('without initNhtsa the loader is called lazily; a load error is passed on', async () => {
    setJsonLoader(() => Promise.reject(new Error('no network')));
    await expect(nhtsaDecode('1HGCM82633A004352')).rejects.toThrow('no network');
    setJsonLoader(diskLoader);
  });
});

describe('extended vPIC data', () => {
  const extra = (nh: { extra?: { el: number; value: string; src: string }[] }, el: number) => (nh.extra || []).filter(x => x.el === el);
  it('formula patterns: trailer length and axle count are written as digits in the VIN itself', async () => {
    const nh = (await nhtsaDecode('1UYVS2534LU123456'))!;
    expect(nh.vtype).toBe('Trailer');
    expect(extra(nh, 118)).toMatchObject([{ value: '53', src: 'formula', positions: [7, 8] }]);
    // other digits in the same positions give another length
    const nh2 = (await nhtsaDecode('1UYVS2484LU123456'))!;
    expect(extra(nh2, 118)[0].value).toBe('48');
  });
  it('Vehicle Specs: equipment by model and year with matching keys (body, trim)', async () => {
    const nh = (await nhtsaDecode('2T1BURHE0JC123456'))!;   // Corolla 2018
    expect(extra(nh, 86)).toMatchObject([{ value: 'Standard', src: 'spec' }]);   // ABS
    expect(extra(nh, 99)).toMatchObject([{ value: 'Standard', src: 'spec' }]);   // ESC
    expect(nh.filled).toContainEqual({ el: 25, src: 'spec' });   // the gross weight class also comes from Vehicle Specs
    // another year has no Vehicle Specs scheme: no equipment is filled in
    const old = (await nhtsaDecode('1HGCM82633A004352'))!;
    expect(extra(old, 86)).toEqual([]);
  });
  it('notes (Note) are all collected, not just the best one', async () => {
    const nh = (await nhtsaDecode('2T1BURHE0JC123456'))!;
    expect(extra(nh, 114).map(x => x.value).sort()).toEqual(['Curb Weight (lbs): 2840-2885', 'Manual Transmission / CVT']);
  });
  it('default for the vehicle type: a motorcycle gets gross weight class 1A', async () => {
    const nh = (await nhtsaDecode('1HD1KB4197Y123456'))!;
    expect(nh.vtype).toBe('Motorcycle');
    expect(nh.gvwr).toMatch(/^Class 1A/);
    expect(nh.filled).toContainEqual({ el: 25, src: 'default' });
  });
  it('the plant country is shown by name, not by its lookup code', async () => {
    const nh = (await nhtsaDecode('1HGCM82633A004352'))!;
    expect(nh.plantCountry).toBe('UNITED STATES (USA)');
    expect(nh.trace.find(t => t.el === 75)!.value).toBe('UNITED STATES (USA)');
  });
  it('line breaks in values become spaces, as in vPIC output', async () => {
    const nh = (await nhtsaDecode('2T1BURHE0JC123456'))!;
    for (const x of nh.extra || []) expect(x.value).not.toMatch(/[\r\n\t]|\\[rnt]/);
  });
});

describe('number generator', () => {
  it('gives a number with a correct check digit and a full decoding', async () => {
    const restore = seedRandom(42);
    try {
      for (const region of ['na', 'eu', 'as']) {
        const g = (await generateVin({ region }))!;
        expect(g).not.toBeNull();
        expect(g.vin).toMatch(/^[0-9A-HJ-NPR-Z]{17}$/);
        expect(g.vin[8]).toBe(checkDigit(g.vin));
        expect(g.nh.make && g.nh.model && g.nh.body).toBeTruthy();
        expect(g.nh.year).toBe(g.year);
      }
    } finally { restore(); }
  });
  it('the region sets the first character', async () => {
    const restore = seedRandom(7);
    try {
      expect('12345').toContain((await generateVin({ region: 'na' }))!.vin[0]);
      expect('STUVWXYZ').toContain((await generateVin({ region: 'eu' }))!.vin[0]);
      expect('JKLMNPR').toContain((await generateVin({ region: 'as' }))!.vin[0]);
    } finally { restore(); }
  });
});
