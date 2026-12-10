export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEvent {
  at: string;
  level: LogLevel;
  type: string;
  code?: string;
  entityType?: string;
  entityId?: string;
  durationMs?: number;
  count?: number;
  bytes?: number;
}

const MAX_EVENTS = 500;

/**
 * Local-only structured log. It never leaves the browser and it stores an allowlist
 * of fields: no resume text, notes, contact data, search strings or full URLs.
 */
const buffer: LogEvent[] = [];

function push(event: LogEvent): void {
  buffer.push(event);
  if (buffer.length > MAX_EVENTS) buffer.splice(0, buffer.length - MAX_EVENTS);
}

export const logger = {
  debug(type: string, detail: Omit<LogEvent, 'at' | 'level' | 'type'> = {}): void {
    push({ at: new Date().toISOString(), level: 'debug', type, ...detail });
  },
  info(type: string, detail: Omit<LogEvent, 'at' | 'level' | 'type'> = {}): void {
    push({ at: new Date().toISOString(), level: 'info', type, ...detail });
  },
  warn(type: string, detail: Omit<LogEvent, 'at' | 'level' | 'type'> = {}): void {
    push({ at: new Date().toISOString(), level: 'warn', type, ...detail });
  },
  error(type: string, detail: Omit<LogEvent, 'at' | 'level' | 'type'> = {}): void {
    push({ at: new Date().toISOString(), level: 'error', type, ...detail });
  },
  recent(): readonly LogEvent[] {
    return [...buffer];
  },
  clear(): void {
    buffer.length = 0;
  },
};

export type Logger = typeof logger;
