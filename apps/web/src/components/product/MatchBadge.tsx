import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';

interface MatchBadgeProps {
  score: number;
  level?: string;
  className?: string;
}

/**
 * Match score and skill level are two different facts, so they stay two elements.
 * The score is never described as a probability or a hire chance.
 */
export function MatchBadge({ score, level, className }: MatchBadgeProps) {
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <Badge tone="match" aria-label={`Match ${score} out of 100`} title="Match score from five weighted parts">
        {score}% Match
      </Badge>
      {level ? <Badge tone="neutral">{level}</Badge> : null}
    </span>
  );
}
