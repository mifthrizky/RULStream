import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  fetchAlerts,
  fetchRuns,
  fetchStats,
  fetchUnitPredictions,
  fetchUnitReadings,
  fetchUnits,
  isMockMode,
} from '@/lib/api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Live FastAPI client (VITE_USE_MOCK=false)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv('VITE_USE_MOCK', 'false');
    vi.stubEnv('VITE_API_BASE_URL', '');
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('disables mock mode when VITE_USE_MOCK is "false"', () => {
    expect(isMockMode()).toBe(false);
  });

  it('parses /api/runs, /api/units, /api/alerts, and /api/stats envelopes', async () => {
    const runId = '11111111-1111-1111-1111-111111111111';

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ data: [{ run_id: runId, started_at: '2026-12-26T06:00:00Z' }], error: null }),
    );
    const runs = await fetchRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0]?.run_id).toBe(runId);

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: [
          { unit_id: 1, cycle: 18, status: 'WARMING_UP', rul_pred: null },
          { unit_id: 3, cycle: 126, status: 'WARNING', rul_pred: 40.5 },
        ],
        error: null,
      }),
    );
    const units = await fetchUnits(runId);
    expect(units).toHaveLength(2);
    expect(units[0]?.status).toBe('WARMING_UP');
    expect(units[1]?.rul_pred).toBe(40.5);

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: [
          {
            id: 1,
            run_id: runId,
            unit_id: 3,
            level: 'WARNING',
            first_cycle: 124,
            last_cycle: 126,
            rul_at_open: 43.7,
            latest_rul: 40.5,
            model_version_id: 1,
            created_at: '2026-12-26T06:00:00Z',
            updated_at: '2026-12-26T06:01:00Z',
          },
        ],
        error: null,
      }),
    );
    const alerts = await fetchAlerts({ runId, unitId: 3, level: 'WARNING' });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.level).toBe('WARNING');

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: { p95_inference_ms: 0.14, p95_e2e_ms: 3.2, rejected_last_hour: 0 },
        error: null,
      }),
    );
    const stats = await fetchStats(runId);
    expect(stats.p95_inference_ms).toBe(0.14);
    expect(stats.rejected_last_hour).toBe(0);
  });

  it('parses /api/units/{id}/readings and /predictions and maps 404/503 to ApiClientError', async () => {
    const runId = '11111111-1111-1111-1111-111111111111';

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: [{ cycle: 126, values: { s_4: 1407.1, s_11: 47.8 } }],
        error: null,
      }),
    );
    const readings = await fetchUnitReadings(3, { runId, sensors: ['s_4', 's_11'], limit: 100 });
    expect(readings).toHaveLength(1);
    expect(readings[0]?.values.s_4).toBe(1407.1);

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: [{ cycle: 126, rul_pred: 40.5, risk_level: 'WARNING' }],
        error: null,
      }),
    );
    const preds = await fetchUnitPredictions(3, { runId, limit: 100 });
    expect(preds[0]?.risk_level).toBe('WARNING');

    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { data: null, error: { code: 'NOT_FOUND', message: 'Unit 999 not found.' } },
        404,
      ),
    );
    await expect(fetchUnitPredictions(999, { runId })).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 404,
      code: 'NOT_FOUND',
    } satisfies Partial<ApiClientError>);

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(fetchRuns()).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
    } satisfies Partial<ApiClientError>);
  });
});
