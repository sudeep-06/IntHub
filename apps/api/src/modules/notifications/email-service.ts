import { eq } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import { emailDeliveries, type EmailDeliveryRow } from '../../infra/db/schema';
import type { EmailProvider } from '../../infra/email';
import { renderEmail, type EmailTemplateName, type TemplateData } from '../../infra/email-templates';
import type { Logger } from '../../infra/logger';
import type { JobQueue } from '../../infra/queue';

export interface EnqueueEmailInput {
  userId?: string | null;
  to: string;
  template: EmailTemplateName;
  data: Omit<TemplateData, 'appBaseUrl'>;
  idempotencyKey: string;
  requestId?: string;
  /** Safe metadata only (no tokens/bodies). */
  metadata?: Record<string, unknown>;
}

const MAX_DELIVERY_ATTEMPTS = 3;

/**
 * Transactional email service. Flow: enqueue() persists a delivery row
 * (status=queued, idempotent by key) and queues an `email.send` job;
 * the worker calls deliver(), which only marks `sent` after the provider
 * confirms acceptance (returns a message id). Failures retry via the
 * queue backoff and dead-letter the delivery on exhaustion.
 */
export class EmailService {
  constructor(
    private readonly db: Db,
    private readonly queue: JobQueue,
    private readonly provider: EmailProvider,
    private readonly opts: { appBaseUrl: string; emailFrom: string },
    private readonly log?: Logger,
  ) {}

  get providerName(): string {
    return this.provider.name;
  }

  async enqueue(input: EnqueueEmailInput): Promise<EmailDeliveryRow> {
    const rendered = renderEmail(input.template, { ...input.data, appBaseUrl: this.opts.appBaseUrl });
    const values = {
      userId: input.userId ?? null,
      toEmail: input.to,
      template: input.template,
      subject: rendered.subject,
      idempotencyKey: input.idempotencyKey,
      requestId: input.requestId ?? '',
      metadata: input.metadata ?? {},
      status: 'queued',
    };
    const [inserted] = await this.db
      .insert(emailDeliveries)
      .values(values)
      .onConflictDoNothing({ target: emailDeliveries.idempotencyKey })
      .returning();
    const delivery =
      inserted ??
      (await this.db
        .select()
        .from(emailDeliveries)
        .where(eq(emailDeliveries.idempotencyKey, input.idempotencyKey))
        .limit(1))[0];
    if (!delivery) throw new Error('Failed to persist email delivery.');
    if (inserted) {
      await this.queue.enqueue(
        'email.send',
        { deliveryId: delivery.id, templateData: input.data },
        {
          idempotencyKey: `email:${delivery.id}`,
          maxAttempts: MAX_DELIVERY_ATTEMPTS,
          requestId: input.requestId ?? '',
        },
      );
      this.log?.info(
        { deliveryId: delivery.id, template: input.template, to: input.to, requestId: input.requestId ?? '' },
        'email queued',
      );
    }
    return delivery;
  }

  /** Worker entry point. Throws on provider failure so the queue retries/dead-letters. */
  async deliver(deliveryId: string, templateData?: Record<string, unknown>): Promise<void> {
    const [delivery] = await this.db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.id, deliveryId))
      .limit(1);
    if (!delivery) throw new Error(`Email delivery ${deliveryId} not found.`);
    if (delivery.status === 'sent') {
      this.log?.info({ deliveryId, provider: delivery.provider }, 'email already sent; skipping provider call (idempotent)');
      return;
    }
    if (delivery.status === 'dead') {
      this.log?.warn({ deliveryId }, 'email delivery is dead; skipping');
      return;
    }
    const attempts = delivery.attempts + 1;
    const rendered = renderEmail(delivery.template as EmailTemplateName, {
      ...(templateData as TemplateData | undefined),
      appBaseUrl: this.opts.appBaseUrl,
    });
    try {
      const result = await this.provider.send({
        to: delivery.toEmail,
        from: this.opts.emailFrom,
        subject: delivery.subject,
        html: rendered.html,
        text: rendered.text,
        idempotencyKey: delivery.idempotencyKey,
      });
      await this.db
        .update(emailDeliveries)
        .set({
          status: 'sent',
          provider: this.provider.name,
          providerMessageId: result.providerMessageId,
          attempts,
          lastError: '',
          updatedAt: new Date(),
        })
        .where(eq(emailDeliveries.id, deliveryId));
      this.log?.info(
        {
          deliveryId,
          provider: this.provider.name,
          providerMessageId: result.providerMessageId,
          template: delivery.template,
          attempts,
          ...(this.provider.name === 'mock' ? { warning: 'mock provider — message was NOT really delivered' } : {}),
        },
        'email sent (provider-confirmed)',
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const dead = attempts >= MAX_DELIVERY_ATTEMPTS;
      await this.db
        .update(emailDeliveries)
        .set({
          status: dead ? 'dead' : 'failed',
          provider: this.provider.name,
          attempts,
          lastError: message.slice(0, 500),
          updatedAt: new Date(),
        })
        .where(eq(emailDeliveries.id, deliveryId));
      this.log?.warn(
        { deliveryId, provider: this.provider.name, attempts, dead, error: message },
        'email delivery failed',
      );
      throw err;
    }
  }
}
