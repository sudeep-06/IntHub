import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function AssessmentsPage() {
  return (
    <>
      <ContextBar chips={['Skill checks', 'Not open in this release']} />
      <div className="pt-4">
        <PageHeader
          title="Assessments"
          description="Timed skill checks are the next feature. Until they exist, every skill on your profile is marked self-reported."
        />
        <Card>
          <EmptyState
            title="No assessment is available"
            description="This release has no scored exercises, so nothing here can be called verified. The match score uses the skills you enter yourself."
            action={
              <Button asChild variant="primary" size="sm">
                <Link to="/skills">Manage your skills</Link>
              </Button>
            }
          />
        </Card>
      </div>
    </>
  );
}
