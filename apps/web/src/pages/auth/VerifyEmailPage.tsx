import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [state, setState] = useState<'working' | 'done' | 'error'>('working');
  const [message, setMessage] = useState('');
  const token = params.get('token') ?? '';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!token) {
        setState('error');
        setMessage('This verification link is missing its token.');
        return;
      }
      try {
        await api.verifyEmail(token);
        if (!cancelled) setState('done');
      } catch (cause) {
        if (!cancelled) {
          setState('error');
          setMessage(cause instanceof Error ? cause.message : 'Verification failed.');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Email verification</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {state === 'working' ? <p className="text-sm text-body">Verifying your email…</p> : null}
        {state === 'done' ? (
          <>
            <p className="text-sm text-body">Your email is verified. Welcome to IntHub.</p>
            <Button variant="primary" className="w-full" onClick={() => navigate('/dashboard', { replace: true })}>
              Go to dashboard
            </Button>
          </>
        ) : null}
        {state === 'error' ? (
          <>
            <p role="alert" className="text-sm text-danger">
              {message}
            </p>
            <p className="text-xs text-body">
              Links expire after 24 hours.{' '}
              <Link className="underline" to="/">
                Sign in to request a new link
              </Link>
              .
            </p>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
