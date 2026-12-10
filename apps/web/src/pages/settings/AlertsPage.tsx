import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const modes = ['Remote', 'Hybrid', 'On-site'] as const;

export function AlertsPage() {
  const { user, setUser } = useAuth();
  const [enabled, setEnabled] = useState(user?.alertsEnabled ?? true);
  const [modesSelected, setModesSelected] = useState<string[]>(user?.workModes ?? []);
  const [threshold, setThreshold] = useState(user?.matchThreshold ?? 60);
  const [status, setStatus] = useState('');

  const save = useMutation({
    mutationFn: () => api.updateSettings({ alertsEnabled: enabled, workModes: modesSelected, matchThreshold: threshold }),
    onSuccess: (result) => {
      setUser(result.user);
      setStatus('Saved.');
    },
    onError: () => setStatus('Could not save these settings.'),
  });

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Job alerts</CardTitle>
            <p className="mt-0.5 text-2xs text-body">
              Alerts are evaluated when you open IntHub. There is no email or push delivery in this release.
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="flex items-start justify-between gap-3">
            <span>
              <span className="block text-xs text-ink">Notify me while IntHub is open</span>
              <span className="block text-2xs text-body">
                A count of new roles above your threshold appears on the dashboard.
              </span>
            </span>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="mt-1 size-4 rounded border-line"
            />
          </label>

          <div className="border-t border-line pt-3">
            <div className="flex items-center justify-between text-2xs">
              <label htmlFor="alert-threshold" className="text-ink">
                Alert from this match score
              </label>
              <span className="tabular text-body">{threshold}%</span>
            </div>
            <input
              id="alert-threshold"
              type="range"
              min={0}
              max={100}
              step={5}
              value={threshold}
              onChange={(event) => setThreshold(Number(event.target.value))}
              className="mt-1 w-full accent-[color:var(--primary-strong)]"
            />
          </div>

          <fieldset className="border-t border-line pt-3">
            <legend className="text-2xs font-medium text-ink">Work location</legend>
            <div className="mt-1 flex flex-wrap gap-3">
              {modes.map((mode) => (
                <label key={mode} className="inline-flex items-center gap-1.5 text-2xs text-body">
                  <input
                    type="checkbox"
                    checked={modesSelected.includes(mode)}
                    onChange={() =>
                      setModesSelected((current) =>
                        current.includes(mode) ? current.filter((item) => item !== mode) : [...current, mode],
                      )
                    }
                    className="size-3.5 rounded border-line"
                  />
                  {mode}
                </label>
              ))}
            </div>
          </fieldset>
        </CardContent>
        <CardFooter className="flex items-center justify-between gap-2">
          <p className="text-2xs text-body" role="status">
            {save.isPending ? 'Saving…' : status}
          </p>
          <Button variant="primary" onClick={() => save.mutate()} disabled={save.isPending}>
            Save alerts
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
