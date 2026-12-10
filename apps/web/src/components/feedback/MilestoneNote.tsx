import { Info } from 'lucide-react';

interface MilestoneNoteProps {
  milestone: string;
  children?: string;
}

/**
 * Marks a screen that is intentionally a layout shell. It keeps the milestone honest:
 * no fake numbers and no controls that do nothing.
 */
export function MilestoneNote({ milestone, children }: MilestoneNoteProps) {
  return (
    <p className="flex items-start gap-1.5 rounded-md border border-line bg-canvas px-2.5 py-2 text-2xs text-body">
      <Info aria-hidden="true" className="mt-px size-3.5 shrink-0 text-faint" />
      <span>
        Layout shell from {milestone}.{' '}
        {children ?? 'Real data and actions arrive in a later milestone; this screen shows no sample records.'}
      </span>
    </p>
  );
}
