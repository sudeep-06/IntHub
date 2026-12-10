import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function LiveAssessmentPage() {
  return (
    <div className="mx-auto w-full max-w-lg pt-6">
      <Card>
        <EmptyState
          title="This assessment is not open"
          description="Skill checks are not part of this release. No timer, score or result is shown because none can be produced yet."
          action={
            <Button asChild variant="primary" size="sm">
              <Link to="/assessments">Back to assessments</Link>
            </Button>
          }
        />
      </Card>
    </div>
  );
}
