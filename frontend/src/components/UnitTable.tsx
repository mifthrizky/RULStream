import { useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import { StatusPill } from '@/components/StatusPill';
import { useI18n } from '@/lib/i18n';
import type { Status, UnitSummary } from '@/lib/types';
import { RUL_MODEL_LIMIT } from '@/lib/types';
import { cn } from '@/lib/utils';

export type UnitStatusFilter = 'ALL' | Status;

interface UnitTableProps {
  units: UnitSummary[];
  statusFilter: UnitStatusFilter;
  onChangeStatusFilter: (filter: UnitStatusFilter) => void;
  dimmed: boolean;
}

const SEVERITY_ORDER: Record<Status, number> = {
  CRITICAL: 0,
  WARNING: 1,
  NORMAL: 2,
  WARMING_UP: 3,
};

function meterColorClass(status: Status): string {
  switch (status) {
    case 'CRITICAL':
      return 'bg-critical';
    case 'WARNING':
      return 'bg-warning';
    case 'NORMAL':
      return 'bg-normal';
    case 'WARMING_UP':
      return 'bg-muted-foreground';
  }
}

export function UnitTable({
  units,
  statusFilter,
  onChangeStatusFilter,
  dimmed,
}: UnitTableProps) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const prevStatusRef = useRef<Map<number, Status>>(new Map());
  const rowRefs = useRef<Map<number, HTMLElement>>(new Map());

  const filterOptions: ReadonlyArray<{ value: UnitStatusFilter; label: string }> = [
    { value: 'ALL', label: t.unitTable.filterAll },
    { value: 'CRITICAL', label: 'Critical' },
    { value: 'WARNING', label: 'Warning' },
    { value: 'NORMAL', label: 'Normal' },
    { value: 'WARMING_UP', label: 'Warming up' },
  ];

  useEffect(() => {
    const prev = prevStatusRef.current;
    const changedNodes: HTMLElement[] = [];

    for (const unit of units) {
      const oldStatus = prev.get(unit.unit_id);
      if (oldStatus !== undefined && oldStatus !== unit.status) {
        const node = rowRefs.current.get(unit.unit_id);
        if (node) {
          node.classList.remove('row-status-changed');
          void node.offsetWidth;
          node.classList.add('row-status-changed');
          changedNodes.push(node);
        }
      }
      prev.set(unit.unit_id, unit.status);
    }

    if (changedNodes.length > 0) {
      const timer = setTimeout(() => {
        for (const node of changedNodes) {
          node.classList.remove('row-status-changed');
        }
      }, 220);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [units]);

  const sortedUnits = useMemo(() => {
    const filtered =
      statusFilter === 'ALL' ? units : units.filter((u) => u.status === statusFilter);

    return [...filtered].sort((a, b) => {
      const diff = SEVERITY_ORDER[a.status] - SEVERITY_ORDER[b.status];
      if (diff !== 0) {
        return diff;
      }
      return a.unit_id - b.unit_id;
    });
  }, [units, statusFilter]);

  return (
    <section
      aria-label={t.unitTable.sectionAria}
      className={cn(
        'surface-card flex flex-col gap-4 p-5 transition-opacity duration-150',
        dimmed && 'opacity-65',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[15.5px] font-extrabold tracking-[-0.02em] text-foreground">
            {t.unitTable.title}
          </h2>
          <span className="text-[12.5px] text-muted-foreground">
            {t.unitTable.showingOf(sortedUnits.length, units.length)}
          </span>
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-[11px] bg-muted p-1"
          role="group"
          aria-label={t.unitTable.filterAria}
        >
          {filterOptions.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeStatusFilter(opt.value)}
                className={cn(
                  'rounded-[8px] px-2.5 py-1 text-[12.5px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                  active
                    ? 'bg-card text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop & Tablet Table (>= 768px) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border text-[12.5px] font-semibold text-muted-foreground">
              <th className="py-2.5 pr-3">{t.unitTable.colUnit}</th>
              <th className="px-3 py-2.5">{t.unitTable.colStatus}</th>
              <th className="px-3 py-2.5 text-right">{t.unitTable.colRul}</th>
              <th className="w-36 px-3 py-2.5">{t.unitTable.colMeter}</th>
              <th className="py-2.5 pl-3 text-right">{t.unitTable.colCycle}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sortedUnits.map((unit) => {
              const isWarming = unit.status === 'WARMING_UP' || unit.rul_pred === null;
              const ratio =
                !isWarming && unit.rul_pred !== null
                  ? Math.min(1, Math.max(0, unit.rul_pred / RUL_MODEL_LIMIT))
                  : 0;

              return (
                <tr
                  key={unit.unit_id}
                  ref={(el) => {
                    if (el) {
                      rowRefs.current.set(unit.unit_id, el);
                    } else {
                      rowRefs.current.delete(unit.unit_id);
                    }
                  }}
                  onClick={() => navigate(`/units/${unit.unit_id}`)}
                  className="cursor-pointer transition-colors duration-150 hover:bg-muted/70"
                >
                  <td className="py-3 pr-3 font-bold text-foreground">
                    <Link
                      to={`/units/${unit.unit_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-[6px] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Unit {unit.unit_id}
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <StatusPill status={unit.status} />
                  </td>
                  <td className="px-3 py-3 text-right font-bold text-foreground">
                    {isWarming ? '—' : `${unit.rul_pred?.toFixed(1)}`}
                  </td>
                  <td className="px-3 py-3">
                    {isWarming ? (
                      <span className="text-[12.5px] text-muted-foreground">
                        {t.unitTable.warmingUpCycle(unit.cycle)}
                      </span>
                    ) : (
                      <div
                        className="h-2 w-full overflow-hidden rounded-full bg-muted"
                        aria-hidden="true"
                      >
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width] duration-150',
                            meterColorClass(unit.status),
                          )}
                          style={{ width: `${Math.max(3, ratio * 100)}%` }}
                        />
                      </div>
                    )}
                  </td>
                  <td className="py-3 pl-3 text-right text-muted-foreground">{unit.cycle}</td>
                </tr>
              );
            })}

            {sortedUnits.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[13.5px] text-muted-foreground">
                  {t.unitTable.noUnitsInFilter}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Two-Line List (< 768px) */}
      <div className="divide-y divide-border md:hidden">
        {sortedUnits.map((unit) => {
          const isWarming = unit.status === 'WARMING_UP' || unit.rul_pred === null;
          return (
            <Link
              key={unit.unit_id}
              to={`/units/${unit.unit_id}`}
              className="flex flex-col gap-1.5 py-3 transition-colors duration-150 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-foreground">Unit {unit.unit_id}</span>
                <StatusPill status={unit.status} />
              </div>
              <div className="flex items-center justify-between text-[12.5px] text-muted-foreground">
                <span>
                  {isWarming
                    ? t.unitTable.warmingUpCycle(unit.cycle)
                    : `RUL ${unit.rul_pred?.toFixed(1)} cycle`}
                </span>
                <span>Cycle {unit.cycle}</span>
              </div>
            </Link>
          );
        })}

        {sortedUnits.length === 0 && (
          <p className="py-8 text-center text-[13.5px] text-muted-foreground">
            {t.unitTable.noUnitsInFilter}
          </p>
        )}
      </div>
    </section>
  );
}
