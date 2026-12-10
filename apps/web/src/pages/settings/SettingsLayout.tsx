import { BellRing, Database, UserRound, type LucideIcon } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { SubTabs } from '@/components/layout/SubTabs';
import { cn } from '@/lib/cn';

interface SettingsLink {
  to: string;
  label: string;
  icon: LucideIcon;
}

const links: readonly SettingsLink[] = [
  { to: '/settings/account', label: 'Account & profile', icon: UserRound },
  { to: '/settings/alerts', label: 'Job alerts & matching', icon: BellRing },
  { to: '/settings/privacy', label: 'Data & privacy', icon: Database },
];

const subTabs = [
  { to: '/profile', label: 'Overview' },
  { to: '/skills', label: 'Verified skills' },
  { to: '/assessments', label: 'Assessments' },
  { to: '/settings/account', label: 'Settings' },
];

export function SettingsLayout() {
  return (
    <div className="pt-4">
      <div className="flex flex-col gap-2 pb-3 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="text-xl font-semibold text-ink">Profile and verified skills</h1>
        <SubTabs items={subTabs} label="Profile sections" />
      </div>

      <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings sections">
          <ul className="rounded-lg border border-line bg-card p-1.5">
            {links.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2 rounded-md px-2 py-1.5 text-xs',
                      isActive ? 'bg-primary-subtle font-semibold text-ink' : 'text-body hover:bg-canvas hover:text-ink',
                    )
                  }
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
