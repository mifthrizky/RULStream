import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  OctagonAlert,
  TriangleAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import type { Alert, AlertLevel } from '@/lib/types';
import { cn } from '@/lib/utils';

interface NotificationMenuProps {
  alerts: readonly Alert[];
  readAlertLevels: Readonly<Record<string, AlertLevel>>;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onMarkRead: (alert: Alert) => void;
  onMarkAllRead: () => void;
}

export function alertReadKey(alert: Alert): string {
  return `${alert.run_id}:${alert.id}`;
}

function formatAlertTime(iso: string, locale: 'id' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function NotificationMenu({
  alerts,
  readAlertLevels,
  soundEnabled,
  onToggleSound,
  onMarkRead,
  onMarkAllRead,
}: NotificationMenuProps) {
  const { locale, t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const sortedAlerts = useMemo(() => {
    return [...alerts].sort((a, b) => {
      if (a.level !== b.level) {
        return a.level === 'CRITICAL' ? -1 : 1;
      }
      return Date.parse(b.updated_at) - Date.parse(a.updated_at);
    });
  }, [alerts]);

  const unreadAlerts = useMemo(
    () => sortedAlerts.filter((a) => readAlertLevels[alertReadKey(a)] !== a.level),
    [sortedAlerts, readAlertLevels],
  );

  const unreadCount = unreadAlerts.length;
  const hasUnreadCritical = unreadAlerts.some((a) => a.level === 'CRITICAL');

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (evt: PointerEvent): void => {
      if (containerRef.current && !containerRef.current.contains(evt.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (evt: KeyboardEvent): void => {
      if (evt.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelectAlert = (alert: Alert): void => {
    onMarkRead(alert);
    setOpen(false);
    navigate(`/units/${alert.unit_id}`);
  };

  const handleViewAll = (): void => {
    setOpen(false);
    navigate('/ringkasan');
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t.header.notificationBellAria(unreadCount)}
        title={t.header.notificationBellTitle}
        className={cn('relative rounded-full text-muted-foreground hover:text-foreground', open && 'bg-muted text-foreground')}
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className={cn(
              'absolute top-0.5 right-0.5 inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[9.5px] leading-none font-extrabold text-white ring-2 ring-background',
              hasUnreadCritical ? 'bg-critical' : 'bg-warning',
            )}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label={t.notifications.popoverAria}
          className="toast-enter absolute top-[calc(100%+10px)] right-0 z-50 w-[min(370px,calc(100vw-1.5rem))] rounded-[16px] border border-border bg-popover text-popover-foreground shadow-[0_18px_42px_rgb(0_0_0/0.35)]"
        >
          {/* Top caret arrow aligned to the bell trigger */}
          <span
            aria-hidden="true"
            className="absolute -top-[6px] right-[13px] h-3 w-3 rotate-45 border-t border-l border-border bg-popover"
          />

          {/* Popover Header */}
          <div className="relative flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[14.5px] font-extrabold tracking-[-0.02em] text-foreground">
                {t.notifications.popoverTitle}
              </h2>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[11.5px] font-bold text-muted-foreground">
                {sortedAlerts.length}
              </span>
            </div>

            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={t.notifications.soundToggleAria(soundEnabled)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                soundEnabled
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{soundEnabled ? t.notifications.soundOn : t.notifications.soundOff}</span>
            </button>
          </div>

          {/* Notification Items List */}
          {sortedAlerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-5 py-9 text-center">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Bell className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <p className="text-[13px] text-muted-foreground">{t.notifications.popoverEmpty}</p>
            </div>
          ) : (
            <ul className="max-h-[340px] divide-y divide-border overflow-y-auto">
              {sortedAlerts.map((alert) => {
                const isCritical = alert.level === 'CRITICAL';
                const isUnread = readAlertLevels[alertReadKey(alert)] !== alert.level;
                const timeLabel = formatAlertTime(alert.updated_at, locale);

                return (
                  <li key={alert.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectAlert(alert)}
                      className={cn(
                        'group flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/70 focus-visible:bg-muted focus-visible:outline-none cursor-pointer',
                        isUnread && 'bg-muted/35',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]',
                          isCritical
                            ? 'bg-critical-bg text-critical'
                            : 'bg-warning-bg text-warning',
                        )}
                      >
                        {isCritical ? (
                          <OctagonAlert className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <TriangleAlert className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1 border-l border-border/80 pl-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="flex items-center gap-1.5 truncate text-[13px] font-extrabold text-foreground">
                            <span className={isCritical ? 'text-critical' : 'text-warning'}>
                              {alert.level}
                            </span>
                            <span>Unit {alert.unit_id}</span>
                          </p>
                          {isUnread && (
                            <span
                              aria-hidden="true"
                              className={cn(
                                'h-2 w-2 shrink-0 rounded-full',
                                isCritical ? 'bg-critical' : 'bg-warning',
                              )}
                            />
                          )}
                        </div>

                        <p className="mt-0.5 text-[12.5px] font-semibold text-foreground/85">
                          {t.notifications.summaryLine(
                            alert.latest_rul.toFixed(1),
                            alert.last_cycle,
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                          {isCritical
                            ? t.notifications.actionHintCritical
                            : t.notifications.actionHintWarning}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground/80">
                          Cycle {alert.first_cycle}–{alert.last_cycle}
                          {timeLabel ? ` (${timeLabel})` : ''}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Popover Footer */}
          {sortedAlerts.length > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-[12px]">
              <button
                type="button"
                onClick={onMarkAllRead}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-1 font-semibold text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-45 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t.notifications.markAllRead}
              </button>

              <button
                type="button"
                onClick={handleViewAll}
                className="inline-flex items-center gap-1 font-bold text-primary transition-colors hover:underline cursor-pointer"
              >
                {t.notifications.viewAllSummary}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
