import { Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: ReactNode;
}

export function EmptyState({ title, description, icon: Icon = Inbox, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      <span className="grid size-9 place-items-center rounded-full border border-line bg-canvas">
        <Icon aria-hidden="true" className="size-4 text-body" />
      </span>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="max-w-sm text-xs text-body">{description}</p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
