import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-[#15202E]/95 px-3.5 py-2 text-xs font-semibold text-amber-200 shadow-2xl backdrop-blur-md lg:bottom-4"
      role="status"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#F5B731]" />
      <span>Offline mode — cached app active</span>
    </div>
  );
}
