import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div role="status" className="border-b border-warning bg-warning px-4 py-2 text-xs text-warning-fg md:px-6">
      <p className="mx-auto flex max-w-shell items-center gap-2">
        <WifiOff aria-hidden="true" className="size-4" />
        <span>You are offline. Your account is on the server, so saving changes and new listings need a connection.</span>
      </p>
    </div>
  );
}
