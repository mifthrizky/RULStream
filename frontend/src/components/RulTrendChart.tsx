import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '@/lib/i18n';
import type { PredictionPoint } from '@/lib/types';
import {
  RUL_CRITICAL_THRESHOLD,
  RUL_MODEL_LIMIT,
  RUL_WARNING_THRESHOLD,
} from '@/lib/types';

interface RulTrendChartProps {
  predictions: PredictionPoint[];
  currentCycle: number;
  isWarmingUp: boolean;
}

interface ChartDatum {
  cycle: number;
  rul_pred: number | null;
}

function withCycleGaps(points: PredictionPoint[]): ChartDatum[] {
  const result: ChartDatum[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const curr = points[i];
    if (!curr) {
      continue;
    }
    const prev = points[i - 1];
    if (prev && curr.cycle - prev.cycle > 1) {
      result.push({ cycle: prev.cycle + 1, rul_pred: null });
    }
    result.push({ cycle: curr.cycle, rul_pred: curr.rul_pred });
  }
  return result;
}

export function RulTrendChart({
  predictions,
  currentCycle,
  isWarmingUp,
}: RulTrendChartProps) {
  const { t } = useI18n();
  const data = useMemo(() => withCycleGaps(predictions), [predictions]);
  const latest = predictions[predictions.length - 1];

  return (
    <section aria-label={t.rulChart.title} className="surface-card space-y-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15.5px] font-extrabold tracking-[-0.02em] text-foreground">
          {t.rulChart.title}
        </h2>
        <span className="text-[12.5px] text-muted-foreground">
          {latest
            ? t.rulChart.latestSummary(latest.rul_pred.toFixed(1), latest.cycle)
            : isWarmingUp
              ? t.unitTable.warmingUpCycle(currentCycle)
              : t.rulChart.noPrediction}
        </span>
      </div>

      <p className="sr-only">
        {latest
          ? t.rulChart.srSummary(latest.rul_pred.toFixed(1), latest.cycle)
          : t.rulChart.srEmpty(currentCycle)}
      </p>

      {predictions.length === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-[12px] border border-dashed border-border px-4 text-center text-[13.5px] text-muted-foreground">
          {isWarmingUp ? t.rulChart.warmingUpHint(currentCycle) : t.rulChart.emptyData}
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 14, right: 20, left: 0, bottom: 14 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                type="number"
                dataKey="cycle"
                domain={['dataMin', 'dataMax']}
                stroke="var(--muted-foreground)"
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                tickLine={false}
                label={{
                  value: 'Cycle',
                  position: 'insideBottomRight',
                  offset: -6,
                  fill: 'var(--muted-foreground)',
                  fontSize: 12,
                }}
              />
              <YAxis
                domain={[0, RUL_MODEL_LIMIT + 5]}
                stroke="var(--muted-foreground)"
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                tickLine={false}
                width={44}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--card)',
                  borderColor: 'var(--border)',
                  borderRadius: '11px',
                  fontSize: '12.5px',
                  color: 'var(--foreground)',
                }}
                labelFormatter={(label) => `Cycle ${String(label)}`}
                formatter={(val) =>
                  val === null || val === undefined
                    ? ['—', 'RUL']
                    : [`${Number(val).toFixed(1)} cycle`, 'RUL']
                }
              />
              <ReferenceLine
                y={RUL_MODEL_LIMIT}
                stroke="var(--muted-foreground)"
                strokeDasharray="4 4"
                label={{
                  value: t.rulChart.modelLimit,
                  position: 'insideTopRight',
                  fill: 'var(--muted-foreground)',
                  fontSize: 11,
                }}
              />
              <ReferenceLine
                y={RUL_WARNING_THRESHOLD}
                stroke="var(--warning)"
                strokeDasharray="4 4"
                label={{
                  value: 'Warning (50)',
                  position: 'insideTopRight',
                  fill: 'var(--warning)',
                  fontSize: 11,
                }}
              />
              <ReferenceLine
                y={RUL_CRITICAL_THRESHOLD}
                stroke="var(--critical)"
                strokeDasharray="4 4"
                label={{
                  value: 'Critical (20)',
                  position: 'insideTopRight',
                  fill: 'var(--critical)',
                  fontSize: 11,
                }}
              />
              <Line
                type="monotone"
                dataKey="rul_pred"
                stroke="var(--primary)"
                strokeWidth={2.5}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
