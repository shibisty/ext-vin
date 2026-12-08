import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkDigit, decodeJdm, decodeLocal, isIso, normalize, plantTable, useMitchell, wmiByMaker } from '../src/decode';
import { MITCHELL } from '../src/mitchell';
import type { IsoDecode, JdmDecode, LegacyDecode, PartialDecode } from '../src/types';

const iso = (v: string): IsoDecode => {
  const d = decodeLocal(v);
  if (!isIso(d)) throw new Error(`${v}: expected an ISO decoding`);
  return d;
};

describe('normalize', () => {
  it('removes spaces, hyphens and underscores, converts to upper case', () => {
    expect(normalize(' wvw-zzz_1jz 3w ')).toBe('WVWZZZ1JZ3W');
  });
});

describe('checkDigit (ISO 3779)', () => {
  it('computes the check digit of a known VIN', () => {
    expect(checkDigit('1HGCM82633A004352')).toBe('3');
    expect(checkDigit('11111111111111111')).toBe('1');
  });
  it('remainder 10 is written as X', () => {
    // look for a number with remainder 10: change the serial number until X comes out
    let vin = '';
    for (let n = 0; n < 1000 && !vin; n++) {
      const v = '1M8GDM9A0KP' + String(n).padStart(6, '0');
      if (checkDigit(v) === 'X') vin = v;
    }
    expect(vin).not.toBe('');
  });
});

describe('decodeLocal: full VIN', () => {
  it('Honda, USA: region, country, manufacturer, year, check digit', () => {
    const d = iso('1HGCM82633A004352');
    expect(d.wmi).toBe('1HG');
    expect(d.region).toBe('Северная Америка');
    expect(d.country).toBe('США');
    expect(d.maker).toMatch(/Honda/);
    expect(d.check).toEqual({ actual: '3', expected: '3', ok: true });
    expect(d.serial).toBe('004352');
  });
  it('North America: a digit in position 7 means a year before 2010', () => {
    expect(iso('1HGCM82633A004352').year).toEqual({ value: 2003, alt: null });
  });
  it('Europe: a check digit mismatch is not an error of the number', () => {
    const d = iso('WVWZZZ1JZ3W386752');
    expect(d.region).toBe('Европа');
    expect(d.country).toBe('Германия');
    expect(d.maker).toMatch(/Volkswagen/);
    expect(d.check.ok).toBe(false);
    expect(d.errors).toEqual([]);
  });
  it('finds per-make details in the tables', () => {
    expect(iso('WVWZZZ1JZ3W386752').brandSource).toBe('Mitchell 1 и Wikibooks');
  });
  it('small manufacturer: the code continues in positions 12–14', () => {
    const d = iso('1G9GDM9AXKP042788');
    expect(d.smallMaker).toBe(true);
    expect(d.smallMakerCode).toBe('042');
  });
});

describe('decodeLocal: errors and partial numbers', () => {
  it('reports a wrong length', () => {
    expect(decodeLocal('ABC').errors).toEqual(['В VIN должно быть 17 символов, сейчас 3.']);
  });
  it('reports the forbidden characters I, O, Q', () => {
    expect(decodeLocal('WVWZZZ1JZ3W38675I').errors[0]).toMatch(/Недопустимые символы: I\./);
  });
  it('partial VIN with "*": only the known positions', () => {
    const d = decodeLocal('1HGCM8*6') as PartialDecode;
    expect(d.partial).toBe(true);
    expect(d.wmi).toBe('1HG');
    expect(d.country).toBe('США');
    expect(d.year).toBeUndefined();
  });
  it('a partial VIN without a WMI has no manufacturer', () => {
    const d = decodeLocal('1H*CM82633') as PartialDecode;
    expect(d.partial).toBe(true);
    expect(d.wmi).toBeUndefined();
    expect(d.year).toEqual({ value: 2003, alt: null });
  });
});

describe('JDM chassis numbers', () => {
  it('model code and serial number', () => {
    const d = decodeLocal('JZX100-6012345') as JdmDecode;
    expect(d.jdm).toBe(true);
    expect(d.code).toBe('JZX100');
    expect(d.serial).toBe('6012345');
    // per the Japanese Wikipedia, JZX100 belongs to the Cresta and the Mark II (the Chaser only has the X100 series, used when there are no direct matches)
    expect(d.wiki!.map(w => [w.model, w.gen, w.years])).toEqual([['Toyota Cresta', 5, '1996–2001'], ['Toyota Mark II', 8, '1996–2001']]);
    expect(d.match).toBeNull();   // the table from memory is used only when Wikipedia has no such code
  });
  it('certification prefix', () => {
    const d = decodeJdm('DBA-ZVW30-1234567')!;
    expect(d.cert).toBe('DBA');
    expect(d.wiki![0].model).toMatch(/^Toyota Prius/);
  });
  it('Japanese Wikipedia: "#" in a code is any digit, the letter tail of a code is optional', () => {
    expect(decodeJdm('ANH10-0012345')!.wiki![0].model).toBe('Toyota Alphard');      // in Wikipedia "ANH1#W"
    expect(decodeJdm('UZJ100-0012345')!.wiki!.map(w => w.model)).toContain('Toyota Land Cruiser');   // «UZJ100W»
    expect(decodeJdm('HA36S-123456')!.wiki).toEqual([{ brand: 'Suzuki', model: 'Suzuki Alto', gen: 8, years: '2014–2021', article: 'スズキ・アルト (8代目)' }]);
    // Toyota series: "E3#/5#型" of the third-generation Corolla -> TE51
    expect(decodeJdm('TE51-123456')!.wiki!.map(w => [w.model, w.gen])).toEqual([['Toyota Corolla', 3]]);
    // a series does not override a direct match of another make
    expect(decodeJdm('BNR34-000123')!.wiki!.map(w => w.model)).toEqual(['Nissan Skyline GT-R']);
  });
  it('code missing from Wikipedia: the table from memory; Subaru letter codes are recognised', () => {
    const d = decodeJdm('HDJ80-1234567')!;
    expect(d.wiki).toBeNull();
    expect(d.match!.model).toBe('Land Cruiser (80)');
    // "SCP/NCP/NLP1#型" in Wikipedia: a shared tail of several codes
    expect(decodeJdm('KSP90-1234567')!.wiki!.map(w => [w.model, w.gen])).toContainEqual(['Toyota Vitz', 2]);
    expect(decodeJdm('GDB-012345')!.match!.model).toBe('Impreza WRX STI');
    expect(decodeJdm('ABC-123456')).toBeNull();   // an unknown letter code is not a chassis number
  });
  it('not JDM without a hyphen', () => {
    expect(decodeJdm('JZX1006012345')).toBeNull();
  });
});

describe('old numbers (before 1981)', () => {
  it('Chrysler 1968–1980, 13 characters', () => {
    const d = decodeLocal('BS23J0B275411') as LegacyDecode;
    expect(d.legacy).toBe(true);
    expect(d.format).toMatch(/^Chrysler Corporation/);
    expect(d.segments.at(-1)).toEqual(['serial', 7, 13, 'серийный номер']);
  });
  it('Ford 1965–1980, 11 characters: the year digit gives two options', () => {
    const d = decodeLocal('0F02G100001') as LegacyDecode;
    expect(d.format).toMatch(/^Ford Motor Company/);
    expect(d.rows.find(r => r[0] === 'Модельный год')![1]).toBe('1970 или 1980');
  });
  it('GM 1965–1975: series, body and engine from the tpocr.com tables', () => {
    const row = (v: string, k: string) => (decodeLocal(v) as LegacyDecode).rows.find(r => r[0] === k)!;
    expect(row('242677P100001', 'Серия').slice(1)).toEqual(['GTO (42)', 'по таблицам tpocr.com']);
    expect(row('242677P100001', 'Кузов')[1]).toBe('кабриолет (67)');
    expect(row('136370L100001', 'Серия')[2]).toContain('только модельный ряд');           // Chevrolet before 1971: model by the 2nd character
    expect(row('335779M100001', 'Серия')[1]).toBe('Cutlass: 2 дв. Sport купе S (3577)');   // Oldsmobile before 1969: series and body in one code
    expect(row('2D37P3P100001', 'Двигатель')[1]).toBe('8 цил., 400 cid (6,6 л), карб. 4 камеры, двойной выпуск');
    expect(row('683471Q100001', 'Серия')[1]).toBe('2 дв. купе DeVille (8347)');
  });
  it('AMC 1966–1975 from the tpocr.com tables: two position layouts', () => {
    const row = (v: string, k: string) => (decodeLocal(v) as LegacyDecode).rows.find(r => r[0] === k)!;
    const old = decodeLocal('A7KM97Q100001') as LegacyDecode;                          // 1966–1967: plant and transmission
    expect(old.format).toBe('American Motors Corporation, 1966–1967 (13 символов)');
    expect(row('A7KM97Q100001', 'Завод')[1]).toBe('Кеноша, Висконсин (K)');
    expect(row('A7KM97Q100001', 'Двигатель')[1]).toBe('8 цил., 343 cid (5,6 л), карб. 4 камеры, Hi Comp. (серия Ambassador) (Q)');
    expect(row('A2A859P100001', 'Серия')[1]).toBe('Ambassador (8)');                     // since 1968: transmission, series, body, model, engine
    expect(row('A2A859P100001', 'Коробка')[1]).toBe('автомат, рычаг на рулевой колонке (A)');
    expect(row('A9M797X100001', 'Модельный год')[1]).toBe('1969 или 1979');
    expect(row('A9M797X100001', 'Серия')[1]).toBe('1969: Javelin (7)');
  });
  it('Chrysler 1966–1975: make, series, body and engine from the tpocr.com tables', () => {
    const row = (v: string, k: string) => (decodeLocal(v) as LegacyDecode).rows.find(r => r[0] === k)!;
    expect(row('RM23H7G100001', 'Модельный ряд')[1]).toBe('Plymouth Belvedere, Satellite');
    expect(row('RM23H7G100001', 'Двигатель')[1]).toBe('8 цил., 383 cid (6,3 л), карб. 4 камеры, форсированный');
    expect(row('RM23H7G100001', 'Модельный год')[1]).toBe('1967');
    expect(row('XP29J9B100001', 'Модельный ряд')[1]).toBe('1969: Dodge Charger; 1979: Magnum или Charger');   // 1979 from MoTales
    expect(row('XP29J9B100001', 'Двигатель')[2]).toContain('по таблицам tpocr.com и MoTales');
  });
  it('BMW 02: 7-digit chassis number by US market ranges', () => {
    const d = decodeLocal('2760847') as LegacyDecode;
    const row = (k: string) => d.rows.find(r => r[0] === k)!;
    expect(d.format).toBe('BMW 02, номер шасси (7 цифр)');
    expect(row('Модель')[1]).toBe('BMW 2002tii');
    expect(row('Модельный год')[1]).toBe('1972');
    expect(row('Выпуск')[1]).toBe('01.1972–12.1972');
    expect((decodeLocal('2532200') as LegacyDecode).rows.find(r => r[0] === 'Модель')![1]).toBe('BMW 2002 с автоматом');
    expect((decodeLocal('1652000') as LegacyDecode).rows.find(r => r[0] === 'Рынок')![1]).toBe('кроме США');
    expect((decodeLocal('1234567') as LegacyDecode).legacy).toBeUndefined();            // outside the ranges
  });
  it('Porsche 356: chassis number from the Porsche Classic catalogues (without the Mitchell 1 package)', () => {
    useMitchell(null);
    try {
    const row = (v: string, k: string) => (decodeLocal(v) as LegacyDecode).rows.find(r => r[0] === k)!;
    expect((decodeLocal('215500') as LegacyDecode).format).toBe('Porsche 356, номер шасси (1950–1965)');
    expect(row('215500', 'Модель и кузов')[1]).toBe('Porsche 356 C купе (Karmann)');
    expect(row('215500', 'Модельный год')[1]).toBe('1964');
    expect(row('82181', 'Модельный год')[1]).toBe('1956 или 1957');                    // the catalogue summaries disagree
    expect(row('5015', 'Модель и кузов')[1]).toContain('Porsche 356 кабриолет');
    } finally { useMitchell(MITCHELL); }
  });
  it('Porsche 356 and Volvo: with the Mitchell 1 package a bare number stays Volvo, the 356 is an alternative', () => {
    const d = decodeLocal('123456') as LegacyDecode;
    expect(d.format).toBe('Volvo');
    expect(d.rows.find(r => r[0] === 'Другой вариант')![1]).toBe('Porsche 356 B купе, 1963');
  });
  it('Cadillac 1965–1970, 8 characters', () => {
    const d = decodeLocal('J8123456') as LegacyDecode;
    expect(d.format).toBe('Cadillac, 1965–1970 (8 символов)');
    expect(d.rows.find(r => r[0] === 'Модель и кузов')![1]).toBe('Coupe DeVille (J)');
    expect(d.rows.find(r => r[0] === 'Модельный год')![1]).toBe('1968');
    expect((decodeLocal('Q8123456') as LegacyDecode).legacy).toBeUndefined();           // there is no letter Q in the tables
  });
  it('Ford 1965–1975: body and engine from the tpocr.com tables, without the Mitchell package', () => {
    const d = decodeLocal('7R01C100001') as LegacyDecode;
    const row = (k: string) => d.rows.find(r => r[0] === k)!;
    expect(row('Серия кузова')[1]).toBe('1967: Ford — Mustang: хардтоп; Mercury/Lincoln — Comet 202: 2 дв. седан');
    expect(row('Серия кузова')[2]).toContain('по таблицам tpocr.com');
    expect(row('Двигатель')[1]).toMatch(/^1967: 8 цил\., 289 cid \(4,7 л\), карб\. 2 камеры/);
    const big = decodeLocal('5F01R100001') as LegacyDecode;
    expect(big.rows.find(r => r[0] === 'Двигатель')![1]).toBe('1965: 8 цил., 427 cid (7,0 л), 2 карб. по 4 камеры, форсированный');
    const one = decodeLocal('2U54H100001') as LegacyDecode;                 // 1972: the year is unambiguous, no year prefix
    expect(one.rows.find(r => r[0] === 'Серия кузова')![1]).toMatch(/^Ford — 4 дв\. седан Galaxie 500; Mercury\/Lincoln — /);
    expect(one.rows.find(r => r[0] === 'Двигатель')![1]).toBe('8 цил., 351 cid (5,8 л), карб. 2 камеры');
  });
});

describe('the model year depends on the current date', () => {
  afterEach(() => { vi.useRealTimers(); });
  it('outside North America the later option is taken, no later than next year', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-01'));
    // year character "A": 1980 or 2010
    expect(iso('WVWZZZ1JZAW386752').year).toEqual({ value: 2010, alt: 1980 });
    // character "Y": 2000 or 2030 — 2030 has not come yet
    expect(iso('WVWZZZ1JZYW386752').year).toEqual({ value: 2000, alt: null });
  });
});

describe('WMI dictionaries: disagreements and small manufacturers', () => {
  it('a code with several Wikipedia rows shows them all (SAD: Daimler before 1987 and Jaguar SUV)', () => {
    expect(iso('SADCA2AN1JA123456').maker).toBe('Daimler until April 1987; Jaguar SUV');
  });
  it('a small manufacturer is found by six characters (WMI and characters 12–14)', () => {
    const d = iso('SA9BBB11X1A048123');
    expect(d.maker).toBe('McLaren F1');
    expect(d.makerSrc).toMatch(/12–14/);
    // a code missing from the dictionary: the shared row listing the manufacturers, not a random one of them
    expect(iso('SA9BBB11X1A999123').maker).toMatch(/Morgan Motor Company; OX Global/);
  });
  it('a code with 9 in third place and no Wikipedia row does not take a random vininfo name', () => {
    expect(iso('1G9GDM9AXKP042788').maker).not.toBe('Google');
  });
  it('when the dictionaries name different makes, the disagreement is shown', () => {
    const d = iso('JTNKARJE5JJ123456');
    expect(d.maker).toBe('Toyota car');
    expect(d.makerAlt).toEqual([['Scion', 'vininfo']]);
    // the same make in different words is not a disagreement
    expect(iso('1HGCM82633A004352').makerAlt).toBeUndefined();
  });
  it('TMK is Karosa (Iveco Czech Republic), not Kia', () => {
    expect(iso('TMKAAAAAAAA123456').maker).toBe('Karosa');
  });
});

describe('plants of old US numbers (Wikibooks)', () => {
  const rows = (v: string) => { const d = decodeLocal(v) as LegacyDecode; return d.rows; };
  const plant = (v: string) => rows(v).find(r => r[0].startsWith('Завод'))!;
  it('GM: the plant is chosen by its years of operation', () => {
    expect(plant('1Q87Q5U100001')).toEqual(['Завод', 'Lordstown, OH (1966-1978) (U)', 'по таблице заводов GM в Wikibooks, с учётом годов работы завода']);
    expect(plant('1Q87L4N100001')[1]).toMatch(/^Norwood/);
  });
  it('Ford and Chrysler: a confirmed code and a code without a primary source differ', () => {
    expect(plant('0F02G100001')[2]).toBe('под этой буквой тот же завод и в таблице Wikibooks');
    expect(plant('5L02D100001')[2]).toMatch(/^по справочнику без первоисточника.*Michigan Assembly/);
    expect(plant('RH23G5X100001')[1]).toMatch(/^St\. Louis #2/);   // code X used to be missing
  });
  it('Mercedes W123: fuel type by the 4th digit is confirmed by the Mitchell 1 reference', () => {
    const r = rows('12312312012345').find(x => x[0] === 'Тип топлива')!;
    expect(r[1]).toBe('дизель');
    expect(r[2]).toMatch(/Mitchell 1/);
  });
});

describe('game helpers', () => {
  it('reverse WMI lookup by manufacturer name', () => {
    const maker = iso('1HGCM82633A004352').maker!;
    expect(wmiByMaker(maker)).toContain('1HG');
  });
  it('plant table by make', () => {
    const t = plantTable('Volkswagen car', 'WVW');
    expect(t && t.key).toBe('vw');
    expect(t && t.map.W).toMatch(/Wolfsburg/);
  });
});

describe('Bajaj and Dafra motorcycles (vininfo)', () => {
  const rows = (v: string) => Object.fromEntries((iso(v).brandDetails || []).map(r => [r[0], r[1]]));
  it('Bajaj India: model and plant', () => {
    expect(iso('MD2A67AZ5PCC12345').brandSource).toBe('vininfo (мотоциклы)');
    expect(rows('MD2A67AZ5PCC12345')).toMatchObject({ 'Марка': 'Bajaj', 'Модель (4–6-й символы)': 'Dominar 400', 'Тип': 'мотоцикл', 'Завод (11-й символ)': 'Чакан, Индия (C)' });
  });
  it('Bajaj Brazil: other names from model year 2026', () => {
    expect(rows('92TA92BZ8TM123456')['Модель (4–6-й символы)']).toBe('Dominar NS160');   // T = 2026
    expect(rows('92TA92BZ8NM123456')['Модель (4–6-й символы)']).toBe('Dominar 160');     // N = 2022
  });
  it('Dafra: own models and Bajaj assembly', () => {
    expect(rows('95VCA1AB2JM012345')).toMatchObject({ 'Марка': 'Dafra', 'Модель (4–5-й символы)': 'Speed 150', 'Завод (11-й символ)': 'Манаус, Бразилия (M)' });
    expect(rows('95V2A1AA5LM012345')).toMatchObject({ 'Марка': 'Bajaj', 'Модель (4–6-й символы)': 'Dominar 160' });
  });
  it('an unknown model code is shown as the code', () => {
    expect(rows('MD2ZZZAZ5PCC12345')['Модель (4–6-й символы)']).toBe('код ZZZ');
  });
});

describe('Peugeot, European format (Wikibooks)', () => {
  const rows = (v: string) => Object.fromEntries((iso(v).brandDetails || []).map(r => [r[0], r[1]]));
  it('model line by the 4th character', () => {
    expect(rows('VF38DRHR0BL067462')['Модельная линия (4-й символ)']).toBe('Peugeot 406 или 508');
    expect(rows('VR3UHZKX9PT123456')['Модельная линия (4-й символ)']).toBe('Peugeot 2008');
  });
  it('warns that before 2009 the 10th character could be the plant', () => {
    expect(iso('VF3MCYHZ9HS123456').brandDetails!.find(r => r[0] === 'Формат номера')![2]).toMatch(/до 2009/);
  });
  it('the US format 1981–1992 (Sochaux, S) is left to the NHTSA database', () => {
    expect(iso('VF3BA1657FS123456').brandSource).toBeNull();
  });
});

describe('former USSR plants: model index and WMI (Russian Wikipedia)', () => {
  const row = (v: string, label: string) => (iso(v).brandDetails || []).find(r => r[0].startsWith(label));
  it('VAZ: characters 4–9 are the model with its modification (example from the factory manual)', () => {
    expect(row('XTA21099033567890', 'Модель по индексу')![1]).toBe('ВАЗ-21099');
    expect(row('XTA211440E1234567', 'Модель по индексу')![1]).toBe('ВАЗ-2114');
    expect(row('XTA211440E1234567', 'Остальные цифры')![1]).toBe('40');
    expect(row('XTA217230F0267649', 'Модель по индексу')![2]).toContain('Lada Priora');
    expect(row('XTA217230F0267649', '11–17')![1]).toBe('0267649');
  });
  it('type by the second digit of the index', () => {
    expect(row('X96330200A1234567', 'Тип по индексу')![1]).toBe('грузовой автомобиль');
    expect(row('XTT315195A1234567', 'Модель по индексу')![1]).toBe('УАЗ-315195');
  });
  it('XTM: MAZ or PAZ (PAZ code 1986–1997)', () => {
    expect(row('XTM320500T1234567', 'Модель по индексу')![1]).toBe('ПАЗ-3205');
  });
  it('unknown index and letter VDS', () => {
    expect(row('XTA999990Y0123456', 'Индекс модели')![2]).toContain('не нашлось');
    expect(iso('XTAGFL110KY123456').brandSource).toBe('vininfo');
  });
  it('WMI: small plants by six characters and plants missing from other dictionaries', () => {
    expect(iso('X8912345678AA3123').maker).toContain('Ряжский');
    expect(iso('X1G75470N0123456'.padEnd(17, '0')).maker).toContain('МоАЗ');
    expect(iso('X1R75131N0123456'.padEnd(17, '0')).maker).toContain('БелАЗ');
  });
});

describe('Caterham and Kia assembly in Myanmar (Wikibooks)', () => {
  const row = (v: string, label: string) => (iso(v).brandDetails || []).find(r => r[0].startsWith(label));
  it('Caterham: year by characters 10–11 since 2010, transmission and trim', () => {
    expect(row('SDKRCKSD1170C1234', 'Год выпуска')![1]).toBe('2017');
    expect(row('SDKRCKSD1170C1234', 'Двигатель')![1]).toContain('Ford Duratec 2.0');
    expect(row('SDKLCK3GT20000123', 'Год выпуска')![1]).toBe('2002 или 2020');
    expect(row('SDKLCK3GTY0000123', 'Год выпуска')![1]).toBe('2000');
  });
  it('Kia Myanmar: the 2017 and 2019 formats, Super Seven Stars', () => {
    expect(row('MS0BD41A6LY614028', 'Модель')![1]).toBe('Kia Cerato (BD)');
    expect(row('MS0BD41A6LY614028', 'Двигатель')![1]).toContain('1.6');
    expect(row('MS0GU41B4HY614028', 'Модель')![1]).toBe('Kia Optima (G)');
    expect(row('MS0DA21B2LY614028', 'Марка')![1]).toBe('Kia (D)');
    expect(row('MS1WR4097SY000001', 'Модель')![1]).toBe('LS6 (WR)');
  });
});
