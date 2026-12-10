/**
 * M1 visual check: capture every screen at four widths from the production build.
 * Output: docs/screens/m1/<screen>-<slug>-<width>.png plus report.json.
 *
 * Run: pnpm build && pnpm capture
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 360, height: 800 },
];

const SCREENS = [
  { id: '01', slug: 'welcome', path: '/' },
  { id: '02', slug: 'dashboard', path: '/dashboard' },
  { id: '03', slug: 'jobs', path: '/jobs' },
  { id: '04', slug: 'tracker', path: '/tracker' },
  { id: '05', slug: 'resume', path: '/resume' },
  { id: '06', slug: 'analytics', path: '/analytics' },
  { id: '07', slug: 'profile', path: '/profile' },
  { id: '08', slug: 'skills', path: '/skills' },
  { id: '09', slug: 'assessments', path: '/assessments' },
  { id: '10', slug: 'live-assessment', path: '/assessments/typescript-hooks/run' },
  { id: '11', slug: 'settings-account', path: '/settings/account' },
  { id: '12a', slug: 'settings-alerts', path: '/settings/alerts' },
  { id: '12b', slug: 'settings-privacy', path: '/settings/privacy' },
];

const OUT_DIR = resolve(process.cwd(), '../../docs/screens/m1');
mkdirSync(OUT_DIR, { recursive: true });

const server = await preview({
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  logLevel: 'warn',
});

const browser = await chromium.launch();
const report = [];

try {
  for (const screen of SCREENS) {
    for (const size of WIDTHS) {
      const context = await browser.newContext({
        viewport: size,
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
        colorScheme: 'light',
      });
      // Every screen needs a session now; the demo account is a real server-side account.
      await context.request.post('http://127.0.0.1:4173/api/auth/demo');
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:4173${screen.path}`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.addStyleTag({
        content: '*,*::before,*::after{animation:none!important;transition:none!important}',
      });
      await page.waitForTimeout(120);

      const diagnostics = await page.evaluate(() => {
        const root = document.documentElement;
        const overflow = root.scrollWidth > root.clientWidth + 1;
        const offenders = [];
        if (overflow) {
          const insideScroller = (element) => {
            let parent = element.parentElement;
            while (parent) {
              const style = getComputedStyle(parent);
              if (style.overflowX === 'auto' || style.overflowX === 'scroll') return true;
              parent = parent.parentElement;
            }
            return false;
          };
          for (const element of Array.from(document.body.querySelectorAll('*'))) {
            const rect = element.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            if (rect.right <= window.innerWidth + 1 && rect.left >= -1) continue;
            if (insideScroller(element)) continue;
            offenders.push({
              tag: element.tagName.toLowerCase(),
              text: (element.textContent ?? '').trim().slice(0, 48),
              left: Math.round(rect.left),
              right: Math.round(rect.right),
            });
            if (offenders.length >= 6) break;
          }
        }
        return {
          overflow,
          scrollWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
          pageHeight: root.scrollHeight,
          offenders,
        };
      });

      const file = `${screen.id}-${screen.slug}-${size.width}.png`;
      await page.screenshot({ path: resolve(OUT_DIR, file), fullPage: true });
      report.push({ screen: screen.id, slug: screen.slug, path: screen.path, ...size, file, ...diagnostics });
      console.log(`${file.padEnd(36)} overflow=${diagnostics.overflow} height=${diagnostics.pageHeight}`);
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}

writeFileSync(resolve(OUT_DIR, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
const failures = report.filter((entry) => entry.overflow);
console.log(`\ncaptures: ${report.length}, horizontal overflow: ${failures.length}`);
process.exitCode = failures.length > 0 ? 1 : 0;
