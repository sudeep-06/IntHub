import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { BookmarkIcon, BriefcaseBusiness, CalendarCheck, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { KPICard } from '@/components/product/KPICard';
import { MatchBadge } from '@/components/product/MatchBadge';
import { SkillChip } from '@/components/product/SkillChip';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, relativeTime, type Application } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const stageLabel: Record<Application['stage'], string> = {
  applied: 'Applied',
  under_review: 'Under review',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  offered: 'Offered',
  hired: 'Hired',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export function DashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [resent, setResent] = useState(false);
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: api.dashboard });
  const firstName = user?.name.split(/\s+/)[0] ?? 'there';

  const resend = useMutation({
    mutationFn: () => api.resendVerification(),
    onSuccess: async () => {
      setResent(true);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  return (
    <>
      <ContextBar chips={['All roles', 'Any location', `Match ≥ ${user?.matchThreshold ?? 60}%`]} />
      <div className="pt-4">
        <PageHeader
          title={`Welcome back, ${firstName}`}
          description="Live listings from Remotive and Arbeitnow, ranked by the skills on your profile."
          actions={
            <Button asChild variant="primary">
              <Link to="/jobs">Browse jobs</Link>
            </Button>
          }
        />

        {user && user.emailVerified === false ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-canvas px-3 py-2.5" role="status">
            <p className="text-xs text-body">
              Verify your email ({user.email}) to finish setting up your account and receive application updates by email.
            </p>
            <Button variant="secondary" size="sm" onClick={() => resend.mutate()} disabled={resend.isPending || resent}>
              {resent ? 'Verification email sent' : resend.isPending ? 'Sending…' : 'Resend verification'}
            </Button>
          </div>
        ) : null}

        {dashboard.isError ? (
          <Card>
            <ErrorState
              message={dashboard.error instanceof Error ? dashboard.error.message : 'Could not load your dashboard.'}
              onRetry={() => void dashboard.refetch()}
            />
          </Card>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <KPICard
                label="Roles at your threshold"
                icon={BriefcaseBusiness}
                loading={dashboard.isLoading}
                value={dashboard.data ? String(dashboard.data.kpis.matches) : undefined}
                note={dashboard.data && dashboard.data.skillsUsed === 0 ? 'Add skills to rank the feed' : 'Above your match threshold'}
              />
              <KPICard
                label="Saved jobs"
                icon={BookmarkIcon}
                loading={dashboard.isLoading}
                value={dashboard.data ? String(dashboard.data.kpis.saved) : undefined}
                note="On your shortlist"
              />
              <KPICard
                label="Applications"
                icon={Send}
                loading={dashboard.isLoading}
                value={dashboard.data ? String(dashboard.data.kpis.applied) : undefined}
                note="Moved past Saved"
              />
              <KPICard
                label="Interview rate"
                icon={CalendarCheck}
                loading={dashboard.isLoading}
                value={
                  dashboard.data
                    ? dashboard.data.kpis.interviewRate === null
                      ? '—'
                      : `${dashboard.data.kpis.interviewRate}%`
                    : undefined
                }
                note={dashboard.data?.kpis.interviewRate === null ? 'No applications yet' : 'Interviewing or offer'}
              />
            </div>

            <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,68fr)_minmax(0,32fr)]">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Top skill-matched listings</CardTitle>
                    <p className="mt-0.5 text-2xs text-body">Ranked by your skills</p>
                  </div>
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/jobs">See all</Link>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {dashboard.isLoading ? (
                    [0, 1, 2, 3].map((row) => (
                      <div key={row} className="flex items-center gap-3 border-b border-line pb-3 last:border-0 last:pb-0">
                        <Skeleton className="size-9 shrink-0 rounded-md" />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <Skeleton className="h-3 w-2/5" />
                          <Skeleton className="h-3 w-3/5" />
                        </div>
                      </div>
                    ))
                  ) : dashboard.data && dashboard.data.topJobs.length > 0 ? (
                    dashboard.data.topJobs.map((job) => (
                      <Link
                        key={job.id}
                        to={`/jobs/${encodeURIComponent(job.id)}`}
                        className="flex items-start gap-3 border-b border-line pb-3 last:border-0 last:pb-0 hover:bg-canvas"
                      >
                        <span
                          aria-hidden="true"
                          className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-subtle text-2xs font-semibold text-primary-strong"
                        >
                          {job.company.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-ink">{job.title}</p>
                          <p className="truncate text-2xs text-body">
                            {job.company} · {job.location}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {job.tags.slice(0, 3).map((tag) => (
                              <SkillChip key={tag} name={tag} />
                            ))}
                          </div>
                        </div>
                        {job.score !== null ? <MatchBadge score={job.score} /> : null}
                      </Link>
                    ))
                  ) : (
                    <EmptyState
                      title="No matches yet"
                      description="Add a few skills and the feed will rank the live listings against them."
                      action={
                        <Button asChild variant="primary" size="sm">
                          <Link to="/skills">Add skills</Link>
                        </Button>
                      }
                    />
                  )}
                </CardContent>
                {dashboard.data ? (
                  <CardFooter className="text-2xs text-body">
                    {dashboard.data.kpis.matches} roles above {dashboard.data.threshold}% · {dashboard.data.skillsUsed} skills on
                    your profile
                  </CardFooter>
                ) : null}
              </Card>

              <div className="min-w-0 space-y-3">
                <Card>
                  <CardHeader>
                    <CardTitle>Recent applications</CardTitle>
                    <Button asChild variant="ghost" size="sm">
                      <Link to="/tracker">Tracker</Link>
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {dashboard.isLoading ? (
                      [0, 1, 2].map((row) => <Skeleton key={row} className="h-8 w-full" />)
                    ) : dashboard.data && dashboard.data.applications.length > 0 ? (
                      dashboard.data.applications.map((application) => (
                        <div key={application.id} className="flex min-w-0 items-center gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs text-ink">{application.title}</p>
                            <p className="truncate text-2xs text-body">
                              {application.company} · {relativeTime(application.updatedAt)}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md bg-canvas px-1.5 py-0.5 text-2xs text-body">
                            {stageLabel[application.stage]}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-2xs text-body">Nothing yet. Apply to a role and it will appear here.</p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Your profile</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <p className="text-xs text-ink">
                      {dashboard.data?.skillsUsed ?? 0} skills · threshold {dashboard.data?.threshold ?? 60}%
                    </p>
                    <p className="text-2xs text-body">
                      The score uses 60% job-tag coverage and 40% of your skills that the role uses.
                    </p>
                    <Button asChild variant="secondary" size="sm">
                      <Link to="/skills">Manage skills</Link>
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
