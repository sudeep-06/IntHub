import type { Env } from '../../config/env';
import type { Db } from '../../infra/db/client';
import type { Role } from '../../infra/db/schema';
import { conflict, forbidden, unauthorized } from '../../shared/errors';
import type { EmailService } from '../notifications/email-service';
import { toPublicUser, type UsersService } from '../users/service';
import { hashPassword, hashToken, newSessionToken, verifyPassword } from './password';
import type { SessionsRepository } from './repository';
import { UsersRepository } from '../users/repository';
import { consumeAuthToken, issueAuthToken } from './tokens';

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  role?: Role;
}

interface RequestMeta {
  ip?: string;
  userAgent?: string;
  requestId?: string;
}

export class AuthService {
  constructor(
    private readonly env: Env,
    private readonly users: UsersRepository,
    private readonly usersService: UsersService,
    private readonly sessions: SessionsRepository,
    private readonly db: Db,
    private readonly email: EmailService,
  ) {}

  private async enqueueVerificationEmail(user: { id: string; email: string; name: string }, requestId?: string): Promise<void> {
    const token = await issueAuthToken(this.db, user.id, 'verify_email');
    await this.email.enqueue({
      userId: user.id,
      to: user.email,
      template: 'email_verification',
      data: { name: user.name, verifyUrl: `${this.env.appBaseUrl}/verify-email?token=${token}` },
      idempotencyKey: `verify-email:${user.id}:${token.slice(0, 12)}`,
      requestId,
      metadata: { purpose: 'verify_email' },
    });
  }

  async register(input: RegisterInput, meta: RequestMeta) {
    const email = input.email.toLowerCase();
    const existing = await this.users.findByEmail(email);
    if (existing && !existing.deletedAt) {
      throw conflict('An account with this email already exists. Sign in instead.');
    }
    const requestedRole: Role = input.role === 'recruiter' ? 'recruiter' : 'candidate';
    // Platform administrators are never self-registered.
    const role: Role = this.env.adminEmails.includes(email) ? 'admin' : requestedRole;
    const user = await this.users.create({
      email,
      name: input.name.trim(),
      passwordHash: hashPassword(input.password),
      role,
    });
    await this.enqueueVerificationEmail(user, meta.requestId);
    const token = await this.openSession(user.id, meta);
    return { user: await this.usersService.getPublicUser(user.id), token };
  }

  async login(emailRaw: string, password: string, meta: RequestMeta) {
    const user = await this.users.findByEmail(emailRaw.toLowerCase());
    if (!user || user.deletedAt || user.status !== 'active' || !verifyPassword(password, user.passwordHash)) {
      // Same message for unknown email and wrong password (no account enumeration).
      throw unauthorized('Email or password is not correct.');
    }
    if (this.env.requireEmailVerification && !user.emailVerifiedAt) {
      throw forbidden('Verify your email before signing in. Check your inbox for the verification link.');
    }
    const token = await this.openSession(user.id, meta);
    const view = await this.users.viewById(user.id);
    return { user: view ? toPublicUser(view) : undefined, token };
  }

  async verifyEmailToken(token: string): Promise<void> {
    const userId = await consumeAuthToken(this.db, token, 'verify_email');
    await this.users.setEmailVerified(userId, new Date());
  }

  async resendVerification(userId: string, requestId?: string): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user || user.deletedAt) return;
    if (user.emailVerifiedAt) return;
    await this.enqueueVerificationEmail(user, requestId);
  }

  /** Always resolves (no account enumeration); emails only when the account exists. */
  async forgotPassword(emailRaw: string, requestId?: string): Promise<void> {
    const user = await this.users.findByEmail(emailRaw.toLowerCase());
    if (!user || user.deletedAt || user.status !== 'active') return;
    const token = await issueAuthToken(this.db, user.id, 'password_reset');
    await this.email.enqueue({
      userId: user.id,
      to: user.email,
      template: 'password_reset',
      data: { name: user.name, resetUrl: `${this.env.appBaseUrl}/reset-password?token=${token}` },
      idempotencyKey: `password-reset:${user.id}:${token.slice(0, 12)}`,
      requestId,
      metadata: { purpose: 'password_reset' },
    });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const userId = await consumeAuthToken(this.db, token, 'password_reset');
    await this.users.updatePasswordHash(userId, hashPassword(newPassword));
    // Mailbox ownership proven: mark verified + revoke every session.
    await this.users.setEmailVerified(userId, new Date());
    await this.sessions.revokeAllForUser(userId);
  }

  /** Opt-in demo login. Disabled unless ENABLE_DEMO_ACCOUNT=true with a DEMO_PASSWORD from the environment. */
  async demoLogin(meta: RequestMeta) {
    if (!this.env.enableDemo || !this.env.demoPassword || this.env.demoPassword.length < 12) {
      throw forbidden('The demo account is not enabled on this deployment.');
    }
    const email = 'demo@inthub.app';
    let user = await this.users.findByEmail(email);
    if (!user) {
      user = await this.users.create({
        email,
        name: 'Demo Candidate',
        passwordHash: hashPassword(this.env.demoPassword),
        role: 'candidate',
      });
    }
    if (user.deletedAt || user.status !== 'active') {
      throw forbidden('The demo account is unavailable.');
    }
    const token = await this.openSession(user.id, meta);
    return { user: await this.usersService.getPublicUser(user.id), token };
  }

  async logout(tokenHash: string | undefined): Promise<void> {
    if (tokenHash) await this.sessions.revokeByTokenHash(tokenHash);
  }

  private async openSession(userId: string, meta: RequestMeta): Promise<string> {
    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + this.env.sessionDays * 86_400_000);
    await this.sessions.create({
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      ipAddress: meta.ip ?? '',
      userAgent: meta.userAgent ?? '',
    });
    return token;
  }
}
