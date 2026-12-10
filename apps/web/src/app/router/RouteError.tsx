import { useRouteError } from 'react-router-dom';
import { ErrorState } from '@/components/feedback/ErrorState';
import { Button } from '@/components/ui/button';

export function RouteError() {
  const error = useRouteError();
  const message =
    error instanceof Error && error.message.length > 0 ? error.message : 'The page could not be shown.';

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4">
      <div className="w-full max-w-md rounded-lg border border-line bg-card">
        <ErrorState
          title="This page stopped"
          message={message}
          onRetry={() => window.location.reload()}
          action={
            <Button asChild variant="secondary">
              <a href="/dashboard">Go to dashboard</a>
            </Button>
          }
        />
      </div>
    </div>
  );
}
