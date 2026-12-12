import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

/** Stable machine-readable error codes. The frontend switches on `code`, never on message text. */
export const ErrorCodes = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL: 'INTERNAL',
  UPSTREAM: 'UPSTREAM',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: unknown;

  constructor(status: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, ErrorCodes.VALIDATION_FAILED, message, details);
export const unauthorized = (message = 'Sign in to continue.') =>
  new ApiError(401, ErrorCodes.UNAUTHORIZED, message);
export const forbidden = (message = 'You do not have access to this resource.') =>
  new ApiError(403, ErrorCodes.FORBIDDEN, message);
export const notFound = (message = 'Resource not found.') =>
  new ApiError(404, ErrorCodes.NOT_FOUND, message);
export const conflict = (message: string, details?: unknown) =>
  new ApiError(409, ErrorCodes.CONFLICT, message, details);

export function errorBody(code: string, message: string, details?: unknown) {
  return { error: { code, message, ...(details !== undefined ? { details } : {}) } };
}

/** Centralized error handler — the only place error responses are shaped. */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = (req as Request & { requestId?: string }).requestId;
  if (err instanceof ApiError) {
    res.status(err.status).json({ ...errorBody(err.code, err.message, err.details), requestId });
    return;
  }
  // Multer upload errors: size/type problems are client errors, not 500s.
  const errName = (err as { name?: string })?.name;
  const errCode = (err as { code?: string })?.code;
  if (errName === 'MulterError') {
    if (errCode === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ ...errorBody(ErrorCodes.VALIDATION_FAILED, 'Uploaded file is too large.'), requestId });
      return;
    }
    res.status(400).json({ ...errorBody(ErrorCodes.VALIDATION_FAILED, 'Invalid file upload.'), requestId });
    return;
  }
  if (err instanceof ZodError) {
    res
      .status(400)
      .json({ ...errorBody(ErrorCodes.VALIDATION_FAILED, 'Request validation failed.', err.flatten()), requestId });
    return;
  }
  const message = err instanceof Error ? err.message : 'Internal server error.';
  // Log server-side; never leak stack traces or internals to the client.
  req.log?.error({ err, msg: message });
  res.status(500).json({ ...errorBody(ErrorCodes.INTERNAL, 'Something went wrong. Please try again.'), requestId });
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ ...errorBody(ErrorCodes.NOT_FOUND, 'Not found.'), requestId: req.requestId });
}
