import { useQuery } from '@tanstack/react-query';
import { BriefcaseBusiness, Building2, Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { KPICard } from '@/components/product/KPICard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/feedback/ErrorState';
import { api, relativeTime } from '@/lib/api';

export function RecruiterDashboardPage() {
  const companies = useQuery({ queryKey: ['companies'], queryFn: api.companies });
  const applications = useQuery({ queryKey: ['recruiter-applications'], queryFn: () => api.recruiterApplications() });

  const companyList = companies.data?.companies ?? [];
  const applicationList = applications.data?.applications ?? [];
  const newCount = applicationList.filter((a) => a.stage === 'applied').length;
  const inReview = applicationList.filter((a) => a.stage === 'under_review' || a.stage === 'shortlisted').length;

  return (
    <div className="pt-4">
      <PageHeader
        title="Recruiter dashboard"
        description="Your companies, hiring pipeline, and latest applicants."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/recruiter/jobs">Manage jobs</Link>
            </Button>
            <Button asChild variant="primary">
              <Link to="/recruiter/applications">View applicants</Link>
            </Button>
          </>
        }
      />

      {companies.isError || applications.isError ? (
        <Card>
          <ErrorState message="Could not load your recruiter workspace." onRetry={() => { void companies.refetch(); void applications.refetch(); }} />
        </Card>
      ) : companies.isLoading || applications.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KPICard icon={Building2} label="Companies" value={String(companyList.length)} note="You belong to" />
            <KPICard icon={BriefcaseBusiness} label="Total applicants" value={String(applicationList.length)} note="Across your companies" />
            <KPICard icon={Inbox} label="New applications" value={String(newCount)} note="Awaiting review" />
            <KPICard icon={Inbox} label="In review" value={String(inReview)} note="Under review / shortlisted" />
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Your companies</CardTitle>
              </CardHeader>
              <CardContent>
                {companyList.length === 0 ? (
                  <p className="text-xs text-body">
                    No company yet.{' '}
                    <Link className="underline" to="/company">
                      Create one
                    </Link>{' '}
                    to start posting.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {companyList.map((c) => (
                      <li key={c.id} className="flex items-center justify-between text-sm">
                        <span className="text-ink">{c.name}</span>
                        <span className="text-2xs capitalize text-body">
                          {c.verificationStatus ?? 'unverified'} · {c.membershipRole ?? 'member'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Latest applicants</CardTitle>
              </CardHeader>
              <CardContent>
                {applicationList.length === 0 ? (
                  <p className="text-xs text-body">No applications yet. Published jobs attract applicants here.</p>
                ) : (
                  <ul className="space-y-2">
                    {applicationList.slice(0, 5).map((a) => (
                      <li key={a.id} className="flex items-center justify-between text-sm">
                        <span className="text-ink">
                          {a.candidateName ?? 'Candidate'} <span className="text-body">— {a.title}</span>
                        </span>
                        <span className="text-2xs capitalize text-body">
                          {a.stage.replace(/_/g, ' ')} · {relativeTime(a.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
