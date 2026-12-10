import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, BookmarkCheck, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { MatchBadge } from '@/components/product/MatchBadge';
import { SkillChip } from '@/components/product/SkillChip';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api, relativeTime, type Job } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

function CompanyMark({ job }: { job: Job }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-subtle text-2xs font-semibold text-primary-strong"
    >
      {job.company.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function JobBoardPage() {
  const { user } = useAuth();
  const { jobId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const jobs = useQuery({
    queryKey: ['jobs', query, remoteOnly],
    queryFn: () => api.jobs({ q: query, remote: remoteOnly, limit: 60 }),
  });

  const selectedId = jobId ?? jobs.data?.jobs[0]?.id;
  const detail = useQuery({
    queryKey: ['job', selectedId],
    queryFn: () => api.job(selectedId!),
    enabled: Boolean(selectedId),
  });

  const toggleSave = useMutation({
    mutationFn: async (job: Job) => (detail.data?.saved ? api.unsaveJob(job.id) : api.saveJob(job.id)),
    onSuccess: async () => {
      setNotice(detail.data?.saved ? 'Removed from saved jobs.' : 'Saved to your shortlist.');
      await queryClient.invalidateQueries({ queryKey: ['job', selectedId] });
      await queryClient.invalidateQueries({ queryKey: ['saved'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const apply = useMutation({
    mutationFn: (job: Job) => api.createApplication(job.id, 'applied'),
    onSuccess: async (result) => {
      setNotice(result.created ? 'Added to your tracker as Applied.' : 'This role is already in your tracker.');
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  async function refresh() {
    setNotice('Refreshing listings…');
    try {
      const result = await api.jobs({ limit: 1 });
      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setNotice(`${result.total} listings available.`);
    } catch {
      setNotice('The provider did not answer. Cached listings are shown.');
    }
  }

  const job = detail.data?.job;

  return (
    <>
      <ContextBar chips={['All roles', remoteOnly ? 'Remote only' : 'Any location', `Match ≥ ${user?.matchThreshold ?? 60}%`]}>
        <Button variant="secondary" size="sm" onClick={refresh}>
          <RefreshCw aria-hidden="true" />
          Refresh
        </Button>
      </ContextBar>

      <div className="pt-4">
        <PageHeader
          title="Job board"
          description="Search the live feed, read the role, and see why the score is what it is."
        />

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 sm:max-w-sm">
            <span className="sr-only">Search jobs</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-faint" />
            <Input
              className="pl-8"
              placeholder="Title, company or skill"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-body">
            <input
              type="checkbox"
              checked={remoteOnly}
              onChange={(event) => setRemoteOnly(event.target.checked)}
              className="size-3.5 rounded border-line"
            />
            Remote only
          </label>
          {jobs.data ? <span className="text-2xs text-body">{jobs.data.total} listings cached</span> : null}
        </div>

        {notice ? <p className="mb-2 text-2xs text-body">{notice}</p> : null}

        {jobs.data && jobs.data.skillsUsed === 0 ? (
          <p className="mb-3 rounded-md border border-line bg-canvas px-2.5 py-2 text-2xs text-body">
            Scores are hidden until you add skills.{' '}
            <Link className="font-semibold text-primary-strong underline" to="/skills">
              Add skills
            </Link>
          </p>
        ) : null}

        <div className="grid gap-3 lg:grid-cols-2">
          <Card className="min-h-[520px]">
            <CardHeader>
              <div>
                <CardTitle>Live job feed</CardTitle>
                <p className="mt-0.5 text-2xs text-body">Ranked by your skill match</p>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-line">
              {jobs.isLoading ? (
                [0, 1, 2, 3, 4].map((row) => <Skeleton key={row} className="my-3 h-16 w-full" />)
              ) : jobs.isError ? (
                <ErrorState
                  message={jobs.error instanceof Error ? jobs.error.message : 'Could not load listings.'}
                  onRetry={() => void jobs.refetch()}
                />
              ) : jobs.data && jobs.data.jobs.length > 0 ? (
                jobs.data.jobs.map((item) => (
                  <Link
                    key={item.id}
                    to={`/jobs/${encodeURIComponent(item.id)}`}
                    className={cn(
                      'flex items-start gap-3 py-3 first:pt-0 last:pb-0',
                      item.id === selectedId ? 'bg-primary-subtle/40' : 'hover:bg-canvas',
                    )}
                  >
                    <CompanyMark job={item} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink">{item.title}</p>
                      <p className="truncate text-2xs text-body">
                        {item.company} · {item.location} · {relativeTime(item.postedAt) || 'date not stated'}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.tags.slice(0, 3).map((tag) => (
                          <SkillChip key={tag} name={tag} />
                        ))}
                      </div>
                    </div>
                    {item.score !== null ? <MatchBadge score={item.score} className="shrink-0" /> : null}
                  </Link>
                ))
              ) : (
                <EmptyState
                  title="No listing matches that search"
                  description="Try a shorter word, clear the remote filter, or refresh the feed."
                />
              )}
            </CardContent>
          </Card>

          <Card className="min-h-[520px]">
            {detail.isLoading ? (
              <CardContent className="space-y-3">
                <Skeleton className="h-8 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-24 w-full" />
              </CardContent>
            ) : detail.isError || !job ? (
              <ErrorState
                message="This listing is not in the feed any more. Pick another one."
                onRetry={() => void detail.refetch()}
              />
            ) : (
              <>
                <CardHeader>
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="grid size-10 shrink-0 place-items-center rounded-md bg-primary-subtle text-xs font-semibold text-primary-strong"
                    >
                      {job.company.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="text-base">{job.title}</CardTitle>
                      <p className="mt-0.5 text-2xs text-body">
                        {job.company} · {job.location}
                        {job.employmentType ? ` · ${job.employmentType}` : ''}
                      </p>
                      <p className="mt-0.5 text-2xs text-body">
                        {job.salary || 'Pay not stated'} · {relativeTime(job.postedAt) || 'date not stated'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label={detail.data?.saved ? 'Remove from saved jobs' : 'Save this job'}
                      onClick={() => toggleSave.mutate(job)}
                      disabled={toggleSave.isPending}
                    >
                      {detail.data?.saved ? (
                        <BookmarkCheck aria-hidden="true" className="text-primary-strong" />
                      ) : (
                        <Bookmark aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={() => apply.mutate(job)}
                      disabled={apply.isPending}
                    >
                      {apply.isPending ? 'Adding…' : 'Save & apply'}
                    </Button>
                    <Button asChild variant="secondary" size="lg">
                      <a href={job.url} target="_blank" rel="noopener noreferrer nofollow">
                        Open listing
                        <ExternalLink aria-hidden="true" />
                      </a>
                    </Button>
                    {job.score !== null ? <MatchBadge score={job.score} /> : null}
                  </div>

                  <div className="rounded-md border border-line p-3">
                    <p className="text-xs font-semibold text-ink">Skills match</p>
                    <p className="mt-0.5 text-2xs text-body">
                      60% is tag coverage, 40% is the share of your skills this role uses.
                    </p>
                    <div className="mt-2">
                      <p className="text-2xs font-medium text-body">Matched</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {job.matchedSkills.length > 0 ? (
                          job.matchedSkills.map((skill) => <SkillChip key={skill} name={skill} evidence="user" />)
                        ) : (
                          <span className="text-2xs text-body">No skill on your profile matches this listing.</span>
                        )}
                      </div>
                    </div>
                    <div className="mt-2">
                      <p className="text-2xs font-medium text-body">Not in your profile</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {job.missingSkills.length > 0 ? (
                          job.missingSkills.map((skill) => <SkillChip key={skill} name={skill} evidence="stated" />)
                        ) : (
                          <span className="text-2xs text-body">You cover every tag on this listing.</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-ink">Role description</p>
                    <p className="mt-1 text-2xs leading-relaxed text-body">{job.description || 'The source has no description.'}</p>
                  </div>

                  <p className="border-t border-line pt-2 text-2xs text-body">
                    Source: {job.source}.{' '}
                    <a className="underline" href={job.url} target="_blank" rel="noopener noreferrer nofollow">
                      View the original listing
                    </a>
                    .
                  </p>
                </CardContent>
              </>
            )}
          </Card>
        </div>

        <Button variant="ghost" size="sm" className="mt-3" onClick={() => navigate('/tracker')}>
          Go to tracker
        </Button>
      </div>
    </>
  );
}
