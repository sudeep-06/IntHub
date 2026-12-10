import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { SkillChip } from '@/components/product/SkillChip';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function SkillsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const skills = useQuery({ queryKey: ['skills'], queryFn: api.skills });

  const add = useMutation({
    mutationFn: (value: string) => api.addSkill(value),
    onSuccess: async () => {
      setName('');
      setError('');
      await queryClient.invalidateQueries({ queryKey: ['skills'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Could not add that skill.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteSkill(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['skills'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = name.trim();
    if (!value) {
      setError('Type a skill first.');
      return;
    }
    add.mutate(value);
  }

  const items = skills.data?.skills ?? [];

  return (
    <>
      <ContextBar chips={['Your skills', `${items.length} listed`]} />
      <div className="pt-4">
        <PageHeader
          title="Skills"
          description="The match score uses this list. Add the skills you can show work for."
        />

        <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <CardTitle>Your skill list</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={submit} className="flex flex-wrap items-start gap-2">
                <label className="min-w-0 flex-1">
                  <span className="sr-only">Skill name</span>
                  <Input
                    placeholder="e.g. TypeScript"
                    value={name}
                    maxLength={40}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <Button type="submit" variant="primary" disabled={add.isPending}>
                  <Plus aria-hidden="true" />
                  Add skill
                </Button>
              </form>
              {error ? (
                <p role="alert" className="text-2xs text-danger-fg">
                  {error}
                </p>
              ) : null}

              {skills.isLoading ? (
                <div className="flex flex-wrap gap-1.5">
                  {[0, 1, 2, 3, 4, 5].map((row) => (
                    <Skeleton key={row} className="h-5 w-20" />
                  ))}
                </div>
              ) : items.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5">
                  {items.map((skill) => (
                    <li key={skill.id} className="inline-flex items-center gap-1 rounded-md bg-canvas pr-1">
                      <SkillChip name={skill.name} evidence="user" />
                      <button
                        type="button"
                        aria-label={`Remove ${skill.name}`}
                        onClick={() => remove.mutate(skill.id)}
                        className="grid size-4 place-items-center rounded text-faint hover:text-ink"
                      >
                        <X aria-hidden="true" className="size-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  title="No skills yet"
                  description="Add three to five skills. Every listing is then scored against them, and the feed reorders."
                />
              )}
            </CardContent>
          </Card>

          <div className="min-w-0 space-y-3">
            <Card>
              <CardHeader>
                <CardTitle>How the score works</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-2xs text-body">
                <p>60%: the share of the listing's tags that your skills cover.</p>
                <p>40%: the share of your skills that the listing uses.</p>
                <p>Four covered tags and four used skills reach 100. No model, no randomness.</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Verified skill checks</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-2xs text-body">
                <p>
                  Timed skill checks are not open in this release. Nothing here is marked “verified”, so treat
                  every skill as self-reported.
                </p>
                <p>Your threshold is {user?.matchThreshold ?? 60}%.</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
