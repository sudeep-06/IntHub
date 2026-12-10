import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface ContextBarProps {
  chips?: readonly string[];
  children?: ReactNode;
  className?: string;
}

export function ContextBar({ chips = [], children, className }: ContextBarProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-2.5 md:px-6',
        className,
      )}
    >
      <ul className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-body">
        {chips.map((chip, index) => (
          <li key={chip} className="flex items-center gap-2">
            {index > 0 ? (
              <span aria-hidden="true" className="text-faint">
                •
              </span>
            ) : null}
            <span>{chip}</span>
          </li>
        ))}
      </ul>
      {children ? <div className="flex items-center gap-2">{children}</div> : null}
    </div>
  );
}
