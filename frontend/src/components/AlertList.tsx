import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router';
import { StatusPill } from '@/components/StatusPill';
import { useI18n } from '@/lib/i18n';
import type { Alert, AlertLevel } from '@/lib/types';
import { cn } from '@/lib/utils';

interface AlertListProps {
  alerts: Alert[];
  dimmed: boolean;
}

export function AlertList({ alerts, dimmed }: AlertListProps) {
  const { t } = useI18n();
  const prevAlertsRef = useRef<Map<number, AlertLevel>>(new Map());
  const initializedRef = useRef(false);
  const liveRegionRef = useRef<HTMLParagraphElement | null>(null);

  const sortedAlerts = useMemo(() => {
    return [...alerts].sort((a, b) => {
      if (a.level !== b.level) {
        return a.level === 'CRITICAL' ? -1 : 1;
      }
      return Date.parse(b.updated_at) - Date.parse(a.updated_at);
    });
  }, [alerts]);

  useEffect(() => {
    const prev = prevAlertsRef.current;

    if (!initializedRef.current) {
      for (const a of alerts) {
        prev.set(a.id, a.level);
      }
      initializedRef.current = true;
      return;
    }

    const messages: string[] = [];
    for (const a of alerts) {
      const oldLevel = prev.get(a.id);
      if (oldLevel === undefined) {
        messages.push(t.alertList.newAlertAnnounce(a.unit_id, a.level));
      } else if (oldLevel === 'WARNING' && a.level === 'CRITICAL') {
        messages.push(t.alertList.escalatedAlertAnnounce(a.unit_id));
      }
      prev.set(a.id, a.level);
    }

    if (messages.length > 0 && liveRegionRef.current) {
      liveRegionRef.current.textContent = messages.join('. ');
    }
  }, [alerts, t.alertList]);

  return (
    <section
      aria-label={t.alertList.sectionAria}
      className={cn(
        'surface-card flex flex-col gap-4 p-5 transition-opacity duration-150',
        dimmed && 'opacity-65',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15.5px] font-extrabold tracking-[-0.02em] text-foreground">
          {t.alertList.title}
        </h2>
        <span className="text-[12.5px] font-semibold text-muted-foreground">
          {t.alertList.highestLevel}
        </span>
      </div>

      <p ref={liveRegionRef} className="sr-only" aria-live="polite" />

      {sortedAlerts.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-border px-4 py-10 text-center text-[13.5px] text-muted-foreground">
          {t.alertList.empty}
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {sortedAlerts.map((alert) => (
            <li key={alert.id} className="py-3 first:pt-0 last:pb-0">
              <Link
                to={`/units/${alert.unit_id}`}
                className="group block rounded-[11px] p-1.5 -m-1.5 transition-colors duration-150 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <StatusPill status={alert.level} />
                    <span className="font-bold text-foreground group-hover:text-primary">
                      Unit {alert.unit_id}
                    </span>
                  </div>
                  <span className="font-bold text-foreground">
                    {alert.latest_rul.toFixed(1)} cycle
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted-foreground">
                  <span>
                    Cycle {alert.first_cycle}–{alert.last_cycle}
                  </span>
                  <span>{t.alertList.rulAtOpen(alert.rul_at_open.toFixed(1))}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
