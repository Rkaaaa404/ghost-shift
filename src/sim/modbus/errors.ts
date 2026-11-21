export type ModbusDecodeErrorCode =
  | 'TOO_SHORT'
  | 'LENGTH_MISMATCH'
  | 'BAD_PROTOCOL_ID'
  | 'UNSUPPORTED_FUNCTION'
  | 'BAD_QUANTITY'
  | 'ADDRESS_OVERFLOW'
  | 'BAD_BYTE_COUNT'
  | 'BAD_EXCEPTION_CODE';

export interface ModbusDecodeError {
  code: ModbusDecodeErrorCode;
  message: string;
  /** Byte offset of the first offending field. */
  offset: number;
}

export type ModbusEncodeErrorCode =
  'NOT_UINT16' | 'NOT_UINT8' | 'BAD_QUANTITY' | 'ADDRESS_OVERFLOW';

export class ModbusEncodeError extends RangeError {
  readonly code: ModbusEncodeErrorCode;

  constructor(code: ModbusEncodeErrorCode, message: string) {
    super(message);
    this.name = 'ModbusEncodeError';
    this.code = code;
  }
}
