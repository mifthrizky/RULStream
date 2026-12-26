import { useMemo } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '@/lib/i18n';
import {
  formatSensorLabel,
  getSensorMeta,
  INFORMATIVE_SENSORS,
  MAX_SELECTED_SENSORS,
} from '@/lib/sensors';
import type { ReadingPoint } from '@/lib/types';
import { cn } from '@/lib/utils';

interface SensorChartProps {
  readings: ReadingPoint[];
  selectedSensors: string[];
  onToggleSensor: (sensorId: string) => void;
}

interface SensorSeriesPoint {
  cycle: number;
  value: number | null;
}

function buildSensorSeries(readings: ReadingPoint[], sensorId: string): SensorSeriesPoint[] {
  const result: SensorSeriesPoint[] = [];
  for (let i = 0; i < readings.length; i += 1) {
    const curr = readings[i];
    if (!curr) {
      continue;
    }
    const prev = readings[i - 1];
    if (prev && curr.cycle - prev.cycle > 1) {
      result.push({ cycle: prev.cycle + 1, value: null });
    }
    const val = curr.values[sensorId];
    result.push({
      cycle: curr.cycle,
      value: val !== undefined ? val : null,
    });
  }
  return result;
}

interface SingleSensorCardProps {
  sensorId: string;
  readings: ReadingPoint[];
}

function SingleSensorCard({ sensorId, readings }: SingleSensorCardProps) {
  const { locale, t } = useI18n();
  const meta = getSensorMeta(sensorId);
  const fullLabel = formatSensorLabel(sensorId, locale);
  const title = meta ? meta.name[locale] : sensorId;
  const unit = meta?.unit ?? '';
  const hint = meta ? meta.hint[locale] : '';
  const series = useMemo(() => buildSensorSeries(readings, sensorId), [readings, sensorId]);

  const { firstPoint, latestPoint } = useMemo(() => {
    let first: SensorSeriesPoint | null = null;
    let latest: SensorSeriesPoint | null = null;
    for (let i = 0; i < series.length; i += 1) {
      const pt = series[i];
      if (pt && pt.value !== null) {
        if (first === null) {
          first = pt;
        }
        latest = pt;
      }
    }
    return { firstPoint: first, latestPoint: latest };
  }, [series]);

  const delta =
    firstPoint && latestPoint && firstPoint.value !== null && latestPoint.value !== null
      ? latestPoint.value - firstPoint.value
      : null;

  const isWearDrift =
    delta !== null &&
    meta !== undefined &&
    Math.abs(delta) > 0.01 &&
    ((meta.wearDirection === 'up' && delta > 0) ||
      (meta.wearDirection === 'down' && delta < 0));

  const valueText =
    latestPoint && latestPoint.value !== null
      ? unit
        ? `${latestPoint.value.toFixed(2)} ${unit}`
        : latestPoint.value.toFixed(2)
      : '—';

  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-border bg-background/60 p-4">
      <div className="space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[14px] leading-snug font-extrabold text-foreground">{title}</h3>
            <span className="mt-0.5 inline-block rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
              {meta ? `${sensorId} (${meta.code})` : sensorId}
            </span>
          </div>

          <div className="shrink-0 text-right">
            <p className="text-[14px] font-extrabold text-foreground">{valueText}</p>
            {delta !== null && Math.abs(delta) >= 0.01 && (
              <span
                className={cn(
                  'mt-0.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold',
                  isWearDrift
                    ? 'bg-warning-bg text-warning'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                {delta > 0 ? (
                  <TrendingUp className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-3 w-3" aria-hidden="true" />
                )}
                {delta > 0 ? `+${delta.toFixed(2)}` : delta.toFixed(2)}
              </span>
            )}
          </div>
        </div>

        {hint && <p className="text-[12px] leading-snug text-muted-foreground">{hint}</p>}
      </div>

      <p className="sr-only">
        {latestPoint && latestPoint.value !== null
          ? t.sensorChart.srSummary(fullLabel, valueText, latestPoint.cycle)
          : t.sensorChart.srEmpty(fullLabel)}
      </p>

      {series.length === 0 ? (
        <div className="flex h-44 items-center justify-center text-[12.5px] text-muted-foreground">
          {t.sensorChart.noReadings}
        </div>
      ) : (
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ top: 6, right: 10, left: 0, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                type="number"
                dataKey="cycle"
                domain={['dataMin', 'dataMax']}
                stroke="var(--muted-foreground)"
                tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                tickLine={false}
                label={{
                  value: 'Cycle',
                  position: 'insideBottomRight',
                  offset: -4,
                  fill: 'var(--muted-foreground)',
                  fontSize: 11,
                }}
              />
              <YAxis
                domain={['auto', 'auto']}
                stroke="var(--muted-foreground)"
                tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                tickLine={false}
                width={54}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--card)',
                  borderColor: 'var(--border)',
                  borderRadius: '11px',
                  fontSize: '12px',
                  color: 'var(--foreground)',
                }}
                labelFormatter={(val) => `Cycle ${String(val)}`}
                formatter={(val) =>
                  val === null || val === undefined
                    ? ['—', title]
                    : [unit ? `${Number(val).toFixed(2)} ${unit}` : Number(val).toFixed(2), title]
                }
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="var(--primary)"
                strokeWidth={2}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function SensorChart({
  readings,
  selectedSensors,
  onToggleSensor,
}: SensorChartProps) {
  const { locale, t } = useI18n();
  const limitReached = selectedSensors.length >= MAX_SELECTED_SENSORS;

  return (
    <section aria-label={t.sensorChart.title} className="surface-card space-y-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[15.5px] font-extrabold tracking-[-0.02em] text-foreground">
            {t.sensorChart.title}
          </h2>
          <span className="text-[12.5px] text-muted-foreground">
            {t.sensorChart.maxSelectHint(selectedSensors.length, MAX_SELECTED_SENSORS)}
          </span>
        </div>
      </div>

      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label={t.sensorChart.selectAria}
      >
        {INFORMATIVE_SENSORS.map((sensor) => {
          const active = selectedSensors.includes(sensor.id);
          const disabled = !active && limitReached;
          return (
            <button
              key={sensor.id}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              title={`${sensor.name[locale]} (${sensor.id} / ${sensor.code})`}
              onClick={() => onToggleSensor(sensor.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[12.5px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer disabled:cursor-not-allowed disabled:opacity-45',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-muted text-foreground hover:bg-muted/70',
              )}
            >
              <span>{sensor.shortName[locale]}</span>
              <span
                className={cn(
                  'text-[11px] font-medium',
                  active ? 'text-primary-foreground/80' : 'text-muted-foreground',
                )}
              >
                {sensor.id}
              </span>
            </button>
          );
        })}
      </div>

      {selectedSensors.length === 0 ? (
        <div className="flex h-44 items-center justify-center rounded-[12px] border border-dashed border-border text-[13.5px] text-muted-foreground">
          {t.sensorChart.pickAtLeastOne}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-[14px] md:grid-cols-2 min-[1180px]:grid-cols-3">
          {selectedSensors.map((sensorId) => (
            <SingleSensorCard key={sensorId} sensorId={sensorId} readings={readings} />
          ))}
        </div>
      )}
    </section>
  );
}
