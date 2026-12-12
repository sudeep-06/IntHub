import { expect, test, type Page } from '@playwright/test';

const suffix = Date.now().toString(36);
const candidateEmail = `p10-browser-${suffix}@example.com`;

function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

test('jobs board loads with real results and no console errors', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/jobs');
  await expect(page.getByPlaceholder('Title, company, skill or keyword')).toBeVisible();
  // At least one real job card/link from the staging API renders.
  await expect(page.locator('a[href^="/jobs/"]').first()).toBeVisible({ timeout: 15_000 });
  expect(errors, `console errors: ${errors.join(' | ')}`).toHaveLength(0);
});

test('search filter updates URL and results', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/jobs');
  const box = page.getByPlaceholder('Title, company, skill or keyword');
  await box.fill('Engineer');
  await box.press('Enter');
  await expect.poll(() => new URL(page.url()).searchParams.get('q') ?? '').toContain('Engineer', { timeout: 10_000 });
  await expect(page.locator('a[href^="/jobs/"]').first()).toBeVisible({ timeout: 15_000 });
  expect(errors).toHaveLength(0);
});

test('unauthenticated dashboard redirects to welcome', async ({ page }) => {
  await page.goto('/dashboard');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/', { timeout: 10_000 });
});

test('candidate can register through the UI and reaches the app', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Create account' }).click();
  await page.getByLabel('Full name').fill('P10 Browser Candidate');
  await page.getByLabel('Email address').fill(candidateEmail);
  await page.getByLabel('Password').fill('p10-browser-pass-12345');
  await page.getByRole('button', { name: 'Create account' }).last().click();
  await expect.poll(() => new URL(page.url()).pathname).not.toBe('/', { timeout: 15_000 });
  expect(errors).toHaveLength(0);
});

test('session expiry: clearing auth returns to welcome on protected route', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Create account' }).click();
  await page.getByLabel('Full name').fill('P10 Expiry Candidate');
  await page.getByLabel('Email address').fill(`p10-expiry-${suffix}@example.com`);
  await page.getByLabel('Password').fill('p10-browser-pass-12345');
  await page.getByRole('button', { name: 'Create account' }).last().click();
  await expect.poll(() => new URL(page.url()).pathname).not.toBe('/', { timeout: 15_000 });
  await context.clearCookies();
  await page.goto('/saved');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/', { timeout: 10_000 });
});

test('unknown route while unauthenticated redirects to welcome', async ({ page }) => {
  // Observed behavior: the catch-all lives inside the authenticated branch, so
  // anonymous unknown paths land on Welcome (same guard as protected routes).
  await page.goto('/definitely-not-a-route-p10');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/', { timeout: 10_000 });
  await expect(page.getByLabel('Email address')).toBeVisible();
});
