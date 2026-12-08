// The Mitchell 1 reference is a separate package: without it the decoder works and gives nothing from the reference.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decodeLocal, hasMitchell, useMitchell } from '../src/decode';
import { MITCHELL } from '../src/mitchell';
import { sourcesOf } from '../src/explain';
import type { JdmDecode, LegacyDecode } from '../src/types';

const FIXED: string[] = JSON.parse(readFileSync(new URL('./fixtures/vins.json', import.meta.url), 'utf8'));

describe('without the Mitchell 1 package', () => {
  beforeAll(() => useMitchell(null));
  afterAll(() => useMitchell(MITCHELL));

  it('the package is disabled', () => expect(hasMitchell()).toBe(false));

  it('no golden number fails or refers to the reference data', () => {
    for (const v of FIXED) {
      const d = decodeLocal(v);
      const text = JSON.stringify(d);
      expect(text, v).not.toMatch(/по справочнику Mitchell|Модель по справочнику Mitchell|По справочнику Mitchell/);
      expect((d as { brandSource?: string }).brandSource || '', v).not.toContain('Mitchell');
      expect(JSON.stringify(sourcesOf(d as never, null, (d as JdmDecode).jdm ? 'jdm' : (d as LegacyDecode).legacy ? 'legacy' : 'iso')), v).not.toContain('Mitchell');
    }
  });

  it('reference-only formats are not recognised, shared ones come without tables', () => {
    expect((decodeLocal('A6S055A100001') as LegacyDecode).legacy).toBeUndefined();     // AMC 1976: reference only
    expect((decodeLocal('CCL144A123456') as LegacyDecode).legacy).toBeUndefined();     // Chevrolet truck
    const gm = decodeLocal('1Q87H6N100001') as LegacyDecode;                            // GM 1976: the format is known, no tables without the reference
    expect(gm.legacy).toBe(true);
    expect(gm.rows.find(r => r[0] === 'Двигатель')![2]).toContain('не подключены');
    const po = decodeLocal('9113100123') as LegacyDecode;                               // 1970s Porsche: format from 911UK
    expect(po.legacy).toBe(true);
    expect(po.rows.some(r => r[0].includes('Mitchell'))).toBe(false);
    expect((decodeLocal('123456') as LegacyDecode).format).toMatch(/^Porsche 356/);       // without the package there is no Volvo, the Porsche 356 remains
    const jdm = decodeLocal('TA12-1234567') as JdmDecode;
    expect(jdm.toyotaRef).toBeNull();
    expect(jdm.subaruRef).toBeNull();
  });
});

describe('with the Mitchell 1 package', () => {
  it('the same numbers are decoded from the reference', () => {
    expect(hasMitchell()).toBe(true);
    expect((decodeLocal('A9S055A100001') as LegacyDecode).legacy).toBe(true);
    expect((decodeLocal('TA12-1234567') as JdmDecode).toyotaRef).not.toBeNull();
  });
});

describe('engine numbers and Mazda 1979–1980 (Mitchell 1 package)', () => {
  const rows = (v: string) => (decodeLocal(v) as LegacyDecode).rows;
  const val = (v: string, label: string) => rows(v).find(r => r[0] === label)?.[1];
  it('Porsche: the nearest start number of its series', () => {
    expect(val('6349123', 'Модель')).toBe('911 Carrera,911S');
    expect(val('6349123', 'Исполнение')).toBe('автомат');
    expect(val('6340500', 'Исполнение')).toBe('механика');
    expect(val('62M01234', 'Модель')).toBe('911 Carrera 2 / 911 Carrera 4');
    expect(val('EC0040000', 'Модельный год')).toBe('1975');
    expect(val('64E01234', 'Модельный год')).toBe('1984');
  });
  it('Volkswagen: 2003–2009 codes, 1974–2002 leading characters and the Beetle', () => {
    expect(val('BEV012345', 'Модели и годы')).toContain('Golf, 2,0 л 4 цил., бензин (2004–2008)');
    expect(val('CK123456', 'Модели и годы')).toContain('Rabbit 77-80');
    expect(val('AJ0100000', 'Модельный год')).toBe('1977');
  });
  it('Mercedes-Benz: engine type by the first six digits', () => {
    expect(val('11291230123456', 'Если это номер двигателя')).toBe('C240 (2004–2005); двигатель V6 2,6 л');
  });
  it('Mazda: RX-7 and pickup by serial number ranges', () => {
    expect(val('SA22C512345', 'Модельный год')).toBe('1979');
    expect(val('SA22C570000', 'Модельный год')).toBe('1980');
    expect(val('PE2M6501000', 'Двигатель (4-й знак)')).toBe('2000 см³');
  });
  it('without the package these numbers are not decoded', () => {
    useMitchell(null);
    try {
      for (const v of ['6349123', 'BEV012345', 'SA22C512345']) expect((decodeLocal(v) as LegacyDecode).legacy, v).toBeUndefined();
      expect(rows('11291230123456').some(r => r[0] === 'Если это номер двигателя')).toBe(false);
    } finally { useMitchell(MITCHELL); }
  });
});
