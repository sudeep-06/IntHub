import { describe, expect, it } from 'vitest';
import { AppError, err, isOk, ok, unwrapOr } from '@/core/errors';

describe('Result', () => {
  it('wraps a value', () => {
    const result = ok(42);
    expect(result.ok).toBe(true);
    expect(unwrapOr(result, 0)).toBe(42);
  });

  it('carries an error', () => {
    const failure = new AppError({ code: 'NOT_FOUND', message: 'Job not found.' });
    const result = err(failure);
    expect(isOk(result)).toBe(false);
    expect(unwrapOr(result, 7)).toBe(7);
    if (!result.ok) expect(result.error.code).toBe('NOT_FOUND');
  });
});

describe('AppError', () => {
  it('keeps code, message and retry flag', () => {
    const error = new AppError({ code: 'TIMEOUT', message: 'The source did not answer.', retryable: true });
    expect(error.code).toBe('TIMEOUT');
    expect(error.retryable).toBe(true);
    expect(error).toBeInstanceOf(Error);
    expect(error.toJSON()).toEqual({ code: 'TIMEOUT', message: 'The source did not answer.', retryable: true });
  });

  it('does not double-wrap an AppError', () => {
    const original = new AppError({ code: 'OFFLINE', message: 'Offline.' });
    expect(AppError.unknown(original)).toBe(original);
  });

  it('wraps an unknown value with a safe message', () => {
    const wrapped = AppError.unknown(new TypeError('internal detail'));
    expect(wrapped.code).toBe('UNKNOWN');
    expect(wrapped.message).toBe('Something went wrong.');
    expect(wrapped.cause).toBeInstanceOf(TypeError);
  });
});
