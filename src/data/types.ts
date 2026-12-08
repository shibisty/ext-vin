// Types of the reference tables. The tables themselves are generated from external sources (see NOTICE.txt) and kept as literals.

export type Dict<T = string> = Record<string, T>;

// vininfo: one VIN position of a make
export interface FieldSpec {
  label: string;
  /** character slice [from, to) */
  src: [number, number];
  defs?: Dict<string | string[]>;
  /** values depend on the model code */
  by?: 'model';
  maps?: Dict<Dict<string | string[]>>;
}
export type BrandSpec = {
  model: FieldSpec;
  /** fields not shown in the table */
  _hide?: string[];
  /** the make's 9th character is not a check digit */
  _noSaeCheck?: boolean;
  /** zero-based position of the year character, if not the 10th */
  _yearPos?: number;
} & { [field: string]: FieldSpec | string[] | boolean | number | undefined };

/** [name, year from, year to] */
export type YearSpanEntry = [string, number, number];
/** [description, years] */
export type DescYears = [string, string];

// Mitchell 1: US tables 1974–1980
export interface LegacyYear { s: Dict; e: Dict; b: Dict }
export interface UsLegacy {
  gm: Dict<Dict<LegacyYear>>;
  ford: Dict<{ s: Dict; e: Dict }>;
  amc: Dict<{ t: Dict; s: Dict; b: Dict; m: Dict; e: Dict }>;
}
/** [serial from, serial to, year, model] */
export type FordSerialRange = [string, string, number, string];
export interface UsTrucks {
  ford: Dict<{ s: Dict; e: Dict }>;
  ford_serial: FordSerialRange[];
  chevrolet: Dict<{ c: Dict; e: Dict; s: Dict; b: Dict }>;
  gmc: Dict<{ c: Dict; e: Dict; s: Dict; b: Dict }>;
  dodge: Dict<{ m: Dict; b: Dict; g: Dict; e: Dict }>;
  plymouth: Dict<{ m: Dict; b: Dict; g: Dict; e: Dict }>;
  jeep: Dict<{ t: Dict; s: Dict; b?: Dict; g?: Dict; e: Dict }>;
}

/** Volvo: [year from, year to, model code, description, number from, number to | null] */
export type VolvoRange = [number, number, string, string, number, number | null];
/** Subaru: [year, model code, number from, number to | null, description] */
export type SubaruRange = [number, string, number, number | null, string];
/** Toyota: [model, body, engine, years] */
export type ToyotaCode = [string, string, string, string];
