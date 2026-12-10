import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function NotFoundPage() {
  return (
    <div className="pt-6">
      <Card>
        <EmptyState
          title="This page does not exist"
          description="The address is not part of IntHub. Check the link, or go back to your dashboard."
          icon={Compass}
          action={
            <Button asChild variant="primary">
              <Link to="/dashboard">Go to dashboard</Link>
            </Button>
          }
        />
      </Card>
    </div>
  );
}
