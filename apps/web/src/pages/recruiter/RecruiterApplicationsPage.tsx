import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Inbox } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api, relativeTime, type Application, type Stage } from '@/lib/api';
import { useToast } from '@/components/feedback/ToastProvider';

const STAGE_OPTIONS: { value: Stage; label: string }[] = [
  { value: 'applied', label: 'Applied' },
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'interview', label: 'Interview' },
  { value: 'offered', label: 'Offered' },
  { value: 'hired', label: 'Hired' },
  { value: 'rejected', label: 'Rejected' },
];

function ApplicantCard({ application }: { application: Application }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [notes, setNotes] = useState(application.internalNotes ?? '');

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['recruiter-applications'] });
    await queryClient.invalidateQueries({ queryKey: ['applications'] });
  };

  const update = useMutation({
    mutationFn: (body: { stage?: Stage; internalNotes?: string }) => api.updateApplication(application.id, body),
    onSuccess: async () => { toast({ title: 'Application updated', tone: 'success' }); await invalidate(); },
    onError: (cause) => toast({ title: cause instanceof Error ? cause.message : 'Update failed', tone: 'error' }),
  });

  async function downloadResume() {
    if (!application.resumeId) return;
    try {
      const url = await api.resumeDownloadUrl(application.resumeId);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (cause) {
      toast({ title: cause instanceof Error ? cause.message : 'Download failed', tone: 'error' });
    }
  }

  return (
    <li className="rounded-md border border-line p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-ink">
            {application.candidateName ? (
              <Link className="hover:underline" to={`/candidates/${application.candidateUserId}`}>
                {application.candidateName}
              </Link>
            ) : (
              'Candidate'
            )}
          </p>
          <p className="text-2xs text-body">
            {application.title} · {application.company} · Applied {relativeTime(application.createdAt)}
          </p>
          {application.candidateEmail ? <p className="text-2xs text-body">{application.candidateEmail}</p> : null}
          {application.coverNote ? <p className="mt-1 text-2xs text-body">“{application.coverNote}”</p> : null}
        </div>
        <span className="rounded-full border border-line px-2 py-0.5 text-2xs capitalize text-body">
          {application.stage.replace(/_/g, ' ')}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label>
          <span className="sr-only">Stage for {application.candidateName ?? 'applicant'}</span>
          <select
            aria-label="Pipeline stage"
            className="h-8 rounded-md border border-line bg-card px-2 text-xs text-ink"
            value={application.stage}
            disabled={update.isPending || application.stage === 'withdrawn'}
            onChange={(e) => update.mutate({ stage: e.target.value as Stage })}
          >
            {STAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
            {application.stage === 'withdrawn' ? <option value="withdrawn">Withdrawn</option> : null}
          </select>
        </label>
        {application.resumeId ? (
          <Button variant="secondary" size="sm" onClick={() => void downloadResume()}>
            <Download aria-hidden="true" className="size-3.5" />
            Resume
          </Button>
        ) : null}
        {application.candidateUserId ? (
          <Button asChild variant="ghost" size="sm">
            <Link to={`/candidates/${application.candidateUserId}`}>View profile</Link>
          </Button>
        ) : null}
      </div>

      <label className="mt-2 block">
        <span className="text-2xs font-medium text-body">Internal notes (never shown to the candidate)</span>
        <textarea
          className="mt-1 min-h-14 w-full rounded-md border border-line bg-card px-2.5 py-2 text-xs text-ink"
          maxLength={4000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Private team notes…"
        />
      </label>
      <div className="mt-1.5 flex justify-end">
        <Button
          variant="secondary"
          size="sm"
          disabled={update.isPending || notes === (application.internalNotes ?? '')}
          onClick={() => update.mutate({ internalNotes: notes })}
        >
          Save notes
        </Button>
      </div>
    </li>
  );
}

export function RecruiterApplicationsPage() {
  const [stage, setStage] = useState<string>('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');

  const applications = useQuery({
    queryKey: ['recruiter-applications', stage, query],
    queryFn: () =>
      api.recruiterApplications({
        stage: stage ? (stage as Stage) : undefined,
        q: query || undefined,
        sort: 'newest',
      }),
  });

  const items = applications.data?.applications ?? [];

  return (
    <div className="pt-4">
      <PageHeader
        title="Applicants"
        description="Everyone who applied to jobs at your companies, with pipeline controls and private notes."
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 sm:max-w-xs">
          <span className="sr-only">Search applicants</span>
          <Input placeholder="Search by candidate name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <Button variant="secondary" size="sm" onClick={() => setQuery(search.trim())}>
          Search
        </Button>
        <label>
          <span className="sr-only">Stage filter</span>
          <select
            aria-label="Stage filter"
            className="h-9 rounded-md border border-line bg-card px-2 text-xs text-ink"
            value={stage}
            onChange={(e) => setStage(e.target.value)}
          >
            <option value="">All stages</option>
            {STAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
            <option value="withdrawn">Withdrawn</option>
          </select>
        </label>
        <span className="text-2xs text-body">{items.length} applicants</span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pipeline</CardTitle>
        </CardHeader>
        <CardContent>
          {applications.isLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-32 w-full" />
              ))}
            </div>
          ) : applications.isError ? (
            <ErrorState
              message={applications.error instanceof Error ? applications.error.message : 'Could not load applicants.'}
              onRetry={() => void applications.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="No applicants match"
              description="Publish a job and applications will land here automatically."
            />
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <ApplicantCard key={item.id} application={item} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
