import { ArrowLeft } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';

export function FocusLayout() {
  return (
    <div className="min-h-dvh bg-canvas">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex h-12 w-full max-w-shell items-center justify-between gap-3 px-4 md:px-6">
          <p className="text-xs font-semibold text-ink">IntHub · Assessment</p>
          <Link
            to="/assessments"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-body hover:text-ink"
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            Exit to assessments
          </Link>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-shell px-4 py-4 md:px-6">
        <Outlet />
      </main>
    </div>
  );
}
