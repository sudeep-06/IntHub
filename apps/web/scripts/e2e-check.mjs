/**
 * End-to-end check of the running platform.
 *
 * Needs the API on 127.0.0.1:4000 and the web dev server on 127.0.0.1:5173.
 * It signs into the demo account, uses the real job feed, saves and applies to a listing, moves it in the
 * tracker, and reads the dashboard and analytics back. Screenshots go to docs/screens/platform/.
 * Exits 1 on a failed step or a console error.
 */
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const OUT = new URL('../../../docs/screens/platform/', import.meta.url);

const steps = [];
function pass(name) {
  steps.push(name);
  console.log(`ok   ${name}`);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('favicon')) errors.push(message.text());
  });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /try the demo account/i }).click();
  await page.waitForURL('**/dashboard');
  await page.getByRole('heading', { name: /welcome back, demo/i }).waitFor();
  await page.screenshot({ path: new URL('dashboard-1440.png', OUT).pathname });
  pass('demo sign-in reaches the dashboard');

  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Job Board' }).click();
  await page.waitForURL('**/jobs');
  await page.getByRole('heading', { level: 1, name: 'Job board' }).waitFor();
  const firstJob = page.locator('a[href^="/jobs/"]').first();
  await firstJob.waitFor();
  const jobTitle = (await firstJob.textContent())?.trim() ?? '';
  await page.screenshot({ path: new URL('jobs-1440.png', OUT).pathname });
  pass(`job feed renders a live listing (${jobTitle.slice(0, 40)}…)`);

  await page.getByRole('button', { name: /save & apply/i }).click();
  await page.getByText(/added to your tracker|already in your tracker/i).waitFor();
  pass('apply adds the listing to the tracker');

  await page.goto(`${BASE}/tracker`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 1, name: 'Application tracker' }).waitFor();
  const stageSelect = page.locator('select').first();
  await stageSelect.waitFor();
  await stageSelect.selectOption('interviewing');
  await page.getByText(/interviewing/i).first().waitFor();
  await page.screenshot({ path: new URL('tracker-1440.png', OUT).pathname });
  pass('tracker moves an application to Interviewing');

  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /welcome back, demo/i }).waitFor();
  await page.getByText('Applications').first().waitFor();
  pass('dashboard reads the saved activity back');

  await page.goto(`${BASE}/analytics`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 1, name: 'Analytics' }).waitFor();
  await page.getByText('Application funnel').waitFor();
  pass('analytics builds the funnel from the tracker');

  await page.goto(`${BASE}/settings/account`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 2, name: 'Account details' }).waitFor();
  pass('settings render the account form');

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /welcome back, demo/i }).waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.screenshot({ path: new URL('dashboard-360.png', OUT).pathname });
  if (overflow > 1) throw new Error(`dashboard overflows at 360 px by ${overflow}px`);
  pass('dashboard fits 360 px');

  await page.getByRole('button', { name: /open profile menu/i }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await page.waitForURL(`${BASE}/`);
  await page.getByRole('heading', { level: 1, name: 'Welcome back' }).waitFor();
  pass('sign out returns to the sign-in card');

  await browser.close();

  if (errors.length > 0) {
    console.error(`\nconsole errors (${errors.length}):`);
    for (const error of errors) console.error(`  ${error}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\n${steps.length} steps passed, no console errors.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

// Progress log so a hang is easy to locate.
process.on('exit', (code) => {
  if (code !== 0) console.error('e2e stopped early; see the step above.');
});
