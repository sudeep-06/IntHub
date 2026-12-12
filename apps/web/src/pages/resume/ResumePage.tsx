import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileUp, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function ResumePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const resume = useQuery({ queryKey: ['resume'], queryFn: api.resume });
  const files = useQuery({ queryKey: ['resumes'], queryFn: api.resumes });
  const fileInput = useRef<HTMLInputElement>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [fileStatus, setFileStatus] = useState('');

  const uploadFile = useMutation({
    mutationFn: (file: File) => api.uploadResume(file),
    onSuccess: async () => {
      setFileStatus('Resume uploaded and processing.');
      await queryClient.invalidateQueries({ queryKey: ['resumes'] });
    },
    onError: () => setFileStatus('Upload failed. Use PDF/Word/text up to 5 MB.'),
  });

  const deleteFile = useMutation({
    mutationFn: (id: string) => api.deleteResume(id),
    onSuccess: async () => {
      setFileStatus('Resume deleted.');
      await queryClient.invalidateQueries({ queryKey: ['resumes'] });
    },
  });

  async function downloadFile(id: string) {
    try {
      const url = await api.resumeDownloadUrl(id);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      setFileStatus('Could not create a download link.');
    }
  }

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [bullets, setBullets] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (resume.data) {
      setTitle(resume.data.resume.title);
      setSummary(resume.data.resume.summary);
      setBullets(resume.data.resume.bullets);
    }
  }, [resume.data]);

  const save = useMutation({
    mutationFn: () => api.saveResume({ title, summary, bullets }),
    onSuccess: async () => {
      setStatus(`Saved ${new Date().toLocaleTimeString()}.`);
      await queryClient.invalidateQueries({ queryKey: ['resume'] });
    },
    onError: () => setStatus('Could not save. Keep the text under the limits.'),
  });

  const lines = bullets
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <>
      <ContextBar chips={['Your resume', resume.data?.resume.updatedAt ? `Saved ${new Date(resume.data.resume.updatedAt).toLocaleDateString()}` : 'Not saved yet']} />
      <div className="pt-4">
        <PageHeader
          title="Resume builder"
          description="Write the content here, then print the page. PDF export is not enabled in this release."
          actions={
            <Button variant="primary" onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save resume'}
            </Button>
          }
        />

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <CardTitle>Content</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="block">
                <span className="text-2xs font-medium text-ink">Resume title</span>
                <Input
                  className="mt-1"
                  placeholder="Frontend intern — 2026"
                  value={title}
                  maxLength={120}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Summary</span>
                <textarea
                  className="mt-1 min-h-20 w-full rounded-md border border-line bg-card px-2.5 py-2 text-xs text-ink"
                  placeholder="Two or three lines about what you build and what you want next."
                  value={summary}
                  maxLength={2000}
                  onChange={(event) => setSummary(event.target.value)}
                />
              </label>
              <label className="block">
                <span className="text-2xs font-medium text-ink">Experience and projects</span>
                <span className="ml-1 text-2xs text-body">One line per bullet</span>
                <textarea
                  className="mt-1 min-h-40 w-full rounded-md border border-line bg-card px-2.5 py-2 text-xs text-ink"
                  placeholder="- Built a React dashboard for a student club&#10;- Wrote tests for the checkout flow"
                  value={bullets}
                  maxLength={8000}
                  onChange={(event) => setBullets(event.target.value)}
                />
              </label>
            </CardContent>
            <CardFooter className="flex items-center justify-between gap-2">
              <p className="text-2xs text-body" role="status">
                {status || 'Text is stored on your account, not in this browser.'}
              </p>
              <Button variant="primary" onClick={() => save.mutate()} disabled={save.isPending}>
                Save resume
              </Button>
            </CardFooter>
          </Card>

          <Card className="bg-canvas">
            <CardHeader>
              <CardTitle>Preview</CardTitle>
            </CardHeader>
            <CardContent>
              <article className="mx-auto min-h-[520px] w-full max-w-[520px] rounded-sm border border-line bg-card p-6 shadow-sm">
                <h2 className="text-xl font-bold text-ink">{user?.name || 'Your name'}</h2>
                <p className="text-2xs text-body">{user?.headline || 'Your headline'}</p>
                <p className="text-2xs text-body">
                  {[user?.location, user?.email, user?.github, user?.linkedin, user?.website].filter(Boolean).join(' · ')}
                </p>
                {title ? <p className="mt-3 text-xs font-semibold text-ink">{title}</p> : null}
                {summary ? <p className="mt-2 text-2xs leading-relaxed text-body">{summary}</p> : null}
                {lines.length > 0 ? (
                  <>
                    <h3 className="mt-4 border-b border-line pb-1 text-2xs font-bold uppercase tracking-wide text-ink">
                      Experience and projects
                    </h3>
                    <ul className="mt-2 space-y-1">
                      {lines.map((line, index) => (
                        <li key={`${index}-${line.slice(0, 12)}`} className="flex gap-1.5 text-2xs text-body">
                          <span aria-hidden="true">•</span>
                          <span>{line.replace(/^[-•]\s*/, '')}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="mt-6 text-2xs text-faint">Add a few bullets and they appear here.</p>
                )}
              </article>
            </CardContent>
          </Card>
        </div>

        <Card className="mt-3">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Uploaded resume files</CardTitle>
            <div>
              <input
                ref={fileInput}
                type="file"
                accept=".pdf,.doc,.docx,.txt,application/pdf,text/plain"
                className="sr-only"
                aria-label="Upload resume file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) uploadFile.mutate(file);
                  event.target.value = '';
                }}
              />
              <Button variant="secondary" size="sm" onClick={() => fileInput.current?.click()} disabled={uploadFile.isPending}>
                <FileUp aria-hidden="true" className="size-3.5" />
                {uploadFile.isPending ? 'Uploading…' : 'Upload file'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {fileStatus ? <p className="text-2xs text-body" role="status">{fileStatus}</p> : null}
            {files.isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : files.isError ? (
              <p className="text-xs text-danger">Could not load uploaded files.</p>
            ) : (files.data?.resumes ?? []).filter((r) => r.hasFile).length === 0 ? (
              <p className="text-xs text-body">
                No uploaded files yet. Files are stored privately; recruiters you applied to can download them via expiring links.
              </p>
            ) : (
              <ul className="space-y-2">
                {(files.data?.resumes ?? []).filter((r) => r.hasFile).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2">
                    <span className="min-w-0 text-xs text-ink">
                      {r.fileName || 'Resume file'}
                      <span className="text-body"> · {(r.sizeBytes / 1024).toFixed(0)} KB · {r.processingStatus}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => void downloadFile(r.id)}>
                        <Download aria-hidden="true" className="size-3.5" />
                        Download
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${r.fileName}`} onClick={() => setDeleteId(r.id)}>
                        <Trash2 aria-hidden="true" className="size-3.5" />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(open) => { if (!open) setDeleteId(null); }}
        title="Delete this resume file?"
        description="The file is removed from private storage permanently."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => { if (deleteId) deleteFile.mutate(deleteId); }}
      />
    </>
  );
}
