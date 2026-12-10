import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function PrivacyPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmed, setConfirmed] = useState('');
  const [error, setError] = useState('');

  const remove = useMutation({
    mutationFn: api.deleteAccount,
    onSuccess: async () => {
      queryClient.clear();
      navigate('/', { replace: true });
    },
    onError: () => setError('Could not delete the account. Try again.'),
  });

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Your data</CardTitle>
            <p className="mt-0.5 text-2xs text-body">
              Profile, skills, saved jobs, applications and your resume are stored on the IntHub server for your
              account only.
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-ink">Account: {user?.email}</p>
          <p className="text-2xs text-body">
            Sessions are protected with an httpOnly cookie. Passwords are hashed with scrypt and never stored in
            plain text. Job requests run from the server, so the job boards do not see your browser.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Export</CardTitle>
            <p className="mt-0.5 text-2xs text-body">Download one JSON file with your profile and records.</p>
          </div>
        </CardHeader>
        <CardContent>
          <Button asChild variant="secondary">
            <a href="/api/export" download="inthub-export.json">
              <Download aria-hidden="true" />
              Export my data
            </a>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Delete account</CardTitle>
            <p className="mt-0.5 text-2xs text-body">
              This removes the account and every record linked to it. It cannot be undone.
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <label className="block">
            <span className="text-2xs font-medium text-ink">
              Type DELETE to confirm
            </span>
            <input
              value={confirmed}
              onChange={(event) => setConfirmed(event.target.value)}
              className="mt-1 h-9 w-full max-w-xs rounded-md border border-line bg-card px-2.5 text-xs text-ink"
            />
          </label>
          {error ? <p className="text-2xs text-danger-fg">{error}</p> : null}
        </CardContent>
        <CardFooter>
          <Button
            variant="danger"
            disabled={confirmed !== 'DELETE' || remove.isPending}
            onClick={() => remove.mutate()}
          >
            <Trash2 aria-hidden="true" />
            Delete my account
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
