import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api, type User } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const fields = [
  { key: 'name', label: 'Full name', placeholder: 'Ada Lovelace', autoComplete: 'name' },
  { key: 'headline', label: 'Headline', placeholder: 'Frontend developer, early career', autoComplete: 'organization-title' },
  { key: 'location', label: 'Location', placeholder: 'Berlin, Germany', autoComplete: 'address-level2' },
  { key: 'github', label: 'GitHub', placeholder: 'https://github.com/you', autoComplete: 'url' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/you', autoComplete: 'url' },
  { key: 'website', label: 'Website', placeholder: 'https://your-site.dev', autoComplete: 'url' },
] as const;

type FieldKey = (typeof fields)[number]['key'];

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Partial<Record<FieldKey, string>>>({});
  const [saved, setSaved] = useState('');

  const save = useMutation({
    mutationFn: (body: Partial<Pick<User, FieldKey>>) => api.updateProfile(body),
    onSuccess: async (result) => {
      setUser(result.user);
      setDraft({});
      setSaved('Profile saved.');
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved('');
    save.mutate({
      name: draft.name ?? user?.name ?? '',
      headline: draft.headline ?? user?.headline ?? '',
      location: draft.location ?? user?.location ?? '',
      github: draft.github ?? user?.github ?? '',
      linkedin: draft.linkedin ?? user?.linkedin ?? '',
      website: draft.website ?? user?.website ?? '',
    });
  }

  const filled = fields.filter((field) => (draft[field.key] ?? user?.[field.key] ?? '').trim().length > 0).length;
  const completeness = Math.round((filled / fields.length) * 100);

  return (
    <>
      <ContextBar chips={['Your profile', `${completeness}% complete`]} />
      <div className="pt-4">
        <PageHeader
          title="Profile"
          description="These details appear on your resume header and in your account. Employers never see this page."
        />

        <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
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
                      className="mt-1"
                      placeholder={field.placeholder}
                      autoComplete={field.autoComplete}
                      value={draft[field.key] ?? user?.[field.key] ?? ''}
                      onChange={(event) => setDraft((current) => ({ ...current, [field.key]: event.target.value }))}
                    />
                    {field.key === 'name' ? <span className="mt-1 block text-2xs text-body">Required.</span> : null}
                  </label>
                ))}
              </CardContent>
              <CardFooter className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-2xs text-body" role="status">
                  {save.isPending ? 'Saving…' : saved || (save.isError ? 'Could not save. Check the fields.' : '')}
                </p>
                <Button type="submit" variant="primary" disabled={save.isPending}>
                  Save profile
                </Button>
              </CardFooter>
            </form>
          </Card>

          <div className="min-w-0 space-y-3">
            <Card>
              <CardHeader>
                <CardTitle>Completeness</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-2xl font-bold tabular text-ink">{completeness}%</p>
                <div className="h-1.5 rounded-full bg-canvas">
                  <div className="h-full rounded-full bg-primary-strong" style={{ width: `${completeness}%` }} />
                </div>
                <p className="text-2xs text-body">{filled} of {fields.length} fields filled.</p>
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
    </>
  );
}
