export interface Fc03Request {
  kind: 'request';
  transactionId: number;
  unitId: number;
  /** Zero-based register offset. */
  startAddress: number;
  quantity: number;
}

export interface Fc03Response {
  kind: 'response';
  transactionId: number;
  unitId: number;
  values: readonly number[];
}

export interface Fc03Exception {
  kind: 'exception';
  transactionId: number;
  unitId: number;
  /** Function code of the request being answered (0-0x7F). On the wire it is sent OR 0x80. */
  functionCode: number;
  exceptionCode: 0x01 | 0x02 | 0x03 | 0x04;
}

/** CUR, TMP, SPD, STS, VIB raw values (offsets 0-4). */
export type RegisterBlock = readonly [
  cur: number,
  tmp: number,
  spd: number,
  sts: number,
  vib: number,
];

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
