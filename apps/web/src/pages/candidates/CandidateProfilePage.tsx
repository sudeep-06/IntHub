import { useQuery } from '@tanstack/react-query';
import { Download, Mail } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { SkillChip } from '@/components/product/SkillChip';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/feedback/ErrorState';
import { api } from '@/lib/api';

interface CandidateView {
  id: string;
  name: string;
  headline?: string;
  designation?: string;
  location?: string;
  summary?: string;
  experienceYears?: number;
  email?: string;
  phone?: string;
  linkedin?: string;
  website?: string;
  hasPhoto?: boolean;
  skills?: Array<{ id: string; name: string; verified: boolean }>;
  education?: Array<{ id: string; school: string; degree: string; fieldOfStudy: string }>;
  experience?: Array<{ id: string; title: string; company: string }>;
  certifications?: Array<{ id: string; name: string; issuer: string }>;
}

export function CandidateProfilePage() {
  const { userId } = useParams();
  const id = userId ?? '';
  const profile = useQuery({
    queryKey: ['candidate', id],
    queryFn: () => api.candidateProfile(id),
    enabled: Boolean(id),
  });

  const c = profile.data?.candidate as unknown as CandidateView | undefined;

  return (
    <div className="pt-4">
      {profile.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : profile.isError || !c ? (
        <Card>
          <ErrorState message="This profile is not available to you." onRetry={() => void profile.refetch()} />
        </Card>
      ) : (
        <>
          <PageHeader
            title={c.name}
            description={[c.designation, c.headline, c.location].filter(Boolean).join(' · ') || 'Candidate profile'}
          />
          <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="space-y-3">
              {c.summary ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Summary</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-body">{c.summary}</p>
                  </CardContent>
                </Card>
              ) : null}

              {c.experience && c.experience.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Experience</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {c.experience.map((e) => (
                        <li key={e.id} className="text-sm text-ink">
                          {e.title} <span className="text-body">— {e.company}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}

              {c.education && c.education.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Education</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {c.education.map((e) => (
                        <li key={e.id} className="text-sm text-ink">
                          {e.degree ? `${e.degree} — ` : ''}
                          {e.school}
                          {e.fieldOfStudy ? <span className="text-body"> ({e.fieldOfStudy})</span> : null}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}
            </div>

            <div className="space-y-3">
              <Card>
                <CardHeader>
                  <CardTitle>Contact</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-body">
                  {c.hasPhoto ? (
                    <img src={`/api/v1/candidates/${c.id}/photo`} alt="" className="size-20 rounded-md border border-line object-cover" />
                  ) : null}
                  {c.email ? (
                    <p className="flex items-center gap-1.5">
                      <Mail aria-hidden="true" className="size-3.5" />
                      <a className="underline" href={`mailto:${c.email}`}>
                        {c.email}
                      </a>
                    </p>
                  ) : (
                    <p>Contact details are shared once an application exists.</p>
                  )}
                  {c.phone ? <p>{c.phone}</p> : null}
                  {c.linkedin ? (
                    <p>
                      <a className="underline" href={c.linkedin} target="_blank" rel="noopener noreferrer nofollow">
                        LinkedIn
                      </a>
                    </p>
                  ) : null}
                  {c.website ? (
                    <p>
                      <a className="underline" href={c.website} target="_blank" rel="noopener noreferrer nofollow">
                        Website
                      </a>
                    </p>
                  ) : null}
                  {c.experienceYears ? <p>{c.experienceYears} years of experience</p> : null}
                </CardContent>
              </Card>

              {c.skills && c.skills.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Skills</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-1">
                      {c.skills.map((s) => (
                        <SkillChip key={s.id} name={s.name} evidence={s.verified ? undefined : 'user'} />
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ) : null}

              {c.certifications && c.certifications.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Certifications</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-1 text-xs text-ink">
                      {c.certifications.map((cert) => (
                        <li key={cert.id}>
                          {cert.name}
                          {cert.issuer ? <span className="text-body"> — {cert.issuer}</span> : null}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 flex items-center gap-1.5 text-2xs text-body">
                      <Download aria-hidden="true" className="size-3.5" />
                      Resume files are downloadable from the applicant row when attached.
                    </p>
                    <Button variant="secondary" size="sm" className="mt-1" disabled>
                      Resume via application
                    </Button>
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
