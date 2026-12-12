export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function page(title: string, bodyHtml: string, fallbackText: string): RenderedEmail {
  return {
    subject: title,
    html: `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#111;line-height:1.5">${bodyHtml}<p style="color:#666;font-size:12px">IntHub · <a href="https://inthub.app">inthub.app</a></p></body></html>`,
    text: fallbackText,
  };
}

function button(url: string, label: string): string {
  return `<p><a href="${esc(url)}" style="display:inline-block;background:#D0432C;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${esc(label)}</a></p>`;
}

export type EmailTemplateName =
  | 'email_verification'
  | 'password_reset'
  | 'recruiter_invitation'
  | 'application_submitted'
  | 'application_status_changed'
  | 'application_shortlisted'
  | 'interview_scheduled'
  | 'application_rejected'
  | 'application_withdrawn'
  | 'job_published';

export interface TemplateData {
  name?: string;
  verifyUrl?: string;
  resetUrl?: string;
  inviteUrl?: string;
  companyName?: string;
  jobTitle?: string;
  candidateName?: string;
  stageLabel?: string;
  appBaseUrl: string;
}

export function renderEmail(template: EmailTemplateName, data: TemplateData): RenderedEmail {
  const first = (data.name ?? '').split(' ')[0];
  const greeting = first ? `Hi ${esc(first)},` : 'Hi,';
  switch (template) {
    case 'email_verification':
      return page(
        'Verify your IntHub email',
        `<p>${greeting}</p><p>Confirm your email address to finish setting up your IntHub account.</p>${button(data.verifyUrl ?? data.appBaseUrl, 'Verify email')}<p>If you did not create this account, ignore this email.</p>`,
        `Verify your IntHub email: ${data.verifyUrl ?? data.appBaseUrl}`,
      );
    case 'password_reset':
      return page(
        'Reset your IntHub password',
        `<p>${greeting}</p><p>We received a request to reset your password. This link expires in 1 hour.</p>${button(data.resetUrl ?? data.appBaseUrl, 'Reset password')}<p>If you did not request this, ignore this email — your password is unchanged.</p>`,
        `Reset your IntHub password (expires in 1 hour): ${data.resetUrl ?? data.appBaseUrl}`,
      );
    case 'recruiter_invitation':
      return page(
        `You've been invited to ${data.companyName ?? 'a company'} on IntHub`,
        `<p>${greeting}</p><p>You were invited to join <strong>${esc(data.companyName ?? 'a company')}</strong> as a recruiter on IntHub.</p>${button(data.inviteUrl ?? data.appBaseUrl, 'Accept invitation')}<p>This invitation expires in 7 days.</p>`,
        `Accept your IntHub invitation for ${data.companyName ?? 'a company'}: ${data.inviteUrl ?? data.appBaseUrl}`,
      );
    case 'application_submitted':
      return page(
        `New applicant for ${data.jobTitle ?? 'your role'}`,
        `<p>A candidate just applied for <strong>${esc(data.jobTitle ?? 'your role')}</strong> at ${esc(data.companyName ?? 'your company')}.${data.candidateName ? ` Applicant: ${esc(data.candidateName)}.` : ''}</p>${button(data.appBaseUrl + '/recruiter/applications', 'Review applicants')}`,
        `New applicant for ${data.jobTitle ?? 'your role'} at ${data.companyName ?? 'your company'}. Review: ${data.appBaseUrl}/recruiter/applications`,
      );
    case 'application_shortlisted':
      return page(
        `Shortlisted: ${data.jobTitle ?? 'your application'}`,
        `<p>${greeting}</p><p>Good news — your application for <strong>${esc(data.jobTitle ?? '')}</strong> at ${esc(data.companyName ?? '')} has been shortlisted.</p>${button(data.appBaseUrl + '/tracker', 'View tracker')}`,
        `Your application for ${data.jobTitle ?? ''} was shortlisted. Track it: ${data.appBaseUrl}/tracker`,
      );
    case 'interview_scheduled':
      return page(
        `Interview next step: ${data.jobTitle ?? 'your application'}`,
        `<p>${greeting}</p><p>Your application for <strong>${esc(data.jobTitle ?? '')}</strong> at ${esc(data.companyName ?? '')} moved to the interview stage. Watch your tracker/email for scheduling details from the employer.</p>${button(data.appBaseUrl + '/tracker', 'View tracker')}`,
        `Interview stage reached for ${data.jobTitle ?? ''}. Details: ${data.appBaseUrl}/tracker`,
      );
    case 'application_rejected':
      return page(
        `Update on ${data.jobTitle ?? 'your application'}`,
        `<p>${greeting}</p><p>Thank you for applying to <strong>${esc(data.jobTitle ?? '')}</strong> at ${esc(data.companyName ?? '')}. The employer has decided not to move forward this time.</p>${button(data.appBaseUrl + '/jobs', 'Browse more roles')}`,
        `Update on your application for ${data.jobTitle ?? ''}: not moving forward. More roles: ${data.appBaseUrl}/jobs`,
      );
    case 'application_withdrawn':
      return page(
        `Candidate withdrew: ${data.jobTitle ?? 'application'}`,
        `<p>A candidate withdrew their application for <strong>${esc(data.jobTitle ?? '')}</strong>${data.candidateName ? ` (${esc(data.candidateName)})` : ''}.</p>${button(data.appBaseUrl + '/recruiter/applications', 'View applicants')}`,
        `A candidate withdrew from ${data.jobTitle ?? ''}. ${data.appBaseUrl}/recruiter/applications`,
      );
    case 'job_published':
      return page(
        `Job published: ${data.jobTitle ?? ''}`,
        `<p>Your job <strong>${esc(data.jobTitle ?? '')}</strong> at ${esc(data.companyName ?? '')} is now live.</p>${button(data.appBaseUrl + '/recruiter/jobs', 'Manage jobs')}`,
        `Job published: ${data.jobTitle ?? ''}. Manage: ${data.appBaseUrl}/recruiter/jobs`,
      );
    case 'application_status_changed':
    default:
      return page(
        `Application update: ${data.jobTitle ?? ''}`,
        `<p>${greeting}</p><p>Your application for <strong>${esc(data.jobTitle ?? '')}</strong> at ${esc(data.companyName ?? '')} is now <strong>${esc(data.stageLabel ?? 'updated')}</strong>.</p>${button(data.appBaseUrl + '/tracker', 'View tracker')}`,
        `Your application for ${data.jobTitle ?? ''} is now ${data.stageLabel ?? 'updated'}. ${data.appBaseUrl}/tracker`,
      );
  }
}
