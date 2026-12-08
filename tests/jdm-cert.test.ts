import { describe, expect, it } from 'vitest';
import { certConflict, certRows, decodeJdmCert } from '../src/jdm-cert';
import { decodeLocal } from '../src/decode';
import { jdmRules } from '../src/explain';
import type { JdmDecode } from '../src/types';

describe('prefixes since 2005 (three characters)', () => {
  it('DAA is Prius ZVW30: 2005 standards, −75%, petrol hybrid, passenger car', () => {
    expect(decodeJdmCert('DAA')).toEqual({
      scheme: '2005', regulation: 'нормы 2005 г., выбросы на 75% ниже нормы', fuel: 'бензин или LPG', hybrid: true,
      vehicle: 'легковой (кроме дизелей норм 2005 г.)', note: null,
    });
  });
  it('DBA and CBA differ in the emission reduction level', () => {
    expect(decodeJdmCert('DBA')!.regulation).toMatch(/75%/);
    expect(decodeJdmCert('CBA')!.regulation).toMatch(/50%/);
    expect(decodeJdmCert('ABA')!.regulation).toBe('нормы 2005 г.');
  });
  it('digits in the first character: 2018 standards (6AA is Yaris Hybrid)', () => {
    expect(decodeJdmCert('6AA')).toMatchObject({ regulation: 'нормы 2018 г., выбросы на 75% ниже', hybrid: true });
    expect(decodeJdmCert('3BA')!.regulation).toBe('нормы 2018 г.');
  });
  it('third character: diesel by mass, kei truck, motorcycle', () => {
    expect(decodeJdmCert('LDC')!.vehicle).toBe('легковой дизель норм 2005 г., масса свыше 1265 кг');
    expect(decodeJdmCert('EBD')!.vehicle).toBe('кей-кар (грузовой или автобус)');
    expect(decodeJdmCert('JBK')!.vehicle).toBe('мотоцикл 126–250 см³');
  });
  it('plug-in hybrid and the fuel economy note', () => {
    expect(decodeJdmCert('DLA')).toMatchObject({ fuel: 'бензин или LPG + электричество', note: 'гибрид с подзарядкой от сети' });
    expect(decodeJdmCert('QKG')!.note).toMatch(/2015/);
  });
  it('electric and hydrogen cars: standards do not apply (ZAA is Leaf)', () => {
    expect(decodeJdmCert('ZAA')).toMatchObject({ scheme: 'exempt', fuel: 'электричество (электромобиль)', vehicle: 'легковой' });
    expect(decodeJdmCert('ZBA')!.fuel).toBe('водород (топливные элементы)');
  });
  it('non-existent code', () => {
    expect(decodeJdmCert('QQQ')).toBeNull();
    expect(decodeJdmCert('DIA')).toBeNull();
  });
});

describe('prefixes before 2005 (one or two characters)', () => {
  it('E is the 1978 standards, passenger car (Supra JZA80: E-JZA80)', () => {
    expect(decodeJdmCert('E')).toMatchObject({ scheme: 'old', regulation: 'нормы 1978 г.', vehicle: 'легковой' });
  });
  it('GF is the 1998 idle standards', () => {
    expect(decodeJdmCert('GF')).toMatchObject({ regulation: 'нормы холостого хода 1998 г.', hybrid: false });
  });
  it('TA, LA, UA are the 2000 standards with different reduction levels', () => {
    expect(['TA', 'LA', 'UA'].map(c => decodeJdmCert(c)!.regulation)).toEqual([
      'нормы 2000 г.; выбросы на 25% ниже норм 2000 г.', 'нормы 2000 г.; выбросы на 50% ниже норм 2000 г.', 'нормы 2000 г.; выбросы на 75% ниже норм 2000 г.',
    ]);
  });
  it('KH is a diesel passenger car over 1265 kg, 1998 standards (Land Cruiser 100: KH-HDJ101K)', () => {
    expect(decodeJdmCert('KH')).toMatchObject({ regulation: 'нормы 1998 г.', fuel: 'дизель', vehicle: 'легковой, масса свыше 1265 кг' });
  });
  it('pairs of regular and hybrid codes agree on standards and class', () => {
    for (const [plain, hybrid] of [['KE', 'HA'], ['DA', 'WA'], ['TA', 'XA'], ['LM', 'YM'], ['PR', 'VR']]) {
      const a = decodeJdmCert(plain)!, b = decodeJdmCert(hybrid)!;
      expect([a.regulation, a.vehicle, a.hybrid]).toEqual([b.regulation, b.vehicle, false]);
      expect(b.hybrid).toBe(true);
    }
  });
});

describe('chassis number with a prefix', () => {
  it('the decoded prefix goes into the result and the rules', () => {
    const d = decodeLocal('DAA-ZVW30-1234567') as JdmDecode;
    expect(d.certInfo).toMatchObject({ scheme: '2005', hybrid: true });
    const rows = jdmRules(d);
    expect(rows.map(r => r[0])).toEqual(expect.arrayContaining(['Префикс сертификации', 'Нормы выбросов', 'Топливо', 'Тип машины по сертификации']));
    expect(rows.find(r => r[0] === 'Проверка префикса')).toBeUndefined();
  });
  it('no prefix, no decoding', () => {
    expect((decodeLocal('JZX100-6012345') as JdmDecode).certInfo).toBeNull();
  });
  it('a non-hybrid prefix on a Toyota hybrid code gives a warning', () => {
    const d = decodeLocal('DBA-ZVW30-1234567') as JdmDecode;
    expect(certConflict(d.certInfo, d.toyota)).toEqual(['Проверка префикса', 'не сходится с кодом модели', expect.stringContaining('«не гибрид»')]);
    expect(jdmRules(d).some(r => r[0] === 'Проверка префикса')).toBe(true);
  });
  it('table rows: the source names the scheme', () => {
    expect(certRows('GF', decodeJdmCert('GF')!)[0][2]).toMatch(/до 2004 года/);
    expect(certRows('DBA', decodeJdmCert('DBA')!)[0][2]).toMatch(/с 2005 года/);
  });
});
