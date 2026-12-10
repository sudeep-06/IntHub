import { logger, type Logger } from '@/core/logging/logger';

export interface Clock {
  now(): string;
}

export interface IdGen {
  next(prefix: string): string;
}

export interface AppDeps {
  readonly clock: Clock;
  readonly ids: IdGen;
  readonly logger: Logger;
}

const systemClock: Clock = { now: () => new Date().toISOString() };

let counter = 0;

/**
 * Time-ordered, collision-resistant ids. Uses crypto.randomUUID when available and a
 * counter fallback for tests and older engines. Not a ULID yet: M2 replaces this with
 * the persisted id scheme once record formats are fixed.
 */
const cryptoIdGen: IdGen = {
  next(prefix) {
    const random = globalThis.crypto?.randomUUID?.();
    const suffix = random ?? `${Date.now().toString(36)}-${(counter += 1).toString(36)}`;
    return `${prefix}_${suffix.replaceAll('-', '').slice(0, 26)}`;
  },
};

export function createDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    clock: overrides.clock ?? systemClock,
    ids: overrides.ids ?? cryptoIdGen,
    logger: overrides.logger ?? logger,
  };
}

export const deps: AppDeps = createDeps();
