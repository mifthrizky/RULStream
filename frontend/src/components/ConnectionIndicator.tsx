import { Clock, WifiOff } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import type { StreamConnectionState } from '@/lib/types';

interface ConnectionIndicatorProps {
  state: StreamConnectionState;
  staleSeconds: number | null;
}

/**
 * Quiet when connected (the live green dot sits inside RunSelect, keeping the header clean;
 * screen-reader status remains present). Expands into a prominent pill only on stale/disconnect.
 */
export function ConnectionIndicator({ state, staleSeconds }: ConnectionIndicatorProps) {
  const { t } = useI18n();

  if (state === 'disconnected') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-1.5 rounded-full bg-critical-bg px-2.5 py-1 text-[12px] font-bold text-critical"
      >
        <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t.connection.disconnected}</span>
      </div>
    );
  }

  if (staleSeconds !== null) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-1.5 rounded-full bg-warning-bg px-2.5 py-1 text-[12px] font-bold text-warning"
      >
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t.connection.stale(staleSeconds)}</span>
      </div>
    );
  }

  return (
    <span role="status" aria-live="polite" className="sr-only">
      {t.connection.connected}
    </span>
  );
}
