import type { Env } from '../config/env';
import type { Logger } from './logger';

/**
 * Transactional email provider abstraction. Implementations must only
 * resolve when the provider has accepted the message (returned an id);
 * callers must never report delivery on a mere enqueue.
 */
export interface EmailMessage {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
}

export interface EmailProvider {
  readonly name: 'resend' | 'mock' | 'unconfigured';
  send(message: EmailMessage): Promise<{ providerMessageId: string }>;
}

type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

/** Resend (https://resend.com) via fetch — no SDK dependency, header idempotency. */
export class ResendProvider implements EmailProvider {
  readonly name = 'resend' as const;

  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: FetchFn = fetch,
  ) {}

  async send(message: EmailMessage): Promise<{ providerMessageId: string }> {
    const response = await this.fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        'content-type': 'application/json',
        'idempotency-key': message.idempotencyKey,
      },
      body: JSON.stringify({
        from: message.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Resend returned ${response.status}: ${body.slice(0, 300)}`);
    }
    const data = (await response.json()) as { id?: string };
    if (!data.id) throw new Error('Resend response missing message id');
    return { providerMessageId: data.id };
  }
}

export interface MockSentMessage extends EmailMessage {
  providerMessageId: string;
}

/**
 * In-memory provider for development/tests. Sends are recorded, never leave
 * the process. Deliveries through this provider are labeled provider='mock'
 * everywhere so they can never be mistaken for real delivery.
 */
export class MockEmailProvider implements EmailProvider {
  readonly name = 'mock' as const;
  readonly sent: MockSentMessage[] = [];
  failNext = 0; // test hook: fail the next N sends
  private counter = 0;

  async send(message: EmailMessage): Promise<{ providerMessageId: string }> {
    if (this.failNext > 0) {
      this.failNext -= 1;
      throw new Error('mock provider forced failure');
    }
    const providerMessageId = `mock-${++this.counter}`;
    this.sent.push({ ...message, providerMessageId });
    if (this.sent.length > 500) this.sent.splice(0, this.sent.length - 500);
    return { providerMessageId };
  }
}

/** Honest-failure provider used when email is not configured (e.g. production without Resend). */
export class UnconfiguredEmailProvider implements EmailProvider {
  readonly name = 'unconfigured' as const;
  async send(_message: EmailMessage): Promise<{ providerMessageId: string }> {
    throw new Error('email_provider_not_configured');
  }
}

/**
 * Provider selection:
 * - EMAIL_PROVIDER=resend → Resend (needs RESEND_API_KEY, else unconfigured)
 * - EMAIL_PROVIDER=mock   → in-memory mock (dev/tests; labeled mock)
 * - auto                  → Resend if key present; mock in non-production;
 *                           unconfigured in production (never fake-deliver).
 */
export function createEmailProvider(
  env: Env,
  log?: Logger,
  overrides: { fetchImpl?: FetchFn; mock?: MockEmailProvider } = {},
): EmailProvider {
  const mode = env.emailProvider;
  if (mode === 'mock') {
    log?.warn('email provider = mock (messages are NOT really delivered)');
    return overrides.mock ?? new MockEmailProvider();
  }
  if (mode === 'resend' || (mode === 'auto' && env.resendApiKey)) {
    if (!env.resendApiKey) {
      log?.error('EMAIL_PROVIDER=resend but RESEND_API_KEY is missing; email disabled');
      return new UnconfiguredEmailProvider();
    }
    return new ResendProvider(env.resendApiKey, overrides.fetchImpl);
  }
  if (env.isProduction) {
    log?.warn('email provider unconfigured in production; email.send jobs will dead-letter until RESEND_API_KEY is set');
    return new UnconfiguredEmailProvider();
  }
  log?.warn('email provider = mock (no RESEND_API_KEY set; messages are NOT really delivered)');
  return overrides.mock ?? new MockEmailProvider();
}
