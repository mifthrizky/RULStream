import { beforeEach, describe, expect, it } from 'vitest';
import { ApiClientError, fetchUnitPredictions, fetchUnitReadings } from '@/lib/api';
import {
  isAlert,
  isApiResponse,
  isArrayOf,
  isPredictionPoint,
  isReadingPoint,
  isSystemStats,
  isUnitSummary,
} from '@/lib/guards';
import { ACTIVE_RUN_ID, mockEngine } from '@/lib/mockEngine';

describe('Runtime type guards & API contract validation', () => {
  beforeEach(() => {
    mockEngine.reset();
  });

  it('validates ApiResponse<UnitSummary[]> envelopes strictly from unknown JSON', () => {
    const valid: unknown = {
      data: [{ unit_id: 81, cycle: 120, status: 'WARNING', rul_pred: 34.6 }],
      error: null,
    };
    const invalidNan: unknown = {
      data: [{ unit_id: 81, cycle: 120, status: 'WARNING', rul_pred: Number.NaN }],
      error: null,
    };
    const errorEnvelope: unknown = {
      data: null,
      error: { code: 'UNIT_NOT_FOUND', message: 'Unit tidak ditemukan' },
    };

    expect(isApiResponse(valid, (v) => isArrayOf(v, isUnitSummary))).toBe(true);
    expect(isApiResponse(invalidNan, (v) => isArrayOf(v, isUnitSummary))).toBe(false);
    expect(isApiResponse(errorEnvelope, (v) => isArrayOf(v, isUnitSummary))).toBe(true);
  });

  it('validates reading, prediction, alert, and stats guards', () => {
    expect(isReadingPoint({ cycle: 12, values: { s_4: 1400.2, s_11: 47.5 } })).toBe(true);
    expect(isReadingPoint({ cycle: 12, values: { s_4: 'bad' } })).toBe(false);
    expect(isPredictionPoint({ cycle: 30, rul_pred: 92.1, risk_level: 'NORMAL' })).toBe(true);
    expect(isPredictionPoint({ cycle: 30, rul_pred: 92.1, risk_level: 'WARMING_UP' })).toBe(false);
    expect(
      isSystemStats({ p95_inference_ms: 4.1, p95_e2e_ms: 720, rejected_last_hour: 0 }),
    ).toBe(true);
    expect(
      isAlert({
        id: 1,
        run_id: ACTIVE_RUN_ID,
        unit_id: 81,
        level: 'CRITICAL',
        first_cycle: 140,
        last_cycle: 182,
        rul_at_open: 48.2,
        latest_rul: 14.2,
        model_version_id: 1,
        created_at: '2026-12-25T10:00:00Z',
        updated_at: '2026-12-25T10:01:00Z',
      }),
    ).toBe(true);
  });

  it('enforces 422 validation errors and 404 unknown unit errors', async () => {
    await expect(fetchUnitReadings(-1)).rejects.toMatchObject({
      status: 422,
      code: 'INVALID_UNIT_ID',
    });
    await expect(fetchUnitReadings(81, { limit: 1500 })).rejects.toMatchObject({
      status: 422,
      code: 'INVALID_LIMIT',
    });
    await expect(fetchUnitPredictions(0)).rejects.toBeInstanceOf(ApiClientError);
    await expect(fetchUnitReadings(999)).rejects.toMatchObject({
      status: 404,
      code: 'UNIT_NOT_FOUND',
    });
  });

  it('maintains one alert per (run_id, unit_id) and never downgrades CRITICAL', () => {
    for (let i = 0; i < 12; i += 1) {
      mockEngine.tickOnce();
    }
    const alerts = mockEngine.getAlerts({ runId: ACTIVE_RUN_ID });
    const keys = alerts.map((a) => `${a.run_id}:${a.unit_id}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(alerts.find((a) => a.unit_id === 81)?.level).toBe('CRITICAL');
  });
});
