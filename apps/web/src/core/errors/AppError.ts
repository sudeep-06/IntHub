export const ERROR_CODES = [
  'VALIDATION',
  'NOT_FOUND',
  'DUPLICATE_APPLICATION',
  'INVALID_TRANSITION',
  'CONFLICT_RETRY',
  'STORAGE_UNAVAILABLE',
  'QUOTA_EXCEEDED',
  'WRITE_FAILED',
  'EXPORT_FAILED',
  'RESTORE_FAILED',
  'IMPORT_INVALID',
  'UNSUPPORTED_VERSION',
  'OFFLINE',
  'OFFLINE_BYPASS',
  'NETWORK',
  'TIMEOUT',
  'RATE_LIMITED',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_RATE_LIMIT',
  'PROVIDER_BAD_RESPONSE',
  'SCHEMA_INVALID',
  'BODY_TOO_LARGE',
  'URL_NOT_ALLOWED',
  'PROFILE_INCOMPLETE',
  'ATTEMPT_EXPIRED',
  'RETAKE_COOLDOWN',
  'RUN_FAILED',
  'UNKNOWN',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

type ContextValue = string | number | boolean;

export interface AppErrorOptions {
  code: ErrorCode;
  message: string;
  retryable?: boolean;
  cause?: unknown;
  context?: Readonly<Record<string, ContextValue>>;
}

/**
 * One error shape for the whole app. Use cases return Result<_, AppError> instead of
 * throwing for expected failures. Messages are safe to show: no personal data.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly context: Readonly<Record<string, ContextValue>>;

  constructor({ code, message, retryable = false, cause, context = {} }: AppErrorOptions) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'AppError';
    this.code = code;
    this.retryable = retryable;
    this.context = context;
  }

  static unknown(cause: unknown, message = 'Something went wrong.'): AppError {
    if (cause instanceof AppError) return cause;
    return new AppError({ code: 'UNKNOWN', message, cause });
  }

  toJSON(): { code: ErrorCode; message: string; retryable: boolean } {
    return { code: this.code, message: this.message, retryable: this.retryable };
  }
}

const RETRYABLE: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'NETWORK',
  'TIMEOUT',
  'RATE_LIMITED',
  'PROVIDER_UNAVAILABLE',
  'CONFLICT_RETRY',
]);

export function isRetryable(code: ErrorCode): boolean {
  return RETRYABLE.has(code);
}
