/**
 * API error type and HTTP rendering — port of crates/api/src/error.rs.
 * Every error is rendered as `{error: {code, message}}` with an HTTP status.
 */

export type ErrorCode =
  | 'validation_error'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'invalid_otp'
  | 'otp_expired'
  | 'upload_unavailable'
  | 'internal';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  validation_error: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  invalid_otp: 400,
  otp_expired: 400,
  upload_unavailable: 503,
  internal: 500
};

export class ApiError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get status(): number {
    return STATUS_BY_CODE[this.code];
  }

  static validation(message: string): ApiError {
    return new ApiError('validation_error', message);
  }
  static unauthorized(message: string): ApiError {
    return new ApiError('unauthorized', message);
  }
  static forbidden(message: string): ApiError {
    return new ApiError('forbidden', message);
  }
  static notFound(message: string): ApiError {
    return new ApiError('not_found', message);
  }
  static conflict(message: string): ApiError {
    return new ApiError('conflict', message);
  }
  static rateLimited(message: string): ApiError {
    return new ApiError('rate_limited', message);
  }
  static invalidOtp(message: string): ApiError {
    return new ApiError('invalid_otp', message);
  }
  static otpExpired(message: string): ApiError {
    return new ApiError('otp_expired', message);
  }
  static uploadUnavailable(message: string): ApiError {
    return new ApiError('upload_unavailable', message);
  }
  static internal(message = 'internal server error'): ApiError {
    return new ApiError('internal', message);
  }
}

export function errorBody(error: ApiError): { error: { code: string; message: string } } {
  return { error: { code: error.code, message: error.message } };
}
