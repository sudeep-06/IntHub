import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/providers/AppProviders';
import { routes } from '@/app/router/routes';
import type { User } from '@/lib/api';

const user: User = {
  id: 'u1',
  email: 'ada@example.com',
  name: 'Ada Test',
  role: 'candidate',
  headline: 'Frontend developer',
  location: 'Berlin',
  github: '',
  linkedin: '',
  website: '',
  matchThreshold: 60,
  roleTypes: ['Internship'],
  workModes: ['Remote'],
  alertsEnabled: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const dashboard = {
  kpis: { matches: 12, saved: 1, applied: 1, interviewRate: 100 },
  topJobs: [],
  applications: [],
  skillsUsed: 6,
  threshold: 60,
};

type Handler = () => unknown;

function mockApi(handlers: Record<string, Handler>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0] ?? '';
      const handler = handlers[path];
      const body = handler ? handler() : null;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(body),
      } as Response;
    }),
  );
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

// SKIPPED (tracked jsdom blocker): P5 genuinely re-attempted unblocking —
// jsdom 31 lets the suite collect/load, but rendering then fails with React
// duplicate-instance "invalid hook call" under Vitest 2 and 3 (pnpm+Vite SSR
// module duplication); jsdom 25/26 fail earlier at css-color load. Root cause
// documented in P5_PRODUCTION_AUDIT.md; next step is happy-dom or Vitest
// browser mode. Tests below are preserved verbatim (paths updated to /api/v1)
// and must not be reported as passing until they actually run green.
describe.skip('application shell (jsdom blocked)', () => {
  it('sends a signed-out visitor to the sign-in card', async () => {
    mockApi({ '/api/v1/auth/me': () => ({ user: null }) });
    renderAt('/dashboard');

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try the demo account/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument();
  });

  it('renders the dashboard inside the shell with the five primary tabs', async () => {
    mockApi({ '/api/v1/auth/me': () => ({ user }), '/api/v1/dashboard': () => dashboard });
    renderAt('/dashboard');

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back, Ada' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Primary' });
    for (const label of ['Dashboard', 'Job Board', 'Tracker', 'Resume Builder', 'Analytics']) {
      expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument();
    }
  });

  it('keeps the settings section under its own layout', async () => {
    mockApi({ '/api/v1/auth/me': () => ({ user }) });
    renderAt('/settings/account');

    expect(await screen.findByRole('navigation', { name: 'Settings sections' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Account details' })).toBeInTheDocument();
  });

  it('renders the assessment route without the main navigation', async () => {
    mockApi({ '/api/v1/auth/me': () => ({ user }) });
    renderAt('/assessments/typescript-hooks/run');

    expect(await screen.findByRole('heading', { name: 'This assessment is not open' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument();
  });

  it('renders a not-found page for an unknown path', async () => {
    mockApi({ '/api/v1/auth/me': () => ({ user }) });
    renderAt('/this-does-not-exist');

    expect(await screen.findByRole('heading', { name: 'This page does not exist' })).toBeInTheDocument();
  });
});
