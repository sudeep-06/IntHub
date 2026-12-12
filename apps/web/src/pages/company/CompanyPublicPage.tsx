import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Building2, Globe, MapPin } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { PageHeader } from '@/components/layout/PageHeader';
import { MatchBadge } from '@/components/product/MatchBadge';
import { SkillChip } from '@/components/product/SkillChip';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, relativeTime, safeExternalUrl } from '@/lib/api';

export function CompanyPublicPage() {
  const { companyId } = useParams();
  const id = companyId ?? '';

  const company = useQuery({
    queryKey: ['company', id],
    queryFn: () => api.company(id),
    enabled: Boolean(id),
  });
  const jobs = useQuery({
    queryKey: ['company-jobs', id],
    queryFn: () => api.jobs({ limit: 50 }),
    enabled: Boolean(id),
  });

  const data = company.data?.company;
  const openJobs = (jobs.data?.jobs ?? []).filter((j) => j.companyId === id);

  return (
    <div className="pt-4">
      {company.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : company.isError || !data ? (
        <Card>
          <ErrorState
            message="This company profile is not available."
            onRetry={() => void company.refetch()}
          />
        </Card>
      ) : (
        <>
          <PageHeader
            title={data.name}
            description={
              <span className="inline-flex flex-wrap items-center gap-2">
                {data.verificationStatus === 'verified' ? (
                  <span className="inline-flex items-center gap-1 font-medium text-verified-fg">
                    <BadgeCheck aria-hidden="true" className="size-3.5" /> Verified company
                  </span>
                ) : null}
                {data.industry ? <span>{data.industry}</span> : null}
                {data.size ? <span>· {data.size}</span> : null}
              </span>
            }
          />

          <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  {data.hasLogo ? (
                    <img src={api.companyLogoUrl(data.id)} alt="" className="size-12 rounded-md border border-line object-contain" />
                  ) : (
                    <span aria-hidden="true" className="grid size-12 place-items-center rounded-md bg-primary-subtle text-xs font-semibold text-primary-strong">
                      {data.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <CardTitle>Open roles at {data.name}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                {jobs.isLoading ? (
                  <div className="space-y-2">
                    {[0, 1, 2].map((i) => (
                      <Skeleton key={i} className="h-16 w-full" />
                    ))}
                  </div>
                ) : openJobs.length === 0 ? (
                  <EmptyState
                    icon={Building2}
                    title="No open roles right now"
                    description="This company has no published listings at the moment."
                  />
                ) : (
                  <ul className="divide-y divide-line">
                    {openJobs.map((job) => (
                      <li key={job.id} className="py-3 first:pt-0 last:pb-0">
                        <p className="text-sm font-semibold text-ink">
                          <Link className="hover:underline" to={`/jobs/${encodeURIComponent(job.id)}`}>
                            {job.title}
                          </Link>
                        </p>
                        <p className="text-2xs text-body">
                          {job.location} · {job.workplaceType} · {job.employmentType || 'Type not stated'} ·{' '}
                          {relativeTime(job.postedAt)}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {job.tags.slice(0, 4).map((tag) => (
                            <SkillChip key={tag} name={tag} />
                          ))}
                          {job.score !== null ? <MatchBadge score={job.score} /> : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <div className="space-y-3">
              <Card>
                <CardHeader>
                  <CardTitle>About</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-body">
                  {data.description ? <p className="whitespace-pre-line">{data.description}</p> : <p>No description provided yet.</p>}
                  {data.headquarters ? (
                    <p className="flex items-center gap-1.5">
                      <MapPin aria-hidden="true" className="size-3.5" /> HQ: {data.headquarters}
                    </p>
                  ) : null}
                  {data.location ? (
                    <p className="flex items-center gap-1.5">
                      <MapPin aria-hidden="true" className="size-3.5" /> {data.location}
                    </p>
                  ) : null}
                  {data.website ? (
                    <p className="flex items-center gap-1.5">
                      <Globe aria-hidden="true" className="size-3.5" />
                      <a className="underline" href={safeExternalUrl(data.website)} target="_blank" rel="noopener noreferrer nofollow">
                        {data.website.replace(/^https?:\/\//, '')}
                      </a>
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
