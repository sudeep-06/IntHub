import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Check, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api, type User } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type FieldKey =
  | 'name' | 'headline' | 'designation' | 'location' | 'phone'
  | 'github' | 'linkedin' | 'website' | 'expectedSalary' | 'noticePeriod';

const fields: { key: FieldKey; label: string; placeholder: string; autoComplete?: string }[] = [
  { key: 'name', label: 'Full name', placeholder: 'Ada Lovelace', autoComplete: 'name' },
  { key: 'designation', label: 'Current designation', placeholder: 'Senior Frontend Engineer', autoComplete: 'organization-title' },
  { key: 'headline', label: 'Headline', placeholder: 'Frontend developer, early career' },
  { key: 'location', label: 'Location', placeholder: 'Berlin, Germany', autoComplete: 'address-level2' },
  { key: 'phone', label: 'Phone', placeholder: '+49 170 000000', autoComplete: 'tel' },
  { key: 'expectedSalary', label: 'Expected salary', placeholder: '€80k – €95k' },
  { key: 'noticePeriod', label: 'Notice period', placeholder: '1 month' },
  { key: 'github', label: 'GitHub', placeholder: 'https://github.com/you', autoComplete: 'url' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/you', autoComplete: 'url' },
  { key: 'website', label: 'Website', placeholder: 'https://your-site.dev', autoComplete: 'url' },
];

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const queryClient = useQueryClient();
  const photoInput = useRef<HTMLInputElement>(null);

  const me = useQuery({ queryKey: ['candidate-me'], queryFn: api.candidateMe });
  const education = useQuery({ queryKey: ['education'], queryFn: api.education });
  const experience = useQuery({ queryKey: ['experience'], queryFn: api.experience });
  const certifications = useQuery({ queryKey: ['certifications'], queryFn: api.certifications });

  const [draft, setDraft] = useState<Partial<Record<FieldKey, string>>>({});
  const [summary, setSummary] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<string | null>(null);
  const [saved, setSaved] = useState('');
  const [eduForm, setEduForm] = useState({ school: '', degree: '', fieldOfStudy: '' });
  const [expForm, setExpForm] = useState({ title: '', company: '', location: '' });
  const [certForm, setCertForm] = useState({ name: '', issuer: '' });
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmKind, setConfirmKind] = useState<'education' | 'experience' | 'certification'>('education');

  useEffect(() => {
    if (me.data?.user) {
      setUser(me.data.user);
      setSummary(me.data.user.summary ?? '');
      setVisibility(me.data.user.profileVisibility ?? 'companies_only');
    }
  }, [me.data, setUser]);

  const save = useMutation({
    mutationFn: (body: Partial<User>) => api.updateProfile(body),
    onSuccess: async (result) => {
      setUser(result.user);
      setDraft({});
      setSaved('Profile saved.');
      await queryClient.invalidateQueries({ queryKey: ['candidate-me'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: () => setSaved('Could not save. Check the fields.'),
  });

  const uploadPhoto = useMutation({
    mutationFn: (file: File) => api.uploadPhoto(file),
    onSuccess: async (result) => {
      setUser(result.user);
      setSaved('Photo updated.');
      await queryClient.invalidateQueries({ queryKey: ['candidate-me'] });
    },
    onError: () => setSaved('Could not upload that photo (JPEG/PNG/WebP, ≤2MB).'),
  });

  const invalidateRecords = async () => {
    await queryClient.invalidateQueries({ queryKey: ['education'] });
    await queryClient.invalidateQueries({ queryKey: ['experience'] });
    await queryClient.invalidateQueries({ queryKey: ['certifications'] });
    await queryClient.invalidateQueries({ queryKey: ['candidate-me'] });
  };

  const addEducation = useMutation({
    mutationFn: () => api.addEducation({ ...eduForm, startYear: null, endYear: null, description: '' }),
    onSuccess: async () => { setEduForm({ school: '', degree: '', fieldOfStudy: '' }); await invalidateRecords(); },
  });
  const addExperience = useMutation({
    mutationFn: () => api.addExperience({ ...expForm, startDate: '', endDate: '', isCurrent: false, description: '' }),
    onSuccess: async () => { setExpForm({ title: '', company: '', location: '' }); await invalidateRecords(); },
  });
  const addCertification = useMutation({
    mutationFn: () => api.addCertification({ ...certForm, issueYear: null, credentialUrl: '' }),
    onSuccess: async () => { setCertForm({ name: '', issuer: '' }); await invalidateRecords(); },
  });
  const removeRecord = useMutation({
    mutationFn: async () => {
      if (!confirmId) return;
      if (confirmKind === 'education') return api.deleteEducation(confirmId);
      if (confirmKind === 'experience') return api.deleteExperience(confirmId);
      return api.deleteCertification(confirmId);
    },
    onSuccess: invalidateRecords,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved('');
    const body: Partial<User> = {
      name: draft.name ?? user?.name ?? '',
      headline: draft.headline ?? user?.headline ?? '',
      designation: draft.designation ?? user?.designation ?? '',
      location: draft.location ?? user?.location ?? '',
      phone: draft.phone ?? user?.phone ?? '',
      github: draft.github ?? user?.github ?? '',
      linkedin: draft.linkedin ?? user?.linkedin ?? '',
      website: draft.website ?? user?.website ?? '',
      expectedSalary: draft.expectedSalary ?? user?.expectedSalary ?? '',
      noticePeriod: draft.noticePeriod ?? user?.noticePeriod ?? '',
      summary: summary ?? user?.summary ?? '',
      profileVisibility: (visibility ?? user?.profileVisibility ?? 'companies_only') as User['profileVisibility'],
    };
    save.mutate(body);
  }

  const profileUser = me.data?.user ?? user;
  const completeness = profileUser?.profileCompletion ?? 0;
  const textareaClass = 'mt-1 min-h-20 w-full rounded-md border border-line bg-card px-2.5 py-2 text-xs text-ink';
  const inputClass = 'mt-1';

  return (
    <>
      <ContextBar chips={['Your profile', `${completeness}% complete`]} />
      <div className="pt-4">
        <PageHeader
          title="Profile"
          description="This is the professional record employers see (within your privacy setting). It also feeds your match scores."
        />

        <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            <Card>
              <CardHeader>
                <CardTitle>Personal details</CardTitle>
              </CardHeader>
              <form onSubmit={submit}>
                <CardContent className="grid gap-3 sm:grid-cols-2">
                  {fields.map((field) => (
                    <label key={field.key} className={field.key === 'name' ? 'sm:col-span-2' : undefined}>
                      <span className="text-2xs font-medium text-ink">{field.label}</span>
                      <Input
                        className={inputClass}
                        placeholder={field.placeholder}
                        autoComplete={field.autoComplete}
                        value={draft[field.key] ?? profileUser?.[field.key] ?? ''}
                        onChange={(event) => setDraft((current) => ({ ...current, [field.key]: event.target.value }))}
                      />
                    </label>
                  ))}
                  <label className="sm:col-span-2">
                    <span className="text-2xs font-medium text-ink">Professional summary</span>
                    <textarea
                      className={textareaClass}
                      maxLength={2000}
                      value={summary ?? ''}
                      onChange={(event) => setSummary(event.target.value)}
                      placeholder="Two or three sentences on your experience and what you are looking for."
                    />
                  </label>
                  <label className="sm:col-span-2">
                    <span className="text-2xs font-medium text-ink">Profile visibility</span>
                    <select
                      className="mt-1 h-9 w-full rounded-md border border-line bg-card px-2 text-xs text-ink"
                      value={visibility ?? 'companies_only'}
                      onChange={(event) => setVisibility(event.target.value)}
                    >
                      <option value="public">Public — any signed-in user sees the summary</option>
                      <option value="companies_only">Companies only — recruiters can find you</option>
                      <option value="private">Private — only you and admins</option>
                    </select>
                    <span className="mt-1 block text-2xs text-body">
                      Email and phone are only ever shown to you, admins, and recruiters you applied to.
                    </span>
                  </label>
                </CardContent>
                <CardFooter className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-2xs text-body" role="status">
                    {save.isPending ? 'Saving…' : saved}
                  </p>
                  <Button type="submit" variant="primary" disabled={save.isPending}>
                    Save profile
                  </Button>
                </CardFooter>
              </form>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Education</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {education.isLoading ? <Skeleton className="h-16 w-full" /> : (
                  <ul className="space-y-2">
                    {(education.data?.education ?? []).map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-2">
                        <span className="text-xs text-ink">
                          {entry.degree ? `${entry.degree} — ` : ''}{entry.school}
                          {entry.fieldOfStudy ? ` (${entry.fieldOfStudy})` : ''}
                        </span>
                        <Button variant="ghost" size="icon" aria-label={`Delete ${entry.school}`} onClick={() => { setConfirmKind('education'); setConfirmId(entry.id); }}>
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (eduForm.school.trim()) addEducation.mutate(); }}>
                  <Input aria-label="School" placeholder="School" value={eduForm.school} onChange={(e) => setEduForm({ ...eduForm, school: e.target.value })} className="min-w-40 flex-1" />
                  <Input aria-label="Degree" placeholder="Degree" value={eduForm.degree} onChange={(e) => setEduForm({ ...eduForm, degree: e.target.value })} className="min-w-32 flex-1" />
                  <Input aria-label="Field of study" placeholder="Field" value={eduForm.fieldOfStudy} onChange={(e) => setEduForm({ ...eduForm, fieldOfStudy: e.target.value })} className="min-w-32 flex-1" />
                  <Button type="submit" variant="secondary" size="sm" disabled={addEducation.isPending}><Plus aria-hidden="true" className="size-3.5" /> Add</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Work experience</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {experience.isLoading ? <Skeleton className="h-16 w-full" /> : (
                  <ul className="space-y-2">
                    {(experience.data?.experience ?? []).map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-2">
                        <span className="text-xs text-ink">{entry.title} — {entry.company}</span>
                        <Button variant="ghost" size="icon" aria-label={`Delete ${entry.title}`} onClick={() => { setConfirmKind('experience'); setConfirmId(entry.id); }}>
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (expForm.title.trim()) addExperience.mutate(); }}>
                  <Input aria-label="Job title" placeholder="Title" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} className="min-w-40 flex-1" />
                  <Input aria-label="Company" placeholder="Company" value={expForm.company} onChange={(e) => setExpForm({ ...expForm, company: e.target.value })} className="min-w-32 flex-1" />
                  <Input aria-label="Location" placeholder="Location" value={expForm.location} onChange={(e) => setExpForm({ ...expForm, location: e.target.value })} className="min-w-32 flex-1" />
                  <Button type="submit" variant="secondary" size="sm" disabled={addExperience.isPending}><Plus aria-hidden="true" className="size-3.5" /> Add</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Certifications</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {certifications.isLoading ? <Skeleton className="h-16 w-full" /> : (
                  <ul className="space-y-2">
                    {(certifications.data?.certifications ?? []).map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-2">
                        <span className="text-xs text-ink">{entry.name}{entry.issuer ? ` — ${entry.issuer}` : ''}</span>
                        <Button variant="ghost" size="icon" aria-label={`Delete ${entry.name}`} onClick={() => { setConfirmKind('certification'); setConfirmId(entry.id); }}>
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (certForm.name.trim()) addCertification.mutate(); }}>
                  <Input aria-label="Certification name" placeholder="Certification" value={certForm.name} onChange={(e) => setCertForm({ ...certForm, name: e.target.value })} className="min-w-40 flex-1" />
                  <Input aria-label="Issuer" placeholder="Issuer" value={certForm.issuer} onChange={(e) => setCertForm({ ...certForm, issuer: e.target.value })} className="min-w-32 flex-1" />
                  <Button type="submit" variant="secondary" size="sm" disabled={addCertification.isPending}><Plus aria-hidden="true" className="size-3.5" /> Add</Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="min-w-0 space-y-3">
            <Card>
              <CardHeader>
                <CardTitle>Completeness</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {me.isLoading ? <Skeleton className="h-16 w-full" /> : (
                  <>
                    <p className="text-2xl font-bold tabular text-ink">{completeness}%</p>
                    <div className="h-1.5 rounded-full bg-canvas">
                      <div className="h-full rounded-full bg-primary-strong" style={{ width: `${completeness}%` }} />
                    </div>
                    <p className="text-2xs text-body">Based on contact details, summary, skills, education, experience, and a resume.</p>
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Profile photo</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {profileUser?.hasPhoto ? (
                  <img src={`/api/v1/candidates/${user?.id}/photo`} alt="Your profile photo" className="size-20 rounded-md border border-line object-cover" />
                ) : (
                  <p className="text-2xs text-body">No photo yet. A clear headshot helps recruiters put a face to your application.</p>
                )}
                <input
                  ref={photoInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  aria-label="Upload profile photo"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) uploadPhoto.mutate(file);
                    event.target.value = '';
                  }}
                />
                <Button variant="secondary" size="sm" onClick={() => photoInput.current?.click()} disabled={uploadPhoto.isPending}>
                  <Camera aria-hidden="true" className="size-3.5" />
                  {uploadPhoto.isPending ? 'Uploading…' : 'Upload photo'}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Account</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                <p className="text-ink">{user?.email}</p>
                <p className="text-2xs text-body">Member since {user ? new Date(user.createdAt).toLocaleDateString() : '—'}</p>
                <p className="flex items-center gap-1 text-2xs text-body">
                  <Check aria-hidden="true" className="size-3.5 text-verified-fg" />
                  Signed in on this device
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmId !== null}
        onOpenChange={(open) => { if (!open) setConfirmId(null); }}
        title="Delete this entry?"
        description="This removes the entry from your profile permanently."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => removeRecord.mutate()}
      />
    </>
  );
}
