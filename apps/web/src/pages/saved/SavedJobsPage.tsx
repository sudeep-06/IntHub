import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { MatchBadge } from '@/components/product/MatchBadge';
import { SkillChip } from '@/components/product/SkillChip';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, safeExternalUrl } from '@/lib/api';

export function SavedJobsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const saved = useQuery({
    queryKey: ['saved', page],
    queryFn: () => api.savedJobs({ page, limit: 10 }),
  });

  const unsave = useMutation({
    mutationFn: (id: string) => api.unsaveJob(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['saved'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const items = saved.data?.jobs ?? [];
  const totalPages = saved.data?.meta.totalPages ?? 1;

  return (
    <>
      <ContextBar chips={['Saved jobs', `${saved.data?.meta.total ?? 0} saved`]} />
      <div className="pt-4">
        <PageHeader
          title="Saved jobs"
          description="Your shortlist. Closed roles stay visible here so you know what happened to them."
          actions={
            <Button asChild variant="primary">
              <Link to="/jobs">Browse jobs</Link>
            </Button>
          }
        />

        <Card>
          <CardHeader>
            <CardTitle>Shortlist</CardTitle>
          </CardHeader>
          <CardContent>
            {saved.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : saved.isError ? (
              <ErrorState
                message={saved.error instanceof Error ? saved.error.message : 'Could not load saved jobs.'}
                onRetry={() => void saved.refetch()}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon={Bookmark}
                title="Nothing saved yet"
                description="Tap the bookmark on any listing and it will wait for you here."
                action={
                  <Button asChild variant="primary" size="sm">
                    <Link to="/jobs">Browse the job board</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {items.map((job) => (
                    <li key={job.id} className="flex flex-wrap items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink">
                          <Link className="hover:underline" to={`/jobs/${encodeURIComponent(job.id)}`}>
                            {job.title}
                          </Link>
                          {job.status !== 'published' ? (
                            <span className="ml-2 rounded-full border border-line px-1.5 py-0.5 text-2xs capitalize text-body">
                              {job.status}
                            </span>
                          ) : null}
                        </p>
                        <p className="truncate text-2xs text-body">
                          {job.company} · {job.location} · {job.salary || 'Pay not stated'}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {job.tags.slice(0, 4).map((tag) => (
                            <SkillChip key={tag} name={tag} />
                          ))}
                        </div>
                      </div>
                      {job.score !== null ? <MatchBadge score={job.score} /> : null}
                      <Button asChild variant="secondary" size="sm">
                        <a href={safeExternalUrl(job.url)} target="_blank" rel="noopener noreferrer nofollow">
                          Listing
                          <ExternalLink aria-hidden="true" className="size-3.5" />
                        </a>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => unsave.mutate(job.id)}
                        disabled={unsave.isPending}
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center justify-between pt-3">
                  <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Previous
                  </Button>
                  <span className="text-2xs text-body">
                    Page {page} of {totalPages}
                  </span>
                  <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                    Next
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
