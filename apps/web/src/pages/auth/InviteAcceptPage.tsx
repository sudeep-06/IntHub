import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function InviteAcceptPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const token = params.get('token') ?? '';
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function accept() {
    setError('');
    setBusy(true);
    try {
      await api.acceptInvitation(token);
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not accept this invitation.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Company invitation</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!token ? (
          <p role="alert" className="text-sm text-danger">
            This invitation link is missing its token.
          </p>
        ) : done ? (
          <>
            <p className="text-sm text-body">You now belong to the company. Head to your company workspace to start recruiting.</p>
            <Button variant="primary" className="w-full" onClick={() => navigate('/company', { replace: true })}>
              Open company workspace
            </Button>
          </>
        ) : !user ? (
          <>
            <p className="text-sm text-body">
              Sign in (or create an account) with the email this invitation was sent to, then reopen this link.
            </p>
            <Button variant="primary" className="w-full" onClick={() => navigate('/', { replace: false })}>
              Go to sign in
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-body">Accept this invitation to join the company as a recruiter?</p>
            {error ? (
              <p role="alert" className="text-xs text-danger">
                {error}
              </p>
            ) : null}
            <Button variant="primary" className="w-full" onClick={() => void accept()} disabled={busy}>
              {busy ? 'Accepting…' : 'Accept invitation'}
            </Button>
            <p className="text-xs text-body">
              Signed in as {user.email}.{' '}
              <Link className="underline" to="/">
                Use a different account
              </Link>
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
