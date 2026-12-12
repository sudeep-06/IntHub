import { ArrowRight, BriefcaseBusiness, CheckCircle2, Gauge } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const proofs = [
  {
    title: 'Live listings, one feed',
    body: 'Roles from Remotive and Arbeitnow, fetched by the server and ranked for you.',
    icon: BriefcaseBusiness,
  },
  {
    title: 'A match score you can read',
    body: 'Each score lists the skills that matched and the ones that did not.',
    icon: Gauge,
  },
  {
    title: 'One place to apply and follow up',
    body: 'Save a role, move it through your tracker, keep your resume beside it.',
    icon: CheckCircle2,
  },
];

export function WelcomePage() {
  const { user, loading, signIn, signUp, signInDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  if (!loading && user) return <Navigate to={from} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const result = await api.forgotPassword(email);
        setNotice(result.message);
        return;
      }
      if (mode === 'signup') {
        await signUp(name, email, password);
      } else {
        await signIn(email, password);
      }
      navigate(from, { replace: true });
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function startDemo() {
    setError('');
    setBusy(true);
    try {
      await signInDemo();
      navigate('/dashboard', { replace: true });
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not start the demo session. Try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid overflow-hidden rounded-xl border border-line bg-card shadow-elevated md:grid-cols-[48fr_52fr]">
      <div className="p-6 md:p-8">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="grid size-6 place-items-center rounded-md bg-primary-strong text-2xs font-bold text-white">
            IH
          </span>
          <span className="text-sm font-semibold text-ink">IntHub</span>
        </div>

        <h1 className="mt-6 text-2xl font-bold text-ink">
          {mode === 'signin' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : 'Reset your password'}
        </h1>
        <p className="mt-1 max-w-sm text-xs text-body">
          Internships and early-career roles, a readable match score, and every application in one place.
        </p>

        <div role="tablist" aria-label="Account access" className="mt-5 flex gap-1 border-b border-line">
          {(['signin', 'signup'] as const).map((value) => (
            <button
              key={value}
              role="tab"
              aria-selected={mode === value}
              onClick={() => {
                setMode(value);
                setError('');
              }}
              className={
                mode === value
                  ? 'border-b-2 border-primary px-2.5 py-2 text-xs font-semibold text-ink'
                  : 'border-b-2 border-transparent px-2.5 py-2 text-xs text-body hover:text-ink'
              }
            >
              {value === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
          {mode === 'signup' ? (
            <label className="block">
              <span className="text-2xs font-medium text-ink">Full name</span>
              <Input
                className="mt-1"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                required
              />
            </label>
          ) : null}

          <label className="block">
            <span className="text-2xs font-medium text-ink">Email address</span>
            <Input
              className="mt-1"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>

          {mode !== 'forgot' ? (
            <label className="block">
              <span className="text-2xs font-medium text-ink">Password</span>
              <Input
                className="mt-1"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                minLength={10}
                required
              />
              <span className="mt-1 block text-2xs text-body">
                {mode === 'signup' ? 'At least 10 characters, with a letter and a number.' : 'Use the password you signed up with.'}
              </span>
            </label>
          ) : (
            <p className="text-xs text-body">Enter your account email and we will send a reset link (valid for 1 hour).</p>
          )}

          {notice ? (
            <p role="status" className="rounded-md border border-line bg-canvas px-2.5 py-2 text-2xs text-body">
              {notice}
            </p>
          ) : null}

          {mode === 'signin' ? (
            <p className="text-right">
              <button
                type="button"
                className="text-2xs font-medium text-primary-strong underline"
                onClick={() => { setMode('forgot'); setError(''); setNotice(''); }}
              >
                Forgot password?
              </button>
            </p>
          ) : null}
          {mode === 'forgot' ? (
            <p className="text-right">
              <button
                type="button"
                className="text-2xs font-medium text-primary-strong underline"
                onClick={() => { setMode('signin'); setError(''); setNotice(''); }}
              >
                Back to sign in
              </button>
            </p>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-md border border-line bg-danger px-2.5 py-2 text-2xs text-danger-fg">
              {error}
            </p>
          ) : null}

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
            {busy ? 'Working…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
            <ArrowRight aria-hidden="true" />
          </Button>
        </form>

        <div className="my-4 flex items-center gap-2 text-2xs text-faint">
          <span className="h-px flex-1 bg-line" />
          or
          <span className="h-px flex-1 bg-line" />
        </div>

        <Button variant="secondary" size="lg" className="w-full" onClick={startDemo} disabled={busy}>
          Try the demo account
        </Button>
        <p className="mt-2 text-2xs text-body">
          The demo account has six skills and keeps its own saved jobs and applications, separate from yours.
        </p>
      </div>

      <div className="border-t border-line bg-warm p-6 md:border-l md:border-t-0 md:p-8">
        <h2 className="text-lg font-semibold text-ink">
          Find the role.
          <br />
          Show why it fits.
        </h2>

        <ul className="mt-5 space-y-4">
          {proofs.map(({ title, body, icon: Icon }) => (
            <li key={title} className="flex gap-2.5">
              <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-body" />
              <div>
                <p className="text-xs font-semibold text-ink">{title}</p>
                <p className="text-2xs text-body">{body}</p>
              </div>
            </li>
          ))}
        </ul>

        <p className="mt-6 text-2xs text-body">
          Listings come from Remotive and Arbeitnow and link back to the source. Dates and pay are shown only
          when the source states them.
        </p>
      </div>
    </div>
  );
}
