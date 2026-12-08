// Shared types of decoding results.
import type { CertInfo } from './jdm-cert';

/** Table row: [label, value, note] */
export type Row = [label: string, value: string, hint?: string | null];

export type SegClass = 'wmi' | 'vds' | 'chk' | 'year' | 'plant' | 'serial';
/** Number segment for colouring: [class, start, end (exclusive), label] */
export type Segment = [cls: SegClass, start: number, end: number, label: string];

export interface YearInfo {
  value: number;
  alt: number | null;
  /** the year was taken by the NHTSA rules (set by the popup) */
  src?: 'NHTSA';
}
export interface CheckInfo { actual: string; expected: string; ok: boolean }
export interface PlantInfo { name: string | null; known: boolean; maker?: string }
export interface PlantWb { text: string; brand: string }

interface DecodeBase {
  vin: string;
  errors: string[];
}

/** A number with an error: wrong length or forbidden characters */
export interface ErrorDecode extends DecodeBase {
  partial?: undefined; jdm?: undefined; legacy?: undefined; check?: undefined;
}

/** Partial VIN (8–16 characters, "*" = unknown) */
export interface PartialDecode extends DecodeBase {
  partial: true;
  jdm?: undefined; legacy?: undefined; check?: undefined;
  wmi?: string;
  region?: string | null;
  country?: string | null;
  maker?: string | null;
  year?: YearInfo | null;
}

/** Full 17-character VIN per ISO 3779 */
export interface IsoDecode extends DecodeBase {
  partial?: undefined; jdm?: undefined; legacy?: undefined;
  wmi: string;
  region: string | null;
  country: string | null;
  maker: string | null;
  makerSrc: string | null;
  /** other dictionaries name this WMI differently: [name, dictionary] */
  makerAlt?: [name: string, src: string][];
  brandKey: string | null;
  brandDetails: Row[] | null;
  brandSource: string | null;
  noCheck: boolean;
  smallMaker: boolean;
  plantWb: PlantWb | null;
  smallMakerCode: string | null;
  year: YearInfo | null;
  check: CheckInfo;
  plant: string;
  plantInfo: PlantInfo;
  serial: string;
  /** set by the popup: the year by the local calculation before it was replaced with the NHTSA year */
  localYear?: number | null;
  /** set by the popup: the number is on the NHTSA exception list */
  checkException?: boolean;
}

/** An old number (before 1981) or a chassis number with its own scheme */
export interface LegacyDecode extends DecodeBase {
  legacy: true;
  partial?: undefined; jdm?: undefined; check?: undefined;
  format: string;
  segments: Segment[];
  rows: Row[];
}

/** JDM chassis number: [prefix-]model code-serial number */
export interface JdmDecode extends DecodeBase {
  jdm: true;
  partial?: undefined; legacy?: undefined; check?: undefined;
  cert: string | null;
  code: string;
  serial: string;
  toyota: string | null;
  toyotaRef: [string, string, string, string][] | null;
  subaruRef: [number, string, number, number | null, string][] | null;
  match: { brand: string; model: string; years: string } | null;
  /** models with this code per the Japanese Wikipedia: make, model, generation (0 = not given), years on sale, article */
  wiki: { brand: string; model: string; gen: number; years: string; article: string }[] | null;
  /** decoded certification prefix (emission standard, fuel, vehicle type) */
  certInfo: CertInfo | null;
}

/** The Mitchell 1 reference package (src/mitchell.ts): enabled separately, see useMitchell in decode.ts */
export interface MitchellPack {
  usLegacy: import('./data/types').UsLegacy;
  hyundaiBody: Record<string, string>;
  details: Record<'mercedes' | 'audi' | 'porsche' | 'vwYear' | 'vwType' | 'jaguar' | 'saab' | 'colt', (vin: string) => Row[] | null>;
  legacy: Record<'amc' | 'colt' | 'jeep' | 'gmTruck' | 'moparTruck' | 'fordTruck' | 'vw' | 'volvo' | 'jaguar' | 'porscheEngine' | 'vwEngine' | 'mazda', (vin: string) => LegacyDecode | null>;
  mbType: (key: string) => string | null;
  /** first 6 digits of a Mercedes-Benz engine number → models and years */
  mbEngine: (key: string) => string | null;
  porscheRef: (key: string) => string | null;
  toyotaRef: (code: string) => JdmDecode['toyotaRef'];
  subaruRef: (code: string, serial: number) => JdmDecode['subaruRef'];
}

export type LocalDecode = ErrorDecode | PartialDecode | IsoDecode | LegacyDecode | JdmDecode;

/** Explanation of one VIN position */
export interface PositionExplain {
  pos: number;
  ch: string;
  group: string;
  what: string;
  rule: string;
  result: string[];
}
