import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';

export function AnalyticsPage() {
  const analytics = useQuery({ queryKey: ['analytics'], queryFn: api.analytics });
  const data = analytics.data;
  const maxWeekly = data ? Math.max(1, ...data.weekly.map((week) => week.applied)) : 1;

  return (
    <>
      <ContextBar chips={['Your activity', 'Last 8 weeks']} />
      <div className="pt-4">
        <PageHeader
          title="Analytics"
          description="Counts come from the applications in your tracker."
          actions={
            <Button asChild variant="secondary">
              <Link to="/tracker">Open tracker</Link>
            </Button>
          }
        />

        {analytics.isError ? (
          <Card>
            <ErrorState
              message={analytics.error instanceof Error ? analytics.error.message : 'Could not load analytics.'}
              onRetry={() => void analytics.refetch()}
            />
          </Card>
        ) : analytics.isLoading || !data ? (
          <div className="grid gap-3 md:grid-cols-2">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : data.total === 0 ? (
          <Card>
            <EmptyState
              title="No activity yet"
              description="Save a role or send an application. The funnel and weekly chart fill in from your tracker."
              action={
                <Button asChild variant="primary" size="sm">
                  <Link to="/jobs">Browse jobs</Link>
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Application funnel</CardTitle>
                  <p className="mt-0.5 text-2xs text-body">Each stage includes the ones after it.</p>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.funnel.map((step) => {
                  const width = data.total === 0 ? 0 : Math.round((step.value / data.total) * 100);
                  return (
                    <div key={step.stage}>
                      <div className="flex items-center justify-between text-2xs">
                        <span className="text-ink">{step.stage}</span>
                        <span className="tabular text-body">{step.value}</span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-canvas">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  );
                })}
                <p className="border-t border-line pt-2 text-2xs text-body">
                  {data.counts.interview + data.counts.offered} reached interview or offer · {data.counts.rejected} rejected · {data.counts.withdrawn} withdrawn
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Applications per week</CardTitle>
                  <p className="mt-0.5 text-2xs text-body">Counted when the record was created.</p>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex h-32 items-end gap-2" role="img" aria-label="Applications per week, last 8 weeks">
                  {data.weekly.map((week) => (
                    <div key={week.week} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                      <div
                        className="w-full rounded-t bg-primary"
                        style={{ height: `${Math.max(3, (week.applied / maxWeekly) * 100)}%` }}
                        title={`${week.applied} applications in the week starting ${week.week}`}
                      />
                      <span className="text-2xs text-faint">{week.week.slice(5)}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 border-t border-line pt-2 text-2xs text-body">
                  {data.skillsUsed} skills on your profile. The feed is ranked with them on every visit.
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
