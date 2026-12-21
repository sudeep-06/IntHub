import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 10 characters and contain a letter and a number.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api.resetPassword(token, password);
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reset your password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Reset password</CardTitle>
      </CardHeader>
      {done ? (
        <CardContent className="space-y-3">
          <p className="text-sm text-body">Password updated. All previous sessions were signed out — sign in with your new password.</p>
          <Button variant="primary" className="w-full" onClick={() => navigate('/', { replace: true })}>
            Back to sign in
          </Button>
        </CardContent>
      ) : (
        <form onSubmit={submit}>
          <CardContent className="space-y-3">
            {!token ? (
              <p role="alert" className="text-sm text-danger">
                This reset link is missing its token. Request a new one from the sign-in page.
              </p>
            ) : null}
            <label className="block">
              <span className="text-2xs font-medium text-ink">New password</span>
              <Input type="password" autoComplete="new-password" value={password} minLength={10} required onChange={(e) => setPassword(e.target.value)} className="mt-1" />
            </label>
            <label className="block">
              <span className="text-2xs font-medium text-ink">Confirm password</span>
              <Input type="password" autoComplete="new-password" value={confirm} minLength={10} required onChange={(e) => setConfirm(e.target.value)} className="mt-1" />
            </label>
            {error ? (
              <p role="alert" className="text-xs text-danger">
                {error}
              </p>
            ) : null}
          </CardContent>
          <CardFooter className="flex items-center justify-between">
            <Link to="/" className="text-xs text-body underline">
              Back to sign in
            </Link>
            <Button type="submit" variant="primary" disabled={busy || !token}>
              {busy ? 'Resetting…' : 'Reset password'}
            </Button>
          </CardFooter>
        </form>
      )}
    </Card>
  );
}
