import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { ContextBar } from '@/components/layout/ContextBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, relativeTime } from '@/lib/api';
import { cn } from '@/lib/cn';

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.notifications(),
    refetchInterval: 30_000,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markRead = useMutation({ mutationFn: (id: string) => api.markNotificationRead(id), onSuccess: invalidate });
  const markAll = useMutation({ mutationFn: () => api.markAllNotificationsRead(), onSuccess: invalidate });

  const items = notifications.data?.notifications ?? [];

  return (
    <>
      <ContextBar
        chips={['Notifications', `${notifications.data?.unreadCount ?? 0} unread`]}
      >
        <Button variant="secondary" size="sm" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
          Mark all read
        </Button>
      </ContextBar>
      <div className="pt-4">
        <PageHeader
          title="Notifications"
          description="Application and marketplace events delivered in-app. Email copies are sent when an email provider is configured."
        />

        <Card>
          <CardHeader>
            <CardTitle>All notifications</CardTitle>
          </CardHeader>
          <CardContent>
            {notifications.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : notifications.isError ? (
              <ErrorState
                message={notifications.error instanceof Error ? notifications.error.message : 'Could not load notifications.'}
                onRetry={() => void notifications.refetch()}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon={Bell}
                title="No notifications yet"
                description="Application updates and new applicants will appear here."
              />
            ) : (
              <ul className="divide-y divide-line">
                {items.map((n) => (
                  <li key={n.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className={cn('text-sm text-ink', n.readAt ? 'font-normal' : 'font-semibold')}>
                        {n.title}
                        {!n.readAt ? <span className="ml-2 rounded-full bg-primary px-1.5 py-0.5 text-2xs text-white">new</span> : null}
                      </p>
                      {n.body ? <p className="text-2xs text-body">{n.body}</p> : null}
                      <p className="text-2xs text-faint">
                        {n.type} · {relativeTime(n.createdAt)}
                      </p>
                    </div>
                    {n.relatedJobId ? (
                      <Button asChild variant="secondary" size="sm">
                        <Link to={`/jobs/${encodeURIComponent(n.relatedJobId)}`}>View job</Link>
                      </Button>
                    ) : null}
                    {!n.readAt ? (
                      <Button variant="ghost" size="sm" onClick={() => markRead.mutate(n.id)} disabled={markRead.isPending}>
                        Mark read
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
