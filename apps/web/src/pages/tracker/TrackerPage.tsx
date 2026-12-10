import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, relativeTime, type Application, type Stage } from '@/lib/api';

const columns: { stage: Stage; title: string; hint: string }[] = [
  { stage: 'saved', title: 'Saved', hint: 'Shortlisted, not applied yet' },
  { stage: 'applied', title: 'Applied', hint: 'Application sent' },
  { stage: 'interviewing', title: 'Interviewing', hint: 'Talk scheduled or done' },
  { stage: 'offer', title: 'Offer', hint: 'Offer received' },
];

const stageOptions: { value: Stage; label: string }[] = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'interviewing', label: 'Interviewing' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Closed' },
];

export function TrackerPage() {
  const queryClient = useQueryClient();
  const applications = useQuery({ queryKey: ['applications'], queryFn: api.applications });

  const move = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: Stage }) => api.updateApplication(id, { stage }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteApplication(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const items = applications.data?.applications ?? [];
  const closed = items.filter((item) => item.stage === 'rejected');

  function card(application: Application) {
    return (
      <li key={application.id} className="rounded-md border border-line bg-card p-2.5">
        <p className="text-xs font-semibold text-ink">{application.title}</p>
        <p className="mt-0.5 text-2xs text-body">
          {application.company} · {application.location || 'Location not stated'}
        </p>
        <p className="mt-0.5 text-2xs text-faint">Updated {relativeTime(application.updatedAt)}</p>
        {application.notes ? <p className="mt-1 text-2xs text-body">{application.notes}</p> : null}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor={`stage-${application.id}`}>
            Stage for {application.title}
          </label>
          <select
            id={`stage-${application.id}`}
            value={application.stage}
            onChange={(event) => move.mutate({ id: application.id, stage: event.target.value as Stage })}
            className="h-7 rounded-md border border-line bg-card px-1.5 text-2xs text-ink"
          >
            {stageOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <Button asChild variant="ghost" size="icon" aria-label={`Open listing for ${application.title}`}>
            <a href={application.url} target="_blank" rel="noopener noreferrer nofollow">
              <ExternalLink aria-hidden="true" />
            </a>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remove ${application.title} from the tracker`}
            onClick={() => remove.mutate(application.id)}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </li>
    );
  }

  return (
    <>
      <ContextBar chips={['Your applications', `${items.length} tracked`]} />
      <div className="pt-4">
        <PageHeader
          title="Application tracker"
          description="Move a card with the stage menu. Every change is saved to your account immediately."
          actions={
            <Button asChild variant="primary">
              <Link to="/jobs">Find a role</Link>
            </Button>
          }
        />

        {applications.isError ? (
          <Card>
            <ErrorState
              message={applications.error instanceof Error ? applications.error.message : 'Could not load applications.'}
              onRetry={() => void applications.refetch()}
            />
          </Card>
        ) : applications.isLoading ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {columns.map((column) => (
              <Card key={column.stage}>
                <CardHeader>
                  <Skeleton className="h-4 w-24" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card>
            <EmptyState
              title="Your tracker is empty"
              description="Save or apply to a role and it lands here. Saved roles stay on the board until you move them."
              action={
                <Button asChild variant="primary" size="sm">
                  <Link to="/jobs">Browse the job board</Link>
                </Button>
              }
            />
          </Card>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {columns.map((column) => {
                const columnItems = items.filter((item) => item.stage === column.stage);
                return (
                  <Card key={column.stage}>
                    <CardHeader>
                      <div>
                        <CardTitle>
                          {column.title}{' '}
                          <span className="text-2xs font-normal text-body">{columnItems.length}</span>
                        </CardTitle>
                        <p className="mt-0.5 text-2xs text-body">{column.hint}</p>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {columnItems.length > 0 ? (
                        <ul className="space-y-2">{columnItems.map(card)}</ul>
                      ) : (
                        <p className="py-4 text-center text-2xs text-body">Nothing here.</p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {closed.length > 0 ? (
              <Card className="mt-3">
                <CardHeader>
                  <CardTitle>Closed ({closed.length})</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">{closed.map(card)}</ul>
                </CardContent>
              </Card>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
