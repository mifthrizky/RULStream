import { useEffect, useState } from 'react';
import { ArrowRight, OctagonAlert, TriangleAlert, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useI18n } from '@/lib/i18n';
import type { Alert } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface AlertToastItem {
  toastId: string;
  alert: Alert;
  kind: 'new' | 'escalated';
  createdAtMs: number;
}

interface AlertToastStackProps {
  toasts: readonly AlertToastItem[];
  onDismiss: (toastId: string) => void;
}

const WARNING_DURATION_MS = 8000;
const CRITICAL_DURATION_MS = 14000;

function AlertToastCard({
  item,
  onDismiss,
}: {
  item: AlertToastItem;
  onDismiss: (toastId: string) => void;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [paused, setPaused] = useState(false);

  const isCritical = item.alert.level === 'CRITICAL';
  const durationMs = isCritical ? CRITICAL_DURATION_MS : WARNING_DURATION_MS;

  useEffect(() => {
    if (paused) {
      return;
    }
    const timer = window.setTimeout(() => {
      onDismiss(item.toastId);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [paused, durationMs, item.toastId, onDismiss]);

  const title = isCritical
    ? item.kind === 'escalated'
      ? t.notifications.escalatedCriticalTitle(item.alert.unit_id)
      : t.notifications.newCriticalTitle(item.alert.unit_id)
    : t.notifications.newWarningTitle(item.alert.unit_id);

  const actionHint = isCritical
    ? t.notifications.actionHintCritical
    : t.notifications.actionHintWarning;

  const handleOpenUnit = (): void => {
    onDismiss(item.toastId);
    navigate(`/units/${item.alert.unit_id}`);
  };

  return (
    <div
      role={isCritical ? 'alert' : 'status'}
      aria-live={isCritical ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={cn(
        'toast-enter pointer-events-auto relative overflow-hidden rounded-[16px] border bg-card shadow-[0_14px_32px_rgb(0_0_0/0.28)]',
        isCritical ? 'border-[var(--critical)]/55' : 'border-[var(--warning)]/55',
      )}
    >
      <div className="flex items-start gap-3 p-4">
        <span
          className={cn(
            'mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]',
            isCritical ? 'bg-critical-bg text-critical' : 'bg-warning-bg text-warning',
          )}
        >
          {isCritical ? (
            <OctagonAlert className="h-4.5 w-4.5" aria-hidden="true" />
          ) : (
            <TriangleAlert className="h-4.5 w-4.5" aria-hidden="true" />
          )}
        </span>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <p
              className={cn(
                'text-[13.5px] font-extrabold tracking-[-0.015em]',
                isCritical ? 'text-critical' : 'text-warning',
              )}
            >
              {title}
            </p>
            <button
              type="button"
              onClick={() => onDismiss(item.toastId)}
              aria-label={t.notifications.dismissAria}
              className="rounded-[8px] p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="text-[13.5px] font-bold text-foreground">
            {t.notifications.summaryLine(item.alert.latest_rul.toFixed(1), item.alert.last_cycle)}
          </p>
          <p className="text-[12.5px] leading-snug text-muted-foreground">{actionHint}</p>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleOpenUnit}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                isCritical
                  ? 'bg-critical-bg text-critical hover:bg-[var(--critical)]/25'
                  : 'bg-warning-bg text-warning hover:bg-[var(--warning)]/25',
              )}
            >
              {t.notifications.inspectUnitBtn(item.alert.unit_id)}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom countdown bar (pauses on hover) */}
      <div className="h-1 w-full bg-muted/70">
        <div
          className={cn(
            'toast-countdown h-full origin-left',
            isCritical ? 'bg-critical' : 'bg-warning',
          )}
          style={{
            animationDuration: `${durationMs}ms`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        />
      </div>
    </div>
  );
}

export function AlertToastStack({ toasts, onDismiss }: AlertToastStackProps) {
  const { t } = useI18n();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <aside
      aria-label={t.notifications.regionAria}
      className="pointer-events-none fixed top-[76px] right-4 z-50 flex w-[min(395px,calc(100vw-2rem))] flex-col gap-2.5 sm:right-6"
    >
      {toasts.map((item) => (
        <AlertToastCard key={item.toastId} item={item} onDismiss={onDismiss} />
      ))}
    </aside>
  );
}
