import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  BarChart3,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  Columns3,
  FileText,
  Inbox,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  SquareCode,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { initials } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

interface Tab {
  to: string;
  label: string;
  icon: LucideIcon;
}

const tabs: readonly Tab[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/jobs', label: 'Job Board', icon: BriefcaseBusiness },
  { to: '/tracker', label: 'Tracker', icon: Columns3 },
  { to: '/resume', label: 'Resume Builder', icon: FileText },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
];

const menu = [
  { to: '/profile', label: 'Profile', icon: UserRound },
  { to: '/skills', label: 'Verified skills', icon: ShieldCheck },
  { to: '/assessments', label: 'Assessments', icon: SquareCode },
  { to: '/settings/account', label: 'Settings', icon: Settings },
];

export function TopNav() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  // Role-aware navigation (UX only — the API enforces authorization).
  const visibleTabs: readonly Tab[] = [
    ...tabs,
    ...(user?.role === 'recruiter' || user?.role === 'admin'
      ? [
          { to: '/company', label: 'Company', icon: Building2 },
          { to: '/recruiter/jobs', label: 'Jobs', icon: BriefcaseBusiness },
          { to: '/recruiter/applications', label: 'Applicants', icon: Inbox },
        ]
      : []),
    ...(user?.role === 'admin' ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  const visibleMenu = [
    ...menu,
    { to: '/saved', label: 'Saved jobs', icon: Bookmark },
    { to: '/notifications', label: 'Notifications', icon: Bell },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas">
      <div className="mx-auto flex w-full max-w-shell items-center justify-between gap-3 px-4 md:px-6">
        <nav aria-label="Primary" className="flex min-w-0 items-stretch overflow-x-auto">
          {visibleTabs.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              aria-label={label}
              title={label}
              className={({ isActive }) =>
                cn(
                  'relative inline-flex shrink-0 items-center gap-1.5 px-2.5 py-4 text-xs font-medium transition-colors md:px-3',
                  isActive
                    ? 'text-ink after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary'
                    : 'text-body hover:text-ink',
                )
              }
            >
              <Icon aria-hidden="true" className="size-4" />
              {/* Icons only under 640 px so five tabs fit without a scrollbar; the aria-label keeps the name. */}
              <span className="hidden whitespace-nowrap sm:inline">{label}</span>
            </NavLink>
          ))}
        </nav>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line bg-card px-2 text-xs text-ink hover:bg-canvas">
            <span
              aria-hidden="true"
              className="grid size-5 place-items-center rounded-full bg-primary-subtle text-2xs font-semibold text-primary-strong"
            >
              {user ? initials(user.name) : 'IH'}
            </span>
            <span className="hidden max-w-[9rem] truncate sm:inline">{user?.name ?? 'Account'}</span>
            <ChevronDown aria-hidden="true" className="size-3.5 text-body" />
            <span className="sr-only">Open profile menu</span>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={6}
              className="z-40 w-52 rounded-md border border-line bg-card p-1 shadow-elevated"
            >
              <p className="truncate px-2 py-1.5 text-2xs text-body">
                {user?.email ?? 'Not signed in'}
                {user ? <span className="capitalize"> · {user.role}</span> : null}
              </p>
              {visibleMenu.map(({ to, label, icon: Icon }) => (
                <DropdownMenu.Item key={to} asChild>
                  <NavLink
                    to={to}
                    className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-ink outline-none data-[highlighted]:bg-canvas"
                  >
                    <Icon aria-hidden="true" className="size-4 text-body" />
                    {label}
                  </NavLink>
                </DropdownMenu.Item>
              ))}
              <DropdownMenu.Separator className="my-1 h-px bg-line" />
              <DropdownMenu.Item asChild>
                <button
                  type="button"
                  onClick={() => {
                    void signOut().then(() => navigate('/', { replace: true }));
                  }}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs text-ink outline-none data-[highlighted]:bg-canvas"
                >
                  <LogOut aria-hidden="true" className="size-4 text-body" />
                  Sign out
                </button>
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </header>
  );
}
