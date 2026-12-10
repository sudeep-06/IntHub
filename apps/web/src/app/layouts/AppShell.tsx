import { Outlet } from 'react-router-dom';
import { OfflineBanner } from '@/components/layout/OfflineBanner';
import { TopNav } from '@/components/layout/TopNav';

export function AppShell() {
  return (
    <div className="min-h-dvh bg-canvas">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <OfflineBanner />
      <TopNav />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-shell px-4 py-4 md:px-6">
        <Outlet />
      </main>
    </div>
  );
}
