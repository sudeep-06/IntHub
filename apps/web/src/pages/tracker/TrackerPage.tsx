import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, History, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, relativeTime, safeExternalUrl, type Application, type Stage } from '@/lib/api';

const columns: { stage: Stage; title: string; hint: string }[] = [
  { stage: 'applied', title: 'Applied', hint: 'Application sent' },
  { stage: 'under_review', title: 'Under review', hint: 'Recruiter is evaluating' },
  { stage: 'shortlisted', title: 'Shortlisted', hint: 'On the shortlist' },
  { stage: 'interview', title: 'Interview', hint: 'Interview stage' },
  { stage: 'offered', title: 'Offered', hint: 'Offer stage' },
  { stage: 'hired', title: 'Hired', hint: 'Offer accepted' },
];

const WITHDRAWABLE: Stage[] = ['applied', 'under_review', 'shortlisted', 'interview'];

function ApplicationCard({ application }: { application: Application }) {
  const queryClient = useQueryClient();
  const [showHistory, setShowHistory] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const timeline = useQuery({
    queryKey: ['timeline', application.id],
    queryFn: () => api.applicationTimeline(application.id),
    enabled: showHistory,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['applications'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    await queryClient.invalidateQueries({ queryKey: ['analytics'] });
    await queryClient.invalidateQueries({ queryKey: ['timeline', application.id] });
  };

  const withdraw = useMutation({ mutationFn: () => api.withdrawApplication(application.id), onSuccess: invalidate });
  const remove = useMutation({ mutationFn: () => api.deleteApplication(application.id), onSuccess: invalidate });

  return (
    <li className="rounded-md border border-line bg-card p-2.5">
      <p className="text-xs font-semibold text-ink">{application.title}</p>
      <p className="mt-0.5 text-2xs text-body">
        {application.company} · {application.location || 'Location not stated'}
      </p>
      <p className="mt-0.5 text-2xs text-faint">Updated {relativeTime(application.updatedAt)}</p>
      {application.coverNote ? <p className="mt-1 text-2xs text-body">“{application.coverNote}”</p> : null}
      {application.notes ? <p className="mt-1 text-2xs text-body">{application.notes}</p> : null}

      {showHistory ? (
        <div className="mt-2 border-t border-line pt-2">
          {timeline.isLoading ? (
            <Skeleton className="h-12 w-full" />
          ) : timeline.data ? (
            <ol className="space-y-1">
              {timeline.data.timeline.map((entry) => (
                <li key={entry.id} className="text-2xs text-body">
                  <span className="font-medium text-ink">{entry.toStage.replace(/_/g, ' ')}</span>
                  {' · '}
                  {relativeTime(entry.createdAt)}
                  {entry.note ? ` — ${entry.note}` : ''}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-2xs text-danger">Could not load history.</p>
          )}
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Button variant="secondary" size="sm" onClick={() => setShowHistory((v) => !v)}>
          <History aria-hidden="true" className="size-3.5" />
          History
        </Button>
        {WITHDRAWABLE.includes(application.stage) ? (
          <Button variant="ghost" size="sm" onClick={() => setConfirmWithdraw(true)} disabled={withdraw.isPending}>
            Withdraw
          </Button>
        ) : null}
        <Button asChild variant="ghost" size="icon" aria-label={`Open listing for ${application.title}`}>
          <a href={safeExternalUrl(application.url)} target="_blank" rel="noopener noreferrer nofollow">
            <ExternalLink aria-hidden="true" />
          </a>
        </Button>
        <Button variant="ghost" size="icon" aria-label={`Remove ${application.title} from the tracker`} onClick={() => setConfirmDelete(true)}>
          <Trash2 aria-hidden="true" />
        </Button>
      </div>

      <ConfirmDialog
        open={confirmWithdraw}
        onOpenChange={setConfirmWithdraw}
        title="Withdraw application?"
        description="The employer will be notified and this moves to Withdrawn. Withdrawn applications are terminal."
        confirmLabel="Withdraw"
        tone="danger"
        onConfirm={() => withdraw.mutate()}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Remove from tracker?"
        description="This hides the application from your tracker. The employer record is unaffected."
        confirmLabel="Remove"
        tone="danger"
        onConfirm={() => remove.mutate()}
      />
    </li>
  );
}

export function TrackerPage() {
  const applications = useQuery({ queryKey: ['applications'], queryFn: api.applications });
  const items = applications.data?.applications ?? [];
  const closed = items.filter((item) => item.stage === 'rejected' || item.stage === 'withdrawn');

  return (
    <>
      <ContextBar chips={['Your applications', `${items.length} tracked`]} />
      <div className="pt-4">
        <PageHeader
          title="Application tracker"
          description="Employers move your application through the pipeline; every change is recorded in its history."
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
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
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
              description="Apply to a role and it lands here with a full status history."
              action={
                <Button asChild variant="primary" size="sm">
                  <Link to="/jobs">Browse the job board</Link>
                </Button>
              }
            />
          </Card>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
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
                        <ul className="space-y-2">
                          {columnItems.map((item) => (
                            <ApplicationCard key={item.id} application={item} />
                          ))}
                        </ul>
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
                  <ul className="space-y-2">
                    {closed.map((item) => (
                      <ApplicationCard key={item.id} application={item} />
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
