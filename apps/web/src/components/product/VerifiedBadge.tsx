import { Check } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface VerifiedBadgeProps {
  label?: string;
  detail?: string;
}

export function VerifiedBadge({ label = 'Verified', detail = 'Verified on this device' }: VerifiedBadgeProps) {
  return (
    <Badge tone="verified" title={detail}>
      <Check aria-hidden="true" className="size-3" />
      {label}
    </Badge>
  );
}
