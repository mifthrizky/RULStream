import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { StatusPill } from '@/components/StatusPill';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import type { Status, UnitSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

interface FleetHeroProps {
  units: UnitSummary[];
  dimmed: boolean;
}

export function FleetHero({ units, dimmed }: FleetHeroProps) {
  const { t } = useI18n();

  const counts: Record<Status, number> = {
    CRITICAL: 0,
    WARNING: 0,
    NORMAL: 0,
    WARMING_UP: 0,
  };

  const predictedUnits: UnitSummary[] = [];

  for (const unit of units) {
    counts[unit.status] += 1;
    if (unit.rul_pred !== null) {
      predictedUnits.push(unit);
    }
  }

  predictedUnits.sort((a, b) => (a.rul_pred ?? Infinity) - (b.rul_pred ?? Infinity));

  const urgentUnit = predictedUnits[0] ?? null;
  const nextUrgentUnit = predictedUnits[1] ?? null;
  const needsAttentionCount = counts.CRITICAL + counts.WARNING;
  const total = Math.max(1, units.length);

  return (
    <section
      aria-label={t.hero.sectionAria}
      className={cn(
        'hero-slab flex h-full flex-col justify-between gap-5 p-5 transition-opacity duration-150',
        dimmed && 'opacity-65',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="text-[12.5px] font-semibold tracking-[0.01em] text-hero-foreground/75">
              {urgentUnit ? t.hero.mostUrgent(urgentUnit.unit_id) : t.hero.fleetStatus}
            </p>
            {urgentUnit && <StatusPill status={urgentUnit.status} />}
          </div>

          {urgentUnit && urgentUnit.rul_pred !== null ? (
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-[44px] font-extrabold leading-none tracking-[-0.04em] sm:text-[56px]">
                {urgentUnit.rul_pred.toFixed(1)}
              </span>
              <span className="text-[16px] font-semibold text-hero-foreground/80">
                {t.hero.cyclesLeft}
              </span>
              <span className="text-[12.5px] text-hero-foreground/60">
                (Cycle {urgentUnit.cycle})
              </span>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-[28px] font-extrabold leading-tight tracking-[-0.035em]">
                {t.hero.waitingFirst30}
              </p>
              <p className="text-[12.5px] text-hero-foreground/70">
                {t.hero.waitingFirst30Desc}
              </p>
            </div>
          )}
        </div>

        {urgentUnit && (
          <Button asChild variant="hero" size="default">
            <Link to={`/units/${urgentUnit.unit_id}`}>
              {t.hero.detailBtn}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        )}
      </div>

      {/* 3 compact Halden-style summary tiles */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-[12px] border border-white/[0.08] bg-white/[0.06] px-3.5 py-2.5">
          <p className="text-[12px] font-medium text-hero-foreground/65">{t.hero.needsAction}</p>
          <p className="mt-1 text-[17px] font-extrabold tracking-[-0.02em] text-hero-foreground">
            {needsAttentionCount}{' '}
            <span className="text-[12.5px] font-semibold text-hero-foreground/70">
              {t.hero.unitWord}
            </span>
          </p>
          <p className="mt-0.5 text-[11.5px] text-hero-foreground/55">
            {counts.CRITICAL} Critical, {counts.WARNING} Warning
          </p>
        </div>

        {nextUrgentUnit && nextUrgentUnit.rul_pred !== null ? (
          <Link
            to={`/units/${nextUrgentUnit.unit_id}`}
            className="group rounded-[12px] border border-white/[0.08] bg-white/[0.06] px-3.5 py-2.5 transition-colors duration-150 hover:border-white/[0.18] hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <p className="text-[12px] font-medium text-hero-foreground/65">{t.hero.nextCritical}</p>
            <p className="mt-1 flex items-center justify-between gap-2 text-[17px] font-extrabold tracking-[-0.02em] text-hero-foreground">
              <span>Unit {nextUrgentUnit.unit_id}</span>
              <ArrowRight
                className="h-3.5 w-3.5 text-hero-foreground/50 transition-colors group-hover:text-hero-foreground"
                aria-hidden="true"
              />
            </p>
            <p className="mt-0.5 text-[11.5px] text-hero-foreground/65">
              {nextUrgentUnit.rul_pred.toFixed(1)} {t.hero.cyclesLeft}
            </p>
          </Link>
        ) : (
          <div className="rounded-[12px] border border-white/[0.08] bg-white/[0.06] px-3.5 py-2.5">
            <p className="text-[12px] font-medium text-hero-foreground/65">{t.hero.nextCritical}</p>
            <p className="mt-1 text-[17px] font-extrabold tracking-[-0.02em] text-hero-foreground">
              —
            </p>
            <p className="mt-0.5 text-[11.5px] text-hero-foreground/55">{t.hero.noOtherUnit}</p>
          </div>
        )}

        <div className="rounded-[12px] border border-white/[0.08] bg-white/[0.06] px-3.5 py-2.5">
          <p className="text-[12px] font-medium text-hero-foreground/65">{t.hero.totalActive}</p>
          <p className="mt-1 text-[17px] font-extrabold tracking-[-0.02em] text-hero-foreground">
            {units.length}{' '}
            <span className="text-[12.5px] font-semibold text-hero-foreground/70">
              {t.hero.unitWord}
            </span>
          </p>
          <p className="mt-0.5 text-[11.5px] text-hero-foreground/55">
            {counts.WARMING_UP > 0
              ? `${counts.WARMING_UP} ${t.hero.warmingUpLower}`
              : `${counts.NORMAL} ${t.hero.normalLower}`}
          </p>
        </div>
      </div>

      {/* Fleet Status Bar */}
      <div className="space-y-2.5">
        <div
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-hero-foreground/15"
          role="img"
          aria-label={t.hero.distributionAria(
            counts.CRITICAL,
            counts.WARNING,
            counts.NORMAL,
            counts.WARMING_UP,
          )}
        >
          {counts.CRITICAL > 0 && (
            <div
              style={{ width: `${(counts.CRITICAL / total) * 100}%` }}
              className="bg-critical transition-[width] duration-150"
            />
          )}
          {counts.WARNING > 0 && (
            <div
              style={{ width: `${(counts.WARNING / total) * 100}%` }}
              className="bg-warning transition-[width] duration-150"
            />
          )}
          {counts.NORMAL > 0 && (
            <div
              style={{ width: `${(counts.NORMAL / total) * 100}%` }}
              className="bg-normal transition-[width] duration-150"
            />
          )}
          {counts.WARMING_UP > 0 && (
            <div
              style={{ width: `${(counts.WARMING_UP / total) * 100}%` }}
              className="bg-hero-foreground/35 transition-[width] duration-150"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12.5px] font-semibold text-hero-foreground/85">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-critical" aria-hidden="true" />
            {counts.CRITICAL} Critical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-warning" aria-hidden="true" />
            {counts.WARNING} Warning
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-normal" aria-hidden="true" />
            {counts.NORMAL} Normal
          </span>
          {counts.WARMING_UP > 0 && (
            <span className="inline-flex items-center gap-1.5 text-hero-foreground/70">
              <span className="h-2 w-2 rounded-full bg-hero-foreground/45" aria-hidden="true" />
              {counts.WARMING_UP} Warming up
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
