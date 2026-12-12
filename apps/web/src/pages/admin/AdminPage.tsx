import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api, type Role } from '@/lib/api';

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: string;
  createdAt: string;
}

const ROLES: Role[] = ['candidate', 'recruiter', 'admin'];

export function AdminPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const stats = useQuery({ queryKey: ['admin-stats'], queryFn: api.adminStats });
  const users = useQuery({
    queryKey: ['admin-users', page, search],
    queryFn: () => api.adminUsers({ page, limit: 20, q: search.trim() || undefined }),
  });

  const update = useMutation({
    mutationFn: ({ id, role, status }: { id: string; role?: Role; status?: 'active' | 'disabled' }) =>
      api.adminSetUser(id, { role, status }),
    onSuccess: async () => {
      toast({ title: 'User updated', tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    },
    onError: (cause) =>
      toast({
        title: cause instanceof Error ? cause.message : 'Could not update the user',
        tone: 'error',
      }),
  });

  const rows = (users.data?.users ?? []) as unknown as AdminUserRow[];
  const totalPages = users.data?.meta.totalPages ?? 1;

  return (
    <div className="pt-4">
      <PageHeader title="Administration" description="Platform users, roles, and marketplace totals. Server-side checks always apply." />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Users', stats.data?.users ?? '—'],
          ['Jobs', stats.data?.jobs ?? '—'],
          ['Applications', stats.data?.applications ?? '—'],
          ['Companies', stats.data?.companies ?? '—'],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardContent className="py-4">
              <p className="text-xs text-body">{label}</p>
              <p className="text-xl font-semibold text-ink">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mt-3">
        <CardHeader>
          <CardTitle>Users</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="block max-w-sm text-xs font-medium text-ink">
            Search by name or email
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="mt-1"
              placeholder="e.g. ada"
            />
          </label>

          {users.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : users.isError ? (
            <p className="text-sm text-danger">Could not load users.</p>
          ) : rows.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No users found" description="Try a different search." />
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{row.name || row.email}</p>
                    <p className="truncate text-xs text-body">
                      {row.email} · {row.status}
                    </p>
                  </div>
                  <label className="text-xs text-body">
                    Role
                    <select
                      aria-label={`Role for ${row.email}`}
                      className="ml-2 rounded-md border border-line bg-card px-2 py-1.5 text-xs text-ink"
                      value={row.role}
                      disabled={update.isPending}
                      onChange={(e) => update.mutate({ id: row.id, role: e.target.value as Role })}
                    >
                      {ROLES.map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={update.isPending}
                    onClick={() => update.mutate({ id: row.id, status: row.status === 'active' ? 'disabled' : 'active' })}
                  >
                    {row.status === 'active' ? 'Disable' : 'Enable'}
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <span className="text-xs text-body">
              Page {page} of {totalPages}
            </span>
            <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </CardContent>
      </Card>

      <AdminMarketplaceSections />
      <AdminIntegrationsSection />
    </div>
  );
}

function AdminIntegrationsSection() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const health = useQuery({ queryKey: ['admin-integrations'], queryFn: api.adminIntegrationsHealth });
  const failedJobs = useQuery({
    queryKey: ['admin-failed-jobs'],
    queryFn: () => api.adminBackgroundJobs({ status: 'failed', page: 1, limit: 20 }),
  });
  const deliveries = useQuery({
    queryKey: ['admin-deliveries'],
    queryFn: () => api.adminEmailDeliveries({ page: 1, limit: 15 }),
  });

  const retry = useMutation({
    mutationFn: (id: string) => api.adminRetryBackgroundJob(id),
    onSuccess: async () => {
      toast({ title: 'Job requeued', tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['admin-failed-jobs'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-integrations'] });
    },
    onError: (cause) =>
      toast({ title: cause instanceof Error ? cause.message : 'Retry failed', tone: 'error' }),
  });

  const failed = (failedJobs.data?.jobs ?? []) as unknown as Array<{
    id: string; type: string; attempts: number; lastError: string; createdAt: string;
  }>;
  const recentDeliveries = (deliveries.data?.deliveries ?? []) as unknown as Array<{
    id: string; toEmail: string; template: string; status: string; provider: string; attempts: number; createdAt: string;
  }>;

  return (
    <>
      <Card className="mt-3">
        <CardHeader>
          <CardTitle>Integrations health</CardTitle>
        </CardHeader>
        <CardContent>
          {health.isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : health.isError ? (
            <p className="text-sm text-danger">Could not load integration health.</p>
          ) : (
            <div className="grid gap-3 text-xs text-body sm:grid-cols-3">
              <p>
                <span className="font-medium text-ink">Email:</span> {health.data?.email.provider}
                {' · '}
                {health.data?.email.configured ? 'configured' : 'NOT configured (deliveries will dead-letter)'}
                <br />
                Sent: {health.data?.email.deliveriesByStatus.sent ?? 0} · Queued:{' '}
                {health.data?.email.deliveriesByStatus.queued ?? 0} · Failed:{' '}
                {health.data?.email.deliveriesByStatus.failed ?? 0} · Dead:{' '}
                {health.data?.email.deliveriesByStatus.dead ?? 0}
              </p>
              <p>
                <span className="font-medium text-ink">Storage:</span> {health.data?.storage.kind}
                <br />
                Resumes/photos/logos are private; downloads use signed URLs.
              </p>
              <p>
                <span className="font-medium text-ink">Queue:</span> {health.data?.queue.failedJobs ?? 0} dead-lettered
                <br />
                Pending: {health.data?.queue.byStatus.pending ?? 0} · Processing:{' '}
                {health.data?.queue.byStatus.processing ?? 0} · Done: {health.data?.queue.byStatus.done ?? 0}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-3">
        <CardHeader>
          <CardTitle>Failed background jobs</CardTitle>
        </CardHeader>
        <CardContent>
          {failedJobs.isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : failed.length === 0 ? (
            <p className="text-xs text-body">No dead-lettered jobs. Worker retries with backoff land here when exhausted.</p>
          ) : (
            <ul className="divide-y divide-line">
              {failed.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center gap-2 py-2.5 text-xs">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-ink">{job.type}</span>{' '}
                    <span className="text-body">
                      · attempts {job.attempts} · {new Date(job.createdAt).toLocaleString()}
                    </span>
                    {job.lastError ? <span className="block truncate text-danger">{job.lastError}</span> : null}
                  </span>
                  <Button variant="secondary" size="sm" disabled={retry.isPending} onClick={() => retry.mutate(job.id)}>
                    Retry
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mt-3">
        <CardHeader>
          <CardTitle>Recent email deliveries</CardTitle>
        </CardHeader>
        <CardContent>
          {deliveries.isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : recentDeliveries.length === 0 ? (
            <p className="text-xs text-body">No email deliveries recorded yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recentDeliveries.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-2 text-xs">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-ink">{d.template}</span>{' '}
                    <span className="text-body">
                      → {d.toEmail} · {d.provider || 'pending'} · attempts {d.attempts}
                    </span>
                  </span>
                  <span className="capitalize text-body">{d.status}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function AdminMarketplaceSections() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [companyFilter, setCompanyFilter] = useState('');
  const [jobStatus, setJobStatus] = useState('');

  const companies = useQuery({
    queryKey: ['admin-companies', companyFilter],
    queryFn: () => api.adminCompanies({ page: 1, limit: 20, verificationStatus: companyFilter || undefined }),
  });
  const jobs = useQuery({
    queryKey: ['admin-jobs', jobStatus],
    queryFn: () => api.adminJobs({ page: 1, limit: 20, status: jobStatus || undefined }),
  });
  const audit = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () => api.adminAuditLogs({ page: 1, limit: 20 }),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-companies'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-jobs'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    await queryClient.invalidateQueries({ queryKey: ['companies'] });
    await queryClient.invalidateQueries({ queryKey: ['jobs'] });
  };

  const verify = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'verified' | 'rejected' }) =>
      api.adminVerifyCompany(id, { status }),
    onSuccess: async () => { toast({ title: 'Company verification updated', tone: 'success' }); await invalidate(); },
    onError: (cause) => toast({ title: cause instanceof Error ? cause.message : 'Update failed', tone: 'error' }),
  });

  const moderate = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'archive' | 'close' | 'publish' | 'pause' }) =>
      api.adminModerateJob(id, action),
    onSuccess: async () => { toast({ title: 'Job moderated', tone: 'success' }); await invalidate(); },
    onError: (cause) => toast({ title: cause instanceof Error ? cause.message : 'Moderation failed', tone: 'error' }),
  });

  const selectClass = 'h-9 rounded-md border border-line bg-card px-2 text-xs text-ink';

  return (
    <>
      <Card className="mt-3">
        <CardHeader className="flex-row items-center justify-between gap-2">
          <CardTitle>Company verification</CardTitle>
          <select
            aria-label="Verification filter"
            className={selectClass}
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
          >
            <option value="">All companies</option>
            <option value="pending">Pending review</option>
            <option value="unverified">Unverified</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
        </CardHeader>
        <CardContent>
          {companies.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : companies.isError ? (
            <p className="text-sm text-danger">Could not load companies.</p>
          ) : (companies.data?.companies ?? []).length === 0 ? (
            <p className="text-xs text-body">No companies match this filter.</p>
          ) : (
            <ul className="divide-y divide-line">
              {(companies.data?.companies ?? []).map((company) => (
                <li key={company.id} className="flex flex-wrap items-center gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{company.name}</p>
                    <p className="truncate text-xs capitalize text-body">
                      {company.verificationStatus ?? 'unverified'}
                      {company.industry ? ` · ${company.industry}` : ''}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={verify.isPending || company.verificationStatus === 'verified'}
                    onClick={() => verify.mutate({ id: company.id, status: 'verified' })}
                  >
                    Verify
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={verify.isPending || company.verificationStatus === 'rejected'}
                    onClick={() => verify.mutate({ id: company.id, status: 'rejected' })}
                  >
                    Reject
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mt-3">
        <CardHeader className="flex-row items-center justify-between gap-2">
          <CardTitle>Job moderation</CardTitle>
          <select
            aria-label="Job status filter"
            className={selectClass}
            value={jobStatus}
            onChange={(e) => setJobStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="paused">Paused</option>
            <option value="closed">Closed</option>
            <option value="expired">Expired</option>
            <option value="archived">Archived</option>
          </select>
        </CardHeader>
        <CardContent>
          {jobs.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : jobs.isError ? (
            <p className="text-sm text-danger">Could not load jobs.</p>
          ) : (jobs.data?.jobs ?? []).length === 0 ? (
            <p className="text-xs text-body">No jobs match this filter.</p>
          ) : (
            <ul className="divide-y divide-line">
              {(jobs.data?.jobs ?? []).map((job) => (
                <li key={job.id} className="flex flex-wrap items-center gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{job.title}</p>
                    <p className="truncate text-xs text-body">
                      {job.company} · <span className="capitalize">{job.status}</span>
                    </p>
                  </div>
                  {job.status !== 'archived' ? (
                    <Button variant="secondary" size="sm" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: job.id, action: 'archive' })}>
                      Archive
                    </Button>
                  ) : null}
                  {job.status === 'published' ? (
                    <Button variant="secondary" size="sm" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: job.id, action: 'pause' })}>
                      Pause
                    </Button>
                  ) : null}
                  {job.status === 'paused' || job.status === 'draft' ? (
                    <Button variant="primary" size="sm" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: job.id, action: 'publish' })}>
                      Publish
                    </Button>
                  ) : null}
                  {job.status === 'published' || job.status === 'paused' ? (
                    <Button variant="ghost" size="sm" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: job.id, action: 'close' })}>
                      Close
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="mt-3">
        <CardHeader>
          <CardTitle>Audit log (latest)</CardTitle>
        </CardHeader>
        <CardContent>
          {audit.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : audit.isError ? (
            <p className="text-sm text-danger">Could not load the audit log.</p>
          ) : (audit.data?.logs ?? []).length === 0 ? (
            <p className="text-xs text-body">No audited actions yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {(audit.data?.logs ?? []).map((log) => (
                <li key={log.id} className="py-2 text-xs">
                  <span className="font-medium text-ink">{log.action}</span>{' '}
                  <span className="text-body">
                    · {log.entityType} {log.entityId.slice(0, 8)} · {new Date(log.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
