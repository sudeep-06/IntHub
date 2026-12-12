import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Building2, ImageUp, MailPlus, Plus, ShieldCheck } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api, type Company } from '@/lib/api';
import { useAuth } from '@/lib/auth';

function CompanyRow({ company }: { company: Company }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const logoInput = useRef<HTMLInputElement>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [lastToken, setLastToken] = useState<string | null>(null);

  const invitations = useQuery({
    queryKey: ['invitations', company.id],
    queryFn: () => api.companyInvitations(company.id),
  });
  const members = useQuery({
    queryKey: ['members', company.id],
    queryFn: () => api.companyMembers(company.id),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['companies'] });
    await queryClient.invalidateQueries({ queryKey: ['invitations', company.id] });
    await queryClient.invalidateQueries({ queryKey: ['members', company.id] });
  };

  const onError = (cause: unknown) =>
    toast({ title: cause instanceof Error ? cause.message : 'Operation failed', tone: 'error' });

  const requestVerification = useMutation({
    mutationFn: () => api.requestCompanyVerification(company.id),
    onSuccess: async () => { toast({ title: 'Verification requested', tone: 'success' }); await invalidate(); },
    onError,
  });
  const uploadLogo = useMutation({
    mutationFn: (file: File) => api.uploadCompanyLogo(company.id, file),
    onSuccess: async () => { toast({ title: 'Logo updated', tone: 'success' }); await invalidate(); },
    onError,
  });
  const invite = useMutation({
    mutationFn: () => api.inviteToCompany(company.id, { email: inviteEmail.trim(), role: 'recruiter' }),
    onSuccess: async (result) => {
      setLastToken(result.inviteToken);
      setInviteEmail('');
      toast({ title: 'Invitation created', tone: 'success' });
      await invalidate();
    },
    onError,
  });
  const revoke = useMutation({
    mutationFn: (invitationId: string) => api.revokeInvitation(company.id, invitationId),
    onSuccess: async () => { toast({ title: 'Invitation revoked', tone: 'success' }); await invalidate(); },
    onError,
  });

  const canManage = company.membershipRole === 'owner' || company.membershipRole === 'admin';

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-2">
        {company.hasLogo ? (
          <img src={api.companyLogoUrl(company.id)} alt="" className="size-9 rounded-md border border-line object-contain" />
        ) : (
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-md bg-primary-subtle text-2xs font-semibold text-primary-strong">
            {company.name.slice(0, 2).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink">
            <Link className="hover:underline" to={`/companies/${company.id}`}>
              {company.name}
            </Link>{' '}
            {company.verificationStatus === 'verified' ? (
              <span className="inline-flex items-center gap-1 text-2xs font-medium text-verified-fg">
                <BadgeCheck aria-hidden="true" className="size-3.5" /> Verified
              </span>
            ) : null}
          </p>
          <p className="text-xs text-body">
            {company.slug}
            {company.membershipRole ? ` · ${company.membershipRole}` : ''}
            {company.headquarters ? ` · HQ ${company.headquarters}` : company.location ? ` · ${company.location}` : ''}
            {' · '}
            <span className="capitalize">{company.verificationStatus ?? 'unverified'}</span>
          </p>
        </div>
      </div>
      {company.description ? <p className="mt-1 text-xs text-body">{company.description}</p> : null}

      {canManage ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {company.verificationStatus !== 'verified' && company.verificationStatus !== 'pending' ? (
            <Button variant="secondary" size="sm" onClick={() => requestVerification.mutate()} disabled={requestVerification.isPending}>
              <ShieldCheck aria-hidden="true" className="size-3.5" />
              Request verification
            </Button>
          ) : null}
          <input
            ref={logoInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/svg+xml"
            className="sr-only"
            aria-label={`Upload logo for ${company.name}`}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) uploadLogo.mutate(file);
              event.target.value = '';
            }}
          />
          <Button variant="secondary" size="sm" onClick={() => logoInput.current?.click()} disabled={uploadLogo.isPending}>
            <ImageUp aria-hidden="true" className="size-3.5" />
            Logo
          </Button>
        </div>
      ) : null}

      {canManage ? (
        <div className="mt-3 space-y-2">
          <p className="text-2xs font-medium text-body">
            Members ({members.data?.members.length ?? '…'})
            {invitations.data ? ` · ${invitations.data.invitations.filter((i) => i.status === 'pending').length} pending invites` : ''}
          </p>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); if (inviteEmail.trim()) invite.mutate(); }}
          >
            <Input
              aria-label="Invite email"
              placeholder="recruiter@company.com"
              type="email"
              value={inviteEmail}
              maxLength={200}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="min-w-48 flex-1"
            />
            <Button type="submit" variant="secondary" size="sm" disabled={invite.isPending}>
              <MailPlus aria-hidden="true" className="size-3.5" />
              Invite recruiter
            </Button>
          </form>
          {lastToken ? (
            <p className="rounded-md border border-line bg-canvas px-2.5 py-2 text-2xs text-body" role="status">
              Share this one-time invite link token with the invitee (email delivery arrives with the email provider):{' '}
              <span className="break-all font-mono text-ink">{lastToken}</span>
            </p>
          ) : null}
          {(invitations.data?.invitations ?? []).filter((i) => i.status === 'pending').length > 0 ? (
            <ul className="space-y-1">
              {invitations.data!.invitations
                .filter((i) => i.status === 'pending')
                .map((inv) => (
                  <li key={inv.id} className="flex items-center justify-between text-2xs text-body">
                    <span>{inv.email} · expires {new Date(inv.expiresAt).toLocaleDateString()}</span>
                    <Button variant="ghost" size="sm" onClick={() => revoke.mutate(inv.id)} disabled={revoke.isPending}>
                      Revoke
                    </Button>
                  </li>
                ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function CompanyPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [industry, setIndustry] = useState('');
  const [headquarters, setHeadquarters] = useState('');
  const [error, setError] = useState('');
  const [inviteToken, setInviteToken] = useState('');

  const companies = useQuery({ queryKey: ['companies'], queryFn: api.companies });

  const create = useMutation({
    mutationFn: () =>
      api.createCompany({
        name: name.trim(),
        website: website.trim() || undefined,
        industry: industry.trim() || undefined,
        headquarters: headquarters.trim() || undefined,
      }),
    onSuccess: async () => {
      setName('');
      setWebsite('');
      setIndustry('');
      setHeadquarters('');
      setError('');
      toast({ title: 'Company created', tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['companies'] });
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Could not create the company.'),
  });

  const accept = useMutation({
    mutationFn: () => api.acceptInvitation(inviteToken.trim()),
    onSuccess: async () => {
      setInviteToken('');
      toast({ title: 'Welcome to the company', tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['companies'] });
    },
    onError: (cause) =>
      toast({ title: cause instanceof Error ? cause.message : 'Could not accept invitation', tone: 'error' }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter a company name.');
      return;
    }
    create.mutate();
  }

  const items = companies.data?.companies ?? [];

  return (
    <div className="pt-4">
      <PageHeader
        title="Company workspace"
        description={
          user?.role === 'admin'
            ? 'Companies you administer or belong to.'
            : 'Companies you recruit for. You become the owner of each company you create.'
        }
      />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Your companies</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {companies.isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : companies.isError ? (
              <p className="text-sm text-danger">Could not load companies. Try again shortly.</p>
            ) : items.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No company yet"
                description="Create your first company to start posting jobs and reviewing applications."
              />
            ) : (
              <ul className="divide-y divide-line">
                {items.map((company) => (
                  <CompanyRow key={company.id} company={company} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle>Create company</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={submit} className="space-y-3">
                <label className="block text-xs font-medium text-ink">
                  Company name
                  <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={160} className="mt-1" />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Website <span className="text-body">(optional)</span>
                  <Input value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={300} className="mt-1" />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Industry <span className="text-body">(optional)</span>
                  <Input value={industry} onChange={(e) => setIndustry(e.target.value)} maxLength={120} className="mt-1" />
                </label>
                <label className="block text-xs font-medium text-ink">
                  Headquarters <span className="text-body">(optional)</span>
                  <Input value={headquarters} onChange={(e) => setHeadquarters(e.target.value)} maxLength={200} className="mt-1" />
                </label>
                {error ? (
                  <p role="alert" className="text-xs text-danger">
                    {error}
                  </p>
                ) : null}
                <Button type="submit" disabled={create.isPending} className="w-full">
                  <Plus aria-hidden="true" className="size-4" />
                  Create company
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Accept an invitation</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-2"
                onSubmit={(e) => { e.preventDefault(); if (inviteToken.trim()) accept.mutate(); }}
              >
                <label className="block text-xs font-medium text-ink">
                  Invite token
                  <Input value={inviteToken} onChange={(e) => setInviteToken(e.target.value)} placeholder="Paste the token from your invitation" className="mt-1 font-mono" />
                </label>
                <Button type="submit" variant="secondary" size="sm" disabled={accept.isPending}>
                  Accept invitation
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
