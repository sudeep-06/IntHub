import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<'working' | 'done' | 'error'>('working');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setState('error');
        setMessage(error.message);
      } else if (data.user?.email_confirmed_at) {
        setState('done');
      } else {
        setState('error');
        setMessage('This verification link is invalid or has expired.');
      }
    });
    return () => { active = false; };
  }, []);

  return (
    <Card className="w-full max-w-md">
      <CardHeader><CardTitle>Email verification</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {state === 'working' ? <p className="text-sm text-body">Verifying your email…</p> : null}
        {state === 'done' ? (
          <>
            <p className="text-sm text-body">Your email is verified. Welcome to IntHub.</p>
            <Button variant="primary" className="w-full" onClick={() => navigate('/dashboard', { replace: true })}>Go to dashboard</Button>
          </>
        ) : null}
        {state === 'error' ? (
          <>
            <p role="alert" className="text-sm text-danger">{message}</p>
            <p className="text-xs text-body">Links expire. <Link className="underline" to="/">Return to sign in</Link>.</p>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
