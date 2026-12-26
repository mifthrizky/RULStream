import {
  RUL_CRITICAL_THRESHOLD,
  RUL_MODEL_LIMIT,
  RUL_WARNING_THRESHOLD,
  type Alert,
  type PredictionPoint,
  type Status,
} from './types';

export type DegradationPace = 'fast' | 'moderate' | 'steady' | 'insufficient';

export interface MaintenanceInsights {
  status: Status;
  /** 0% = fresh at 125 cycles, 100% = exhausted at 0 cycles. Null during WARMING_UP. */
  lifecyclePercent: number | null;
  /** Calibration progress 0..100% during WARMING_UP (0..30 cycles). */
  warmupPercent: number;
  /** Linear RUL change per operating cycle over the last <=10 predictions (negative = degrading). */
  slopePerCycle: number | null;
  pace: DegradationPace;
  /** Up to 12 most recent RUL values for inline mini sparkline rendering. */
  sparklineValues: readonly number[];
  /** Cycles remaining until next lower threshold (50 for NORMAL, 20 for WARNING, 0 for CRITICAL). */
  cyclesToNextBoundary: number | null;
  nextBoundaryTarget: 50 | 20 | 0 | null;
  /** Cycles spent inside alert zone (inclusive) if unitAlert exists. */
  alertSpanCycles: number;
  /** RUL change since alert opened (negative = dropped further). */
  alertDropDelta: number | null;
}

const VELOCITY_WINDOW = 10;
const SPARKLINE_POINTS = 12;
const WARMUP_TARGET_CYCLES = 30;

function computeLinearSlope(points: readonly PredictionPoint[]): number | null {
  if (points.length < 3) {
    return null;
  }
  const slice = points.slice(-VELOCITY_WINDOW);
  const n = slice.length;
  let sumX = 0;
  let sumY = 0;
  for (const pt of slice) {
    sumX += pt.cycle;
    sumY += pt.rul_pred;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let den = 0;
  for (const pt of slice) {
    const dx = pt.cycle - meanX;
    num += dx * (pt.rul_pred - meanY);
    den += dx * dx;
  }
  if (den === 0) {
    return null;
  }
  return num / den;
}

function classifyPace(slope: number | null): DegradationPace {
  if (slope === null) {
    return 'insufficient';
  }
  if (slope <= -1.2) {
    return 'fast';
  }
  if (slope <= -0.5) {
    return 'moderate';
  }
  return 'steady';
}

export function computeMaintenanceInsights(
  status: Status,
  currentRul: number | null,
  currentCycle: number,
  predictions: readonly PredictionPoint[],
  unitAlert: Alert | null,
): MaintenanceInsights {
  const warmupPercent = Math.max(
    0,
    Math.min(100, (Math.max(0, currentCycle) / WARMUP_TARGET_CYCLES) * 100),
  );

  let lifecyclePercent: number | null = null;
  let cyclesToNextBoundary: number | null = null;
  let nextBoundaryTarget: 50 | 20 | 0 | null = null;

  if (status !== 'WARMING_UP' && currentRul !== null) {
    const clampedRul = Math.max(0, Math.min(RUL_MODEL_LIMIT, currentRul));
    lifecyclePercent = ((RUL_MODEL_LIMIT - clampedRul) / RUL_MODEL_LIMIT) * 100;

    if (status === 'NORMAL') {
      nextBoundaryTarget = RUL_WARNING_THRESHOLD;
      cyclesToNextBoundary = Math.max(0, currentRul - RUL_WARNING_THRESHOLD);
    } else if (status === 'WARNING') {
      nextBoundaryTarget = RUL_CRITICAL_THRESHOLD;
      cyclesToNextBoundary = Math.max(0, currentRul - RUL_CRITICAL_THRESHOLD);
    } else {
      nextBoundaryTarget = 0;
      cyclesToNextBoundary = Math.max(0, currentRul);
    }
  }

  const slopePerCycle = status === 'WARMING_UP' ? null : computeLinearSlope(predictions);
  const pace = classifyPace(slopePerCycle);
  const sparklineValues = predictions.slice(-SPARKLINE_POINTS).map((p) => p.rul_pred);

  const alertSpanCycles =
    unitAlert !== null ? Math.max(1, unitAlert.last_cycle - unitAlert.first_cycle + 1) : 0;
  const alertDropDelta =
    unitAlert !== null ? unitAlert.latest_rul - unitAlert.rul_at_open : null;

  return {
    status,
    lifecyclePercent,
    warmupPercent,
    slopePerCycle,
    pace,
    sparklineValues,
    cyclesToNextBoundary,
    nextBoundaryTarget,
    alertSpanCycles,
    alertDropDelta,
  };
}
