import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BriefcaseBusiness, Pencil, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api, type Job, type JobInput } from '@/lib/api';
import { useToast } from '@/components/feedback/ToastProvider';

const inputClass = 'mt-1';
const selectClass = 'mt-1 h-9 w-full rounded-md border border-line bg-card px-2 text-xs text-ink';
const textareaClass = 'mt-1 min-h-20 w-full rounded-md border border-line bg-card px-2.5 py-2 text-xs text-ink';

interface FormState {
  title: string;
  department: string;
  location: string;
  workplaceType: string;
  employmentType: string;
  salaryMin: string;
  salaryMax: string;
  description: string;
  responsibilities: string;
  qualifications: string;
  tags: string;
  requiredSkills: string;
  preferredSkills: string;
  applicationDeadline: string;
  vacancyCount: string;
}

const EMPTY: FormState = {
  title: '', department: '', location: '', workplaceType: 'remote', employmentType: 'Full-time',
  salaryMin: '', salaryMax: '', description: '', responsibilities: '', qualifications: '',
  tags: '', requiredSkills: '', preferredSkills: '', applicationDeadline: '', vacancyCount: '1',
};

export function RecruiterJobsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({ ...EMPTY });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ job: Job; action: 'archive' | 'close' } | null>(null);

  const companies = useQuery({ queryKey: ['companies'], queryFn: api.companies });
  const companyId = selectedCompany ?? companies.data?.companies[0]?.id ?? '';
  const jobs = useQuery({
    queryKey: ['my-jobs', companyId],
    queryFn: () => api.myJobs(companyId),
    enabled: Boolean(companyId),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['my-jobs'] });
    await queryClient.invalidateQueries({ queryKey: ['jobs'] });
  };

  const onError = (cause: unknown) =>
    toast({ title: cause instanceof Error ? cause.message : 'Operation failed', tone: 'error' });

  const create = useMutation({
    mutationFn: (body: JobInput) => api.createJob(body),
    onSuccess: async () => { toast({ title: 'Draft created', tone: 'success' }); setForm({ ...EMPTY }); setEditingId(null); await invalidate(); },
    onError,
  });
  const update = useMutation({
    mutationFn: (body: Partial<JobInput>) => api.updateJob(editingId!, body),
    onSuccess: async () => { toast({ title: 'Job updated', tone: 'success' }); setForm({ ...EMPTY }); setEditingId(null); await invalidate(); },
    onError,
  });
  const transition = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'publish' | 'pause' | 'reopen' | 'close' | 'archive' }) =>
      action === 'publish' ? api.publishJob(id)
      : action === 'pause' ? api.pauseJob(id)
      : action === 'reopen' ? api.reopenJob(id)
      : action === 'close' ? api.closeJob(id)
      : api.archiveJob(id),
    onSuccess: async (_res, vars) => { toast({ title: `Job ${vars.action}ed`, tone: 'success' }); await invalidate(); },
    onError,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!companyId) return;
    const body: JobInput = {
      companyId,
      title: form.title,
      department: form.department || undefined,
      location: form.location || undefined,
      workplaceType: form.workplaceType as JobInput['workplaceType'],
      remote: form.workplaceType === 'remote',
      employmentType: form.employmentType || undefined,
      salaryMin: form.salaryMin ? Number(form.salaryMin) : null,
      salaryMax: form.salaryMax ? Number(form.salaryMax) : null,
      description: form.description || undefined,
      responsibilities: form.responsibilities || undefined,
      qualifications: form.qualifications || undefined,
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      requiredSkills: form.requiredSkills.split(',').map((t) => t.trim()).filter(Boolean),
      preferredSkills: form.preferredSkills.split(',').map((t) => t.trim()).filter(Boolean),
      applicationDeadline: form.applicationDeadline ? new Date(form.applicationDeadline).toISOString() : null,
      vacancyCount: Number(form.vacancyCount) || 1,
    };
    if (editingId) update.mutate(body);
    else create.mutate(body);
  }

  function startEdit(job: Job) {
    setEditingId(job.id);
    setForm({
      title: job.title,
      department: job.department,
      location: job.location,
      workplaceType: job.workplaceType || 'onsite',
      employmentType: job.employmentType,
      salaryMin: job.salaryMin?.toString() ?? '',
      salaryMax: job.salaryMax?.toString() ?? '',
      description: job.description,
      responsibilities: job.responsibilities,
      qualifications: job.qualifications,
      tags: job.tags.join(', '),
      requiredSkills: job.requiredSkills.join(', '),
      preferredSkills: job.preferredSkills.join(', '),
      applicationDeadline: job.applicationDeadline ? job.applicationDeadline.slice(0, 10) : '',
      vacancyCount: String(job.vacancyCount),
    });
  }

  const items = jobs.data?.jobs ?? [];

  return (
    <div className="pt-4">
      <PageHeader
        title="Job management"
        description="Create drafts, publish them to the marketplace, and manage the full lifecycle."
      />

      <label className="mb-3 block max-w-xs">
        <span className="text-2xs font-medium text-ink">Company</span>
        <select
          aria-label="Company"
          className={selectClass}
          value={companyId}
          onChange={(e) => setSelectedCompany(e.target.value)}
        >
          {(companies.data?.companies ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Your jobs</CardTitle>
          </CardHeader>
          <CardContent>
            {jobs.isLoading || companies.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-20 w-full" />
                ))}
              </div>
            ) : jobs.isError ? (
              <ErrorState
                message={jobs.error instanceof Error ? jobs.error.message : 'Could not load jobs.'}
                onRetry={() => void jobs.refetch()}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon={BriefcaseBusiness}
                title="No jobs yet"
                description="Create your first draft with the form — publish it when it is ready."
              />
            ) : (
              <ul className="divide-y divide-line">
                {items.map((job) => (
                  <li key={job.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-ink">
                      {job.title}
                      <span className="ml-2 rounded-full border border-line px-1.5 py-0.5 text-2xs capitalize text-body">{job.status}</span>
                    </p>
                    <p className="text-2xs text-body">
                      {job.location} · {job.workplaceType} · {job.employmentType || 'Type not stated'}
                      {job.applicationDeadline ? ` · Deadline ${new Date(job.applicationDeadline).toLocaleDateString()}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => startEdit(job)}>
                        <Pencil aria-hidden="true" className="size-3.5" /> Edit
                      </Button>
                      {job.status === 'draft' ? (
                        <Button variant="primary" size="sm" onClick={() => transition.mutate({ id: job.id, action: 'publish' })} disabled={transition.isPending}>
                          Publish
                        </Button>
                      ) : null}
                      {job.status === 'published' ? (
                        <Button variant="secondary" size="sm" onClick={() => transition.mutate({ id: job.id, action: 'pause' })} disabled={transition.isPending}>
                          Pause
                        </Button>
                      ) : null}
                      {job.status === 'paused' ? (
                        <Button variant="primary" size="sm" onClick={() => transition.mutate({ id: job.id, action: 'reopen' })} disabled={transition.isPending}>
                          Reopen
                        </Button>
                      ) : null}
                      {job.status === 'published' || job.status === 'paused' ? (
                        <Button variant="secondary" size="sm" onClick={() => setConfirmAction({ job, action: 'close' })}>
                          Close
                        </Button>
                      ) : null}
                      {job.status !== 'archived' ? (
                        <Button variant="ghost" size="sm" onClick={() => setConfirmAction({ job, action: 'archive' })}>
                          Archive
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{editingId ? 'Edit job' : 'Create job (draft)'}</CardTitle>
          </CardHeader>
          <form onSubmit={submit}>
            <CardContent className="space-y-3">
              <label className="block">
                <span className="text-2xs font-medium text-ink">Title *</span>
                <Input className={inputClass} value={form.title} maxLength={200} required onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Department</span>
                <Input className={inputClass} value={form.department} maxLength={120} onChange={(e) => setForm({ ...form, department: e.target.value })} />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Location</span>
                <Input className={inputClass} value={form.location} maxLength={160} onChange={(e) => setForm({ ...form, location: e.target.value })} />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="text-2xs font-medium text-ink">Workplace</span>
                  <select className={selectClass} value={form.workplaceType} onChange={(e) => setForm({ ...form, workplaceType: e.target.value })}>
                    <option value="remote">Remote</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="onsite">On-site</option>
                  </select>
                </label>
                <label>
                  <span className="text-2xs font-medium text-ink">Type</span>
                  <select className={selectClass} value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value })}>
                    <option>Full-time</option>
                    <option>Part-time</option>
                    <option>Internship</option>
                    <option>Contract</option>
                    <option>Freelance</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="text-2xs font-medium text-ink">Salary min</span>
                  <Input className={inputClass} type="number" min="0" value={form.salaryMin} onChange={(e) => setForm({ ...form, salaryMin: e.target.value })} />
                </label>
                <label>
                  <span className="text-2xs font-medium text-ink">Salary max</span>
                  <Input className={inputClass} type="number" min="0" value={form.salaryMax} onChange={(e) => setForm({ ...form, salaryMax: e.target.value })} />
                </label>
              </div>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Skills (comma separated)</span>
                <Input className={inputClass} value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="React, TypeScript" />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Required skills (comma separated)</span>
                <Input className={inputClass} value={form.requiredSkills} onChange={(e) => setForm({ ...form, requiredSkills: e.target.value })} placeholder="TypeScript, React" />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Preferred skills (comma separated)</span>
                <Input className={inputClass} value={form.preferredSkills} onChange={(e) => setForm({ ...form, preferredSkills: e.target.value })} placeholder="Go" />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Application deadline</span>
                <Input className={inputClass} type="date" value={form.applicationDeadline} onChange={(e) => setForm({ ...form, applicationDeadline: e.target.value })} />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Description *</span>
                <textarea className={textareaClass} value={form.description} maxLength={20000} required onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Responsibilities</span>
                <textarea className={textareaClass} value={form.responsibilities} maxLength={20000} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Qualifications</span>
                <textarea className={textareaClass} value={form.qualifications} maxLength={20000} onChange={(e) => setForm({ ...form, qualifications: e.target.value })} />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Vacancies</span>
                <Input className={inputClass} type="number" min="1" value={form.vacancyCount} onChange={(e) => setForm({ ...form, vacancyCount: e.target.value })} />
              </label>
              <div className="flex items-center gap-2">
                <Button type="submit" variant="primary" disabled={create.isPending || update.isPending || !companyId}>
                  <Plus aria-hidden="true" className="size-3.5" />
                  {editingId ? 'Save changes' : 'Create draft'}
                </Button>
                {editingId ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => { setEditingId(null); setForm({ ...EMPTY }); }}>
                    Cancel edit
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </form>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => { if (!open) setConfirmAction(null); }}
        title={confirmAction?.action === 'archive' ? 'Archive this job?' : 'Close this job?'}
        description={
          confirmAction?.action === 'archive'
            ? 'Archived jobs leave the board permanently. Applications on file are preserved.'
            : 'Closing stops new applications immediately.'
        }
        confirmLabel={confirmAction?.action === 'archive' ? 'Archive' : 'Close job'}
        tone="danger"
        onConfirm={() => { if (confirmAction) transition.mutate({ id: confirmAction.job.id, action: confirmAction.action }); }}
      />
    </div>
  );
}
