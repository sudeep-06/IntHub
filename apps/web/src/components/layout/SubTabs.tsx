import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';

interface SubTabsProps {
  items: readonly { to: string; label: string }[];
  label: string;
}

export function SubTabs({ items, label }: SubTabsProps) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-1">
      {items.map(({ to, label: itemLabel }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            cn(
              'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              isActive ? 'border border-line bg-card text-ink' : 'border border-transparent text-body hover:text-ink',
            )
          }
        >
          {itemLabel}
        </NavLink>
      ))}
    </nav>
  );
}
