import { useId } from 'react';
import {
  CheckCircle2,
  Clock,
  Gauge,
  Hourglass,
  Minus,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { computeMaintenanceInsights, type DegradationPace } from '@/lib/maintenance';
import type { Alert, PredictionPoint, Status } from '@/lib/types';
import { cn } from '@/lib/utils';

interface MaintenanceCardProps {
  status: Status;
  currentRul: number | null;
  currentCycle: number;
  predictions: readonly PredictionPoint[];
  unitAlert: Alert | null;
}

function VelocitySparkline({
  values,
  status,
}: {
  values: readonly number[];
  status: Status;
}) {
  const gradId = useId();
  if (values.length < 2) {
    return null;
  }

  const width = 96;
  const height = 28;
  const padY = 4;
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(maxVal - minVal, 1);

  const coords = values.map((val, idx) => {
    const x = (idx / (values.length - 1)) * (width - 6) + 3;
    const y = padY + ((maxVal - val) / span) * (height - padY * 2);
    return { x, y };
  });

  const polyline = coords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
  const firstPt = coords[0];
  const lastPt = coords[coords.length - 1];
  const areaPath =
    firstPt && lastPt
      ? `M ${firstPt.x.toFixed(1)},${height} L ${coords
          .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
          .join(' L ')} L ${lastPt.x.toFixed(1)},${height} Z`
      : '';

  const strokeColor =
    status === 'CRITICAL'
      ? 'var(--critical)'
      : status === 'WARNING'
        ? 'var(--warning)'
        : 'var(--primary)';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
      {lastPt && (
        <circle cx={lastPt.x} cy={lastPt.y} r="2.75" fill={strokeColor} />
      )}
    </svg>
  );
}

export function MaintenanceCard({
  status,
  currentRul,
  currentCycle,
  predictions,
  unitAlert,
}: MaintenanceCardProps) {
  const { t } = useI18n();
  const insights = computeMaintenanceInsights(
    status,
    currentRul,
    currentCycle,
    predictions,
    unitAlert,
  );

  const statusMeta = (() => {
    switch (status) {
      case 'CRITICAL':
        return {
          icon: ShieldAlert,
          priority: t.maintenance.priorityCritical,
          headline: t.maintenance.headlineCritical,
          actions: t.maintenance.actionsCritical,
          iconClass: 'bg-critical-bg text-critical',
          badgeClass: 'bg-critical-bg text-critical',
          pinClass: 'bg-critical ring-[var(--critical)]/30',
        };
      case 'WARNING':
        return {
          icon: Wrench,
          priority: t.maintenance.priorityWarning,
          headline: t.maintenance.headlineWarning,
          actions: t.maintenance.actionsWarning,
          iconClass: 'bg-warning-bg text-warning',
          badgeClass: 'bg-warning-bg text-warning',
          pinClass: 'bg-warning ring-[var(--warning)]/30',
        };
      case 'NORMAL':
        return {
          icon: CheckCircle2,
          priority: t.maintenance.priorityNormal,
          headline: t.maintenance.headlineNormal,
          actions: t.maintenance.actionsNormal,
          iconClass: 'bg-normal-bg text-normal',
          badgeClass: 'bg-normal-bg text-normal',
          pinClass: 'bg-normal ring-[var(--normal)]/30',
        };
      case 'WARMING_UP':
        return {
          icon: Hourglass,
          priority: t.maintenance.priorityWarming,
          headline: t.maintenance.headlineWarming,
          actions: t.maintenance.actionsWarming,
          iconClass: 'bg-muted text-primary',
          badgeClass: 'bg-muted text-muted-foreground',
          pinClass: 'bg-primary ring-[var(--primary)]/30',
        };
    }
  })();

  const HeaderIcon = statusMeta.icon;

  const paceLabelMap: Record<DegradationPace, string> = {
    fast: t.maintenance.paceFast,
    moderate: t.maintenance.paceModerate,
    steady: t.maintenance.paceSteady,
    insufficient: t.maintenance.paceInsufficient,
  };

  const paceBadgeClass: Record<DegradationPace, string> = {
    fast: 'bg-critical-bg text-critical',
    moderate: 'bg-warning-bg text-warning',
    steady: 'bg-normal-bg text-normal',
    insufficient: 'bg-muted text-muted-foreground',
  };

  const boundarySummary = (() => {
    if (insights.cyclesToNextBoundary === null || insights.nextBoundaryTarget === null) {
      return t.maintenance.boundaryWarming;
    }
    const formatted = insights.cyclesToNextBoundary.toFixed(1);
    if (insights.nextBoundaryTarget === 50) {
      return t.maintenance.boundaryToWarning(formatted);
    }
    if (insights.nextBoundaryTarget === 20) {
      return t.maintenance.boundaryToCritical(formatted);
    }
    return t.maintenance.boundaryToZero(formatted);
  })();

  const formattedSlope =
    insights.slopePerCycle !== null
      ? `${insights.slopePerCycle > 0 ? '+' : ''}${insights.slopePerCycle.toFixed(2)}`
      : null;

  const formattedDrop =
    insights.alertDropDelta !== null
      ? `${insights.alertDropDelta > 0 ? '+' : ''}${insights.alertDropDelta.toFixed(1)}`
      : '0.0';

  return (
    <section
      aria-label={t.maintenance.sectionAria}
      className="surface-card space-y-5 p-5"
    >
      {/* Top header with urgency badge & action headline */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]',
              statusMeta.iconClass,
            )}
          >
            <HeaderIcon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15.5px] font-extrabold tracking-[-0.02em] text-foreground">
                {t.maintenance.title}
              </h2>
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-bold',
                  statusMeta.badgeClass,
                )}
              >
                {statusMeta.priority}
              </span>
            </div>
            <p className="mt-1 text-[16px] font-extrabold tracking-[-0.02em] text-foreground">
              {statusMeta.headline}
            </p>
            <p className="text-[12.5px] text-muted-foreground">{t.maintenance.subtitle}</p>
          </div>
        </div>
      </div>

      {/* Visual 1: Engine Lifecycle Track (125 -> 50 -> 20 -> 0) */}
      <div className="space-y-2.5 rounded-[14px] border border-border bg-background/55 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
          <span className="font-bold text-foreground">{t.maintenance.lifecycleLabel}</span>
          {status === 'WARMING_UP' ? (
            <span className="font-semibold text-primary">
              {t.maintenance.warmupProgress(currentCycle)}
            </span>
          ) : (
            currentRul !== null && (
              <span className="font-extrabold text-foreground">
                RUL {currentRul.toFixed(1)} cycle
              </span>
            )
          )}
        </div>

        {status === 'WARMING_UP' ? (
          <div className="space-y-1.5">
            <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${insights.warmupPercent.toFixed(1)}%` }}
              />
            </div>
            <div className="flex justify-between text-[11.5px] text-muted-foreground">
              <span>Cycle 0</span>
              <span>Cycle 15</span>
              <span>Cycle 30</span>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {/* 3 proportional lifecycle zones: 125..50 (60%), 50..20 (24%), 20..0 (16%) */}
            <div className="relative pt-1 pb-1">
              <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-normal/75"
                  style={{ width: '60%' }}
                  title={t.maintenance.zoneNormal}
                />
                <div
                  className="h-full border-l border-background/60 bg-warning/85"
                  style={{ width: '24%' }}
                  title={t.maintenance.zoneWarning}
                />
                <div
                  className="h-full border-l border-background/60 bg-critical/90"
                  style={{ width: '16%' }}
                  title={t.maintenance.zoneCritical}
                />
              </div>

              {/* Current RUL marker pin */}
              {insights.lifecyclePercent !== null && (
                <div
                  className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-300"
                  style={{
                    left: `${Math.max(2, Math.min(98, insights.lifecyclePercent)).toFixed(1)}%`,
                  }}
                >
                  <span
                    className={cn(
                      'block h-5 w-5 rounded-full border-2 border-card ring-4',
                      statusMeta.pinClass,
                    )}
                  />
                </div>
              )}
            </div>

            {/* Zone & threshold labels */}
            <div className="grid grid-cols-[60%_24%_16%] text-[11.5px] font-semibold">
              <span className="truncate text-normal">{t.maintenance.zoneNormal}</span>
              <span className="truncate text-warning">{t.maintenance.zoneWarning}</span>
              <span className="truncate text-right text-critical">{t.maintenance.zoneCritical}</span>
            </div>
          </div>
        )}
      </div>

      {/* Visual 2: 3 Telemetry Insight Tiles */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {/* Tile 1: Degradation velocity + mini sparkline */}
        <div className="flex flex-col justify-between gap-2 rounded-[14px] border border-border bg-background/55 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-muted-foreground">
              {t.maintenance.velocityLabel}
            </span>
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold',
                paceBadgeClass[insights.pace],
              )}
            >
              {paceLabelMap[insights.pace]}
            </span>
          </div>

          <div className="flex items-end justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              {formattedSlope !== null ? (
                <>
                  {insights.slopePerCycle !== null && insights.slopePerCycle < -0.15 ? (
                    <TrendingDown className="h-4 w-4 text-warning" aria-hidden="true" />
                  ) : insights.slopePerCycle !== null && insights.slopePerCycle > 0.15 ? (
                    <TrendingUp className="h-4 w-4 text-normal" aria-hidden="true" />
                  ) : (
                    <Minus className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span className="text-[20px] font-extrabold tracking-[-0.025em] text-foreground">
                    {formattedSlope}
                  </span>
                  <span className="text-[12px] font-semibold text-muted-foreground">
                    {t.maintenance.velocityUnit}
                  </span>
                </>
              ) : (
                <span className="text-[14px] font-semibold text-muted-foreground">
                  {t.maintenance.velocityUnavailable}
                </span>
              )}
            </div>

            <VelocitySparkline values={insights.sparklineValues} status={status} />
          </div>
        </div>

        {/* Tile 2: Margin to next threshold */}
        <div className="flex flex-col justify-between gap-2 rounded-[14px] border border-border bg-background/55 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-muted-foreground">
              {t.maintenance.boundaryLabel}
            </span>
            <Gauge className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <p className="text-[15.5px] leading-snug font-extrabold tracking-[-0.02em] text-foreground">
            {boundarySummary}
          </p>
        </div>

        {/* Tile 3: Alert zone duration */}
        <div className="flex flex-col justify-between gap-1.5 rounded-[14px] border border-border bg-background/55 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-muted-foreground">
              {t.maintenance.alertSpanLabel}
            </span>
            <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[20px] font-extrabold tracking-[-0.025em] text-foreground">
              {unitAlert !== null
                ? t.maintenance.alertSpanValue(insights.alertSpanCycles)
                : t.maintenance.alertSpanNone}
            </p>
            <p className="text-[12px] text-muted-foreground">
              {unitAlert !== null
                ? t.maintenance.alertSpanRange(
                    unitAlert.first_cycle,
                    unitAlert.last_cycle,
                    formattedDrop,
                  )
                : t.maintenance.alertSpanNoneNote}
            </p>
          </div>
        </div>
      </div>

      {/* Actionable Maintenance Checklist */}
      <div className="space-y-2.5">
        <h3 className="text-[13px] font-extrabold tracking-[-0.015em] text-foreground">
          {t.maintenance.actionsTitle}
        </h3>
        <ol className="grid grid-cols-1 gap-2 md:grid-cols-3">
          {statusMeta.actions.map((stepText, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 rounded-[12px] border border-border bg-background/55 px-3.5 py-3 text-[13px] leading-relaxed text-foreground/90"
            >
              <span
                className={cn(
                  'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold',
                  statusMeta.badgeClass,
                )}
              >
                {idx + 1}
              </span>
              <span>{stepText}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
