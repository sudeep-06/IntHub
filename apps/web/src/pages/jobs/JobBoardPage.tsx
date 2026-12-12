import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, BookmarkCheck, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
import { api, relativeTime, safeExternalUrl, type Job } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

const PAGE_SIZE = 10;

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
  const [searchParams, setSearchParams] = useSearchParams();

  const urlQ = searchParams.get('q') ?? '';
  const workplace = searchParams.get('workplace') ?? '';
  const employmentType = searchParams.get('type') ?? '';
  const sort = searchParams.get('sort') ?? 'relevant';
  const postedDays = searchParams.get('posted') ?? '';
  const salaryMin = searchParams.get('salaryMin') ?? '';
  const salaryMax = searchParams.get('salaryMax') ?? '';
  const experienceMin = searchParams.get('experienceMin') ?? '';
  const skillsFilter = searchParams.get('skills') ?? '';
  const locationFilter = searchParams.get('location') ?? '';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const [search, setSearch] = useState(urlQ);
  const [query, setQuery] = useState(urlQ);
  const [notice, setNotice] = useState('');
  const [salaryMinDraft, setSalaryMinDraft] = useState(salaryMin);
  const [salaryMaxDraft, setSalaryMaxDraft] = useState(salaryMax);
  const [experienceDraft, setExperienceDraft] = useState(experienceMin);
  const [skillsDraft, setSkillsDraft] = useState(skillsFilter);
  const [locationDraft, setLocationDraft] = useState(locationFilter);
  const [showSaveSearch, setShowSaveSearch] = useState(false);
  const [searchName, setSearchName] = useState('');

  const suggestions = useQuery({
    queryKey: ['suggestions', query],
    queryFn: () => api.suggestions(query),
    enabled: query.length >= 2,
  });
  const savedSearches = useQuery({
    queryKey: ['searches'],
    queryFn: api.savedSearches,
    enabled: Boolean(user),
  });
  const saveSearch = useMutation({
    mutationFn: () => {
      const params: Record<string, unknown> = {};
      for (const [k, v] of searchParams.entries()) if (k !== 'page') params[k] = v;
      if (query) params.q = query;
      return api.saveSearch(searchName.trim(), params);
    },
    onSuccess: async () => {
      setShowSaveSearch(false);
      setSearchName('');
      setNotice('Search saved.');
      await queryClient.invalidateQueries({ queryKey: ['searches'] });
    },
    onError: (cause) => setNotice(cause instanceof Error ? cause.message : 'Could not save the search.'),
  });
  const deleteSearch = useMutation({
    mutationFn: (id: string) => api.deleteSearch(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['searches'] });
    },
    onError: (cause) => setNotice(cause instanceof Error ? cause.message : 'Could not delete the saved search.'),
  });

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  function updateParams(patch: Record<string, string>) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in patch)) next.delete('page');
    setSearchParams(next, { replace: true });
  }

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (query) next.set('q', query);
    else next.delete('q');
    next.delete('page');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const jobs = useQuery({
    queryKey: ['jobs', query, workplace, employmentType, sort, postedDays, salaryMin, salaryMax, experienceMin, skillsFilter, locationFilter, page, user?.id ?? 'anon'],
    queryFn: () =>
      api.jobs({
        q: query || undefined,
        workplace: workplace || undefined,
        employmentType: employmentType || undefined,
        salaryMin: salaryMin ? Number(salaryMin) : undefined,
        salaryMax: salaryMax ? Number(salaryMax) : undefined,
        experienceMin: experienceMin ? Number(experienceMin) : undefined,
        skills: skillsFilter || undefined,
        location: locationFilter || undefined,
        postedDays: postedDays ? Number(postedDays) : undefined,
        sort: sort as 'relevant' | 'newest' | 'salary_asc' | 'salary_desc',
        page,
        limit: PAGE_SIZE,
      }),
  });

  const selectedId = jobId ?? jobs.data?.jobs[0]?.id;
  const detail = useQuery({
    queryKey: ['job', selectedId],
    queryFn: () => api.job(selectedId!),
    enabled: Boolean(selectedId),
    retry: false,
  });

  const requireSignIn = () => {
    setNotice('Sign in to save or apply — it takes a minute.');
    navigate('/', { replace: false });
  };

  const toggleSave = useMutation({
    mutationFn: async (job: Job) => {
      if (!user) throw new Error('sign-in-required');
      return detail.data?.saved ? api.unsaveJob(job.id) : api.saveJob(job.id);
    },
    onSuccess: async () => {
      setNotice(detail.data?.saved ? 'Removed from saved jobs.' : 'Saved to your shortlist.');
      await queryClient.invalidateQueries({ queryKey: ['job', selectedId] });
      await queryClient.invalidateQueries({ queryKey: ['saved'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (cause) => {
      if (cause instanceof Error && cause.message === 'sign-in-required') requireSignIn();
    },
  });

  const apply = useMutation({
    mutationFn: (job: Job) => api.createApplication(job.id),
    onSuccess: async (result) => {
      setNotice(result.created ? 'Application submitted. Track it in your tracker.' : 'This role is already in your tracker.');
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
    onError: (cause) => {
      setNotice(cause instanceof Error ? cause.message : 'Could not submit the application.');
    },
  });

  const job = detail.data?.job;
  const totalPages = jobs.data?.meta?.totalPages ?? 1;
  const selectClass = 'h-9 rounded-md border border-line bg-card px-2 text-xs text-ink';

  return (
    <>
      <ContextBar
        chips={[
          'All roles',
          workplace ? workplace : 'Any workplace',
          user ? `Match ≥ ${user.matchThreshold ?? 60}%` : 'Sign in for match scores',
        ]}
      >
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            setNotice('Refreshing listings…');
            await queryClient.invalidateQueries({ queryKey: ['jobs'] });
            await jobs.refetch();
            setNotice('Listings refreshed.');
          }}
        >
          <RefreshCw aria-hidden="true" />
          Refresh
        </Button>
      </ContextBar>

      <div className="pt-4">
        <PageHeader
          title="Job board"
          description="Search published roles, filter server-side, and see why the score is what it is."
        />

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 sm:max-w-sm">
            <span className="sr-only">Search jobs</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-faint" />
            <Input
              className="pl-8"
              placeholder="Title, company, skill or keyword"
              value={search}
              list="job-suggestions"
              onChange={(event) => setSearch(event.target.value)}
            />
            <datalist id="job-suggestions">
              {(suggestions.data?.companies ?? []).map((c) => (
                <option key={`co-${c}`} value={c} />
              ))}
              {(suggestions.data?.skills ?? []).map((s) => (
                <option key={`sk-${s}`} value={s} />
              ))}
            </datalist>
          </label>
          <label>
            <span className="sr-only">Workplace</span>
            <select
              aria-label="Workplace type"
              className={selectClass}
              value={workplace}
              onChange={(e) => updateParams({ workplace: e.target.value })}
            >
              <option value="">Any workplace</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Employment type</span>
            <select
              aria-label="Employment type"
              className={selectClass}
              value={employmentType}
              onChange={(e) => updateParams({ type: e.target.value })}
            >
              <option value="">Any type</option>
              <option>Full-time</option>
              <option>Part-time</option>
              <option>Internship</option>
              <option>Contract</option>
              <option>Freelance</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Posted within</span>
            <select
              aria-label="Posted within"
              className={selectClass}
              value={postedDays}
              onChange={(e) => updateParams({ posted: e.target.value })}
            >
              <option value="">Any date</option>
              <option value="1">Last 24 hours</option>
              <option value="7">Last week</option>
              <option value="30">Last 30 days</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Sort</span>
            <select
              aria-label="Sort jobs"
              className={selectClass}
              value={sort}
              onChange={(e) => updateParams({ sort: e.target.value === 'relevant' ? '' : e.target.value })}
            >
              <option value="relevant">Most relevant</option>
              <option value="newest">Most recent</option>
              <option value="salary_desc">Salary high to low</option>
              <option value="salary_asc">Salary low to high</option>
            </select>
          </label>
          {jobs.data ? <span className="text-2xs text-body">{jobs.data.total} published roles</span> : null}
          {jobs.data?.fromCache ? <span className="text-2xs text-body">(showing cached results offline)</span> : null}
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="text-2xs text-body">
            Min salary
            <Input
              type="number"
              min="0"
              className="ml-1 h-8 w-24"
              value={salaryMinDraft}
              placeholder="Any"
              aria-label="Minimum salary"
              onChange={(e) => setSalaryMinDraft(e.target.value)}
              onBlur={() => updateParams({ salaryMin: salaryMinDraft })}
              onKeyDown={(e) => { if (e.key === 'Enter') updateParams({ salaryMin: salaryMinDraft }); }}
            />
          </label>
          <label className="text-2xs text-body">
            Max salary
            <Input
              type="number"
              min="0"
              className="ml-1 h-8 w-24"
              value={salaryMaxDraft}
              placeholder="Any"
              aria-label="Maximum salary"
              onChange={(e) => setSalaryMaxDraft(e.target.value)}
              onBlur={() => updateParams({ salaryMax: salaryMaxDraft })}
              onKeyDown={(e) => { if (e.key === 'Enter') updateParams({ salaryMax: salaryMaxDraft }); }}
            />
          </label>
          <label className="text-2xs text-body">
            Min experience (yrs)
            <Input
              type="number"
              min="0"
              max="60"
              className="ml-1 h-8 w-20"
              value={experienceDraft}
              placeholder="Any"
              aria-label="Minimum experience years"
              onChange={(e) => setExperienceDraft(e.target.value)}
              onBlur={() => updateParams({ experienceMin: experienceDraft })}
              onKeyDown={(e) => { if (e.key === 'Enter') updateParams({ experienceMin: experienceDraft }); }}
            />
          </label>
          <label className="text-2xs text-body">
            Skills
            <Input
              className="ml-1 h-8 w-36"
              value={skillsDraft}
              placeholder="React, Go"
              aria-label="Required skills"
              onChange={(e) => setSkillsDraft(e.target.value)}
              onBlur={() => updateParams({ skills: skillsDraft })}
              onKeyDown={(e) => { if (e.key === 'Enter') updateParams({ skills: skillsDraft }); }}
            />
          </label>
          <label className="text-2xs text-body">
            Location
            <Input
              className="ml-1 h-8 w-32"
              value={locationDraft}
              placeholder="Berlin"
              aria-label="Location"
              onChange={(e) => setLocationDraft(e.target.value)}
              onBlur={() => updateParams({ location: locationDraft })}
              onKeyDown={(e) => { if (e.key === 'Enter') updateParams({ location: locationDraft }); }}
            />
          </label>
          {user ? (
            <Button variant="secondary" size="sm" onClick={() => setShowSaveSearch((v) => !v)}>
              Save search
            </Button>
          ) : null}
        </div>

        {user && showSaveSearch ? (
          <form
            className="mb-3 flex flex-wrap items-center gap-2"
            onSubmit={(e) => { e.preventDefault(); if (searchName.trim()) saveSearch.mutate(); }}
          >
            <label className="text-2xs text-body">
              Name
              <Input aria-label="Saved search name" className="ml-1 h-8 w-48" value={searchName} maxLength={80} onChange={(e) => setSearchName(e.target.value)} />
            </label>
            <Button type="submit" variant="primary" size="sm" disabled={saveSearch.isPending || !searchName.trim()}>
              Save current filters
            </Button>
          </form>
        ) : null}

        {user && (savedSearches.data?.searches.length ?? 0) > 0 ? (
          <div className="mb-3 flex flex-wrap items-center gap-1.5" aria-label="Saved searches">
            <span className="text-2xs text-body">Saved:</span>
            {savedSearches.data!.searches.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-2xs">
                <button
                  type="button"
                  className="font-medium text-ink hover:underline"
                  onClick={() => {
                    const next = new URLSearchParams();
                    for (const [k, v] of Object.entries(s.params)) next.set(k, String(v));
                    setSearchParams(next, { replace: true });
                    setSearch(String(s.params.q ?? ''));
                    setSalaryMinDraft(String(s.params.salaryMin ?? ''));
                    setSalaryMaxDraft(String(s.params.salaryMax ?? ''));
                    setExperienceDraft(String(s.params.experienceMin ?? ''));
                    setSkillsDraft(String(s.params.skills ?? ''));
                    setLocationDraft(String(s.params.location ?? ''));
                  }}
                >
                  {s.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete saved search ${s.name}`}
                  className="text-body hover:text-danger"
                  onClick={() => deleteSearch.mutate(s.id)}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        ) : null}

        {notice ? (
          <p className="mb-2 text-2xs text-body" role="status">
            {notice}
          </p>
        ) : null}

        {user && jobs.data && jobs.data.skillsUsed === 0 ? (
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
                <CardTitle>Published roles</CardTitle>
                <p className="mt-0.5 text-2xs text-body">
                  Page {page} of {totalPages}
                </p>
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
                <>
                  {jobs.data.jobs.map((item) => (
                    <Link
                      key={item.id}
                      to={`/jobs/${encodeURIComponent(item.id)}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`}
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
                  ))}
                  <div className="flex items-center justify-between pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => updateParams({ page: String(page - 1) })}
                    >
                      Previous
                    </Button>
                    <span className="text-2xs text-body">
                      {page} / {totalPages}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={page >= totalPages}
                      onClick={() => updateParams({ page: String(page + 1) })}
                    >
                      Next
                    </Button>
                  </div>
                </>
              ) : (
                <EmptyState
                  title="No listing matches that search"
                  description="Try a shorter word or clear some filters."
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
                message="This listing is not available any more. Pick another one."
                onRetry={() => void detail.refetch()}
              />
            ) : (
              <>
                {jobId ? (
                  <p className="px-4 pt-3 text-2xs">
                    <Link className="font-medium text-primary-strong underline" to={`/jobs${searchParams.toString() ? `?${searchParams.toString()}` : ''}`}>
                      ← Back to results
                    </Link>
                  </p>
                ) : null}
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
                        {job.companyId ? (
                          <Link className="underline" to={`/companies/${job.companyId}`}>
                            {job.company}
                          </Link>
                        ) : (
                          job.company
                        )}{' '}
                        · {job.location}
                        {job.workplaceType ? ` · ${job.workplaceType}` : ''}
                        {job.employmentType ? ` · ${job.employmentType}` : ''}
                      </p>
                      <p className="mt-0.5 text-2xs text-body">
                        {job.salary || 'Pay not stated'} · {relativeTime(job.postedAt) || 'date not stated'}
                        {job.applicationDeadline
                          ? ` · Apply by ${new Date(job.applicationDeadline).toLocaleDateString()}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label={detail.data?.saved ? 'Remove from saved jobs' : 'Save this job'}
                      onClick={() => (user ? toggleSave.mutate(job) : requireSignIn())}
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
                      onClick={() => (user ? apply.mutate(job) : requireSignIn())}
                      disabled={apply.isPending}
                    >
                      {apply.isPending ? 'Submitting…' : 'Apply now'}
                    </Button>
                    <Button asChild variant="secondary" size="lg">
                      <a href={safeExternalUrl(job.url)} target="_blank" rel="noopener noreferrer nofollow">
                        Open listing
                        <ExternalLink aria-hidden="true" />
                      </a>
                    </Button>
                    {job.score !== null ? <MatchBadge score={job.score} /> : null}
                  </div>

                  {user && job.score !== null ? (
                    <div className="rounded-md border border-line p-3">
                      <p className="text-xs font-semibold text-ink">Why this score?</p>
                      <p className="mt-0.5 text-2xs text-body">
                        Skills 60% · Experience 15% · Role 10% · Location 10% · Salary 5% (missing data is excluded and weights renormalize).
                        {job.components.experience != null ? ` Experience ${job.components.experience}%` : ''}
                        {job.components.role != null ? ` · Role ${job.components.role}%` : ''}
                        {job.components.location != null ? ` · Location ${job.components.location}%` : ''}
                        {job.components.salary != null ? ` · Salary ${job.components.salary}%` : ''}
                      </p>
                      {job.requiredSkills.length > 0 ? (
                        <p className="mt-1 text-2xs text-body">
                          Required: {job.requiredSkills.join(', ')}
                          {job.preferredSkills.length > 0 ? ` · Preferred: ${job.preferredSkills.join(', ')}` : ''}
                        </p>
                      ) : null}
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
                  ) : null}

                  {job.responsibilities ? (
                    <div>
                      <p className="text-xs font-semibold text-ink">Responsibilities</p>
                      <p className="mt-1 whitespace-pre-line text-2xs leading-relaxed text-body">{job.responsibilities}</p>
                    </div>
                  ) : null}
                  {job.qualifications ? (
                    <div>
                      <p className="text-xs font-semibold text-ink">Qualifications</p>
                      <p className="mt-1 whitespace-pre-line text-2xs leading-relaxed text-body">{job.qualifications}</p>
                    </div>
                  ) : null}

                  <div>
                    <p className="text-xs font-semibold text-ink">Role description</p>
                    <p className="mt-1 whitespace-pre-line text-2xs leading-relaxed text-body">
                      {job.description || 'The source has no description.'}
                    </p>
                  </div>

                  <p className="border-t border-line pt-2 text-2xs text-body">
                    Source: {job.source}.{' '}
                    <a className="underline" href={safeExternalUrl(job.url)} target="_blank" rel="noopener noreferrer nofollow">
                      View the original listing
                    </a>
                    .
                  </p>
                </CardContent>
              </>
            )}
          </Card>
        </div>

        {user ? (
          <Button variant="ghost" size="sm" className="mt-3" onClick={() => navigate('/tracker')}>
            Go to tracker
          </Button>
        ) : null}
      </div>
    </>
  );
}
