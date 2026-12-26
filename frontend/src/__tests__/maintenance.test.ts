import { describe, expect, it } from 'vitest';
import { computeMaintenanceInsights } from '@/lib/maintenance';
import type { Alert, PredictionPoint } from '@/lib/types';

function makePredictions(pairs: Array<[number, number]>): PredictionPoint[] {
  return pairs.map(([cycle, rul]) => ({
    cycle,
    rul_pred: rul,
    risk_level: rul <= 20 ? 'CRITICAL' : rul <= 50 ? 'WARNING' : 'NORMAL',
  }));
}

describe('computeMaintenanceInsights', () => {
  it('computes lifecycle position, fast degradation pace, and alert span for CRITICAL units', () => {
    const preds = makePredictions([
      [190, 28],
      [191, 26.5],
      [192, 25],
      [193, 23.5],
      [194, 22],
      [195, 20.5],
      [196, 19],
      [197, 17.5],
      [198, 16],
      [199, 14.5],
    ]);
    const alert: Alert = {
      id: 10,
      run_id: 'run-1',
      unit_id: 81,
      level: 'CRITICAL',
      first_cycle: 165,
      last_cycle: 199,
      rul_at_open: 48.0,
      latest_rul: 14.5,
      model_version_id: 1,
      created_at: '2026-12-26T00:00:00Z',
      updated_at: '2026-12-26T00:10:00Z',
    };

    const res = computeMaintenanceInsights('CRITICAL', 14.5, 199, preds, alert);

    expect(res.lifecyclePercent).toBeCloseTo(((125 - 14.5) / 125) * 100, 3);
    expect(res.slopePerCycle).toBeCloseTo(-1.5, 4);
    expect(res.pace).toBe('fast');
    expect(res.nextBoundaryTarget).toBe(0);
    expect(res.cyclesToNextBoundary).toBeCloseTo(14.5, 4);
    expect(res.alertSpanCycles).toBe(35);
    expect(res.alertDropDelta).toBeCloseTo(-33.5, 4);
    expect(res.sparklineValues).toHaveLength(10);
  });

  it('computes margin to Warning (50) for NORMAL and to Critical (20) for WARNING', () => {
    const normalPreds = makePredictions([
      [50, 95],
      [51, 94.8],
      [52, 94.6],
      [53, 94.4],
    ]);
    const normal = computeMaintenanceInsights('NORMAL', 94.4, 53, normalPreds, null);
    expect(normal.nextBoundaryTarget).toBe(50);
    expect(normal.cyclesToNextBoundary).toBeCloseTo(44.4, 4);
    expect(normal.pace).toBe('steady');
    expect(normal.alertSpanCycles).toBe(0);

    const warnPreds = makePredictions([
      [120, 42],
      [121, 41.2],
      [122, 40.4],
      [123, 39.6],
    ]);
    const warning = computeMaintenanceInsights('WARNING', 39.6, 123, warnPreds, null);
    expect(warning.nextBoundaryTarget).toBe(20);
    expect(warning.cyclesToNextBoundary).toBeCloseTo(19.6, 4);
    expect(warning.pace).toBe('moderate');
  });

  it('handles WARMING_UP state with 0..100% calibration progress and null lifecycle/slope', () => {
    const warm = computeMaintenanceInsights('WARMING_UP', null, 15, [], null);
    expect(warm.lifecyclePercent).toBeNull();
    expect(warm.slopePerCycle).toBeNull();
    expect(warm.pace).toBe('insufficient');
    expect(warm.warmupPercent).toBeCloseTo(50, 4);
    expect(warm.nextBoundaryTarget).toBeNull();
  });
});
