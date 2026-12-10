import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface KPICardProps {
  label: string;
  value?: string;
  note?: string;
  delta?: { label: string; tone: 'match' | 'verified' | 'warning' | 'neutral' };
  icon?: LucideIcon;
  loading?: boolean;
}

export function KPICard({ label, value, note, delta, icon: Icon, loading = false }: KPICardProps) {
  return (
    <Card className="p-3.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-body">{label}</p>
        {Icon ? <Icon aria-hidden="true" className="size-4 text-faint" /> : null}
      </div>
      {loading ? (
        <div className="mt-1.5 space-y-1.5">
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-3 w-24" />
        </div>
      ) : (
        <>
          <p className="mt-0.5 text-2xl font-bold tabular text-ink">{value ?? '—'}</p>
          <div className="mt-0.5 flex min-h-5 items-center justify-between gap-2">
            <p className="text-2xs text-body">{note ?? 'No records yet'}</p>
            {delta ? <Badge tone={delta.tone}>{delta.label}</Badge> : null}
          </div>
        </>
      )}
    </Card>
  );
}
