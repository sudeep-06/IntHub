import { Badge } from '@/components/ui/badge';

interface SkillChipProps {
  name: string;
  evidence?: 'stated' | 'inferred' | 'user';
}

const evidenceLabel: Record<NonNullable<SkillChipProps['evidence']>, string> = {
  stated: 'Listed by the source',
  inferred: 'Found in the description',
  user: 'Added by you',
};

export function SkillChip({ name, evidence }: SkillChipProps) {
  return (
    <Badge tone="skill" title={evidence ? evidenceLabel[evidence] : undefined}>
      {name}
    </Badge>
  );
}
