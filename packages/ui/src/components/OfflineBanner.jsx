import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus.js';

/** Thin bar on top of every page while the device is offline. */
export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-ink px-4 py-2 text-sm font-semibold text-cream-50 shadow-lg">
      <WifiOff className="size-4 text-gold-300" aria-hidden />
      إنت مش متصل بالإنترنت — هنكمل أول ما النت يرجع
    </div>
  );
}
