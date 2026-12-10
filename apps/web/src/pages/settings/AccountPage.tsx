import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const roles = ['Internship', 'Full-time', 'Part-time', 'Contract'] as const;

export function AccountPage() {
  const { user, setUser } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState(user?.name ?? '');
  const [headline, setHeadline] = useState(user?.headline ?? '');
  const [threshold, setThreshold] = useState(user?.matchThreshold ?? 60);
  const [roleTypes, setRoleTypes] = useState<string[]>(user?.roleTypes ?? []);
  const [status, setStatus] = useState('');

  const save = useMutation({
    mutationFn: () => api.updateProfile({ name, headline }),
    onSuccess: async (result) => {
      setUser(result.user);
      setStatus('Saved.');
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: () => setStatus('Could not save. A name is required.'),
  });

  const savePreferences = useMutation({
    mutationFn: () => api.updateSettings({ matchThreshold: threshold, roleTypes }),
    onSuccess: async (result) => {
      setUser(result.user);
      setStatus('Preferences saved.');
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('');
    save.mutate();
  }

  function toggleRole(role: string) {
    setRoleTypes((current) => (current.includes(role) ? current.filter((item) => item !== role) : [...current, role]));
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader>
          <CardTitle>Account details</CardTitle>
        </CardHeader>
        <form onSubmit={submit}>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="text-2xs font-medium text-ink">Full name</span>
              <Input className="mt-1" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
            </label>
            <label>
              <span className="text-2xs font-medium text-ink">Email</span>
              <Input className="mt-1" value={user?.email ?? ''} readOnly disabled />
              <span className="mt-1 block text-2xs text-body">Contact support to change the email on this account.</span>
            </label>
            <label className="sm:col-span-2">
              <span className="text-2xs font-medium text-ink">Headline</span>
              <Input className="mt-1" value={headline} onChange={(event) => setHeadline(event.target.value)} />
            </label>
          </CardContent>
          <CardFooter className="flex items-center justify-between gap-2">
            <p className="text-2xs text-body" role="status">
              {save.isPending ? 'Saving…' : status}
            </p>
            <Button type="submit" variant="primary" disabled={save.isPending}>
              Save changes
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Job matching</CardTitle>
            <p className="mt-0.5 text-2xs text-body">The threshold filters the feed and the dashboard count.</p>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <div className="flex items-center justify-between text-2xs">
              <label htmlFor="threshold" className="text-ink">
                Minimum match threshold
              </label>
              <span className="tabular text-body">{threshold}% Match</span>
            </div>
            <input
              id="threshold"
              type="range"
              min={0}
              max={100}
              step={5}
              value={threshold}
              onChange={(event) => setThreshold(Number(event.target.value))}
              className="mt-1 w-full accent-[color:var(--primary-strong)]"
            />
            <p className="mt-1 text-2xs text-body">A lower threshold shows more roles with weaker overlap.</p>
          </div>

          <fieldset>
            <legend className="text-2xs font-medium text-ink">Role types</legend>
            <div className="mt-1 flex flex-wrap gap-3">
              {roles.map((role) => (
                <label key={role} className="inline-flex items-center gap-1.5 text-2xs text-body">
                  <input
                    type="checkbox"
                    checked={roleTypes.includes(role)}
                    onChange={() => toggleRole(role)}
                    className="size-3.5 rounded border-line"
                  />
                  {role}
                </label>
              ))}
            </div>
          </fieldset>
        </CardContent>
        <CardFooter className="flex items-center justify-between gap-2">
          <p className="text-2xs text-body">Filters are stored with your account.</p>
          <Button variant="primary" onClick={() => savePreferences.mutate()} disabled={savePreferences.isPending}>
            Save preferences
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
