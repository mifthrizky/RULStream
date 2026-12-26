import {
  isAlert,
  isApiResponse,
  isArrayOf,
  isPredictionPoint,
  isReadingPoint,
  isRunSummary,
  isSystemStats,
  isUnitSummary,
} from './guards';
import { mockEngine } from './mockEngine';
import type {
  Alert,
  AlertLevel,
  PredictionPoint,
  ReadingPoint,
  RunSummary,
  SystemStats,
  UnitSummary,
} from './types';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export function isMockMode(): boolean {
  return import.meta.env.VITE_USE_MOCK !== 'false';
}

function getApiBaseUrl(): string {
  const base = import.meta.env.VITE_API_BASE_URL;
  return typeof base === 'string' ? base.replace(/\/$/, '') : '';
}

async function requestJson<T>(
  path: string,
  dataGuard: (value: unknown) => value is T,
  params?: Record<string, string | undefined>,
): Promise<T> {
  const url = new URL(`${getApiBaseUrl()}${path}`, window.location.origin);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, value);
      }
    }
  }

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new ApiClientError(503, 'DATABASE_UNAVAILABLE', 'Database tidak tersedia.');
  }

  let raw: unknown;
  try {
    raw = await response.json();
  } catch {
    throw new ApiClientError(
      response.status,
      'INVALID_JSON',
      `Respons server tidak valid (HTTP ${response.status}).`,
    );
  }

  if (!isApiResponse(raw, dataGuard)) {
    throw new ApiClientError(
      response.status || 500,
      'INVALID_SCHEMA',
      'Format respons API tidak sesuai kontrak.',
    );
  }

  if (!response.ok || raw.error !== null) {
    const code = raw.error?.code ?? `HTTP_${response.status}`;
    const message = raw.error?.message ?? `Permintaan gagal (HTTP ${response.status}).`;
    throw new ApiClientError(response.status, code, message);
  }

  return raw.data;
}

function assertMockHealthy(): void {
  const scenario = mockEngine.getScenario();
  if (scenario === 'db_down') {
    throw new ApiClientError(503, 'DATABASE_UNAVAILABLE', 'Database tidak tersedia.');
  }
  if (scenario === 'invalid_422') {
    throw new ApiClientError(
      422,
      'VALIDATION_ERROR',
      'Parameter filter tidak valid. Periksa pilihan run atau sensor.',
    );
  }
}

export async function fetchRuns(): Promise<RunSummary[]> {
  if (isMockMode()) {
    if (mockEngine.getScenario() === 'db_down') {
      throw new ApiClientError(503, 'DATABASE_UNAVAILABLE', 'Database tidak tersedia.');
    }
    return mockEngine.getRuns();
  }
  return requestJson('/api/runs', (v): v is RunSummary[] => isArrayOf(v, isRunSummary));
}

export async function fetchUnits(runId?: string): Promise<UnitSummary[]> {
  if (isMockMode()) {
    assertMockHealthy();
    return mockEngine.getUnits(runId);
  }
  return requestJson(
    '/api/units',
    (v): v is UnitSummary[] => isArrayOf(v, isUnitSummary),
    { run_id: runId },
  );
}

export async function fetchUnitReadings(
  unitId: number,
  options?: { runId?: string; sensors?: string[]; limit?: number },
): Promise<ReadingPoint[]> {
  if (!Number.isInteger(unitId) || unitId <= 0) {
    throw new ApiClientError(422, 'INVALID_UNIT_ID', 'Parameter unit_id harus bilangan bulat positif.');
  }
  const limit = options?.limit ?? 200;
  if (limit < 1 || limit > 1000) {
    throw new ApiClientError(422, 'INVALID_LIMIT', 'Parameter limit harus antara 1 dan 1000.');
  }

  if (isMockMode()) {
    assertMockHealthy();
    const rows = mockEngine.getUnitReadings(unitId, options);
    if (rows === null) {
      throw new ApiClientError(404, 'UNIT_NOT_FOUND', 'Unit tidak ditemukan');
    }
    return rows;
  }

  return requestJson(
    `/api/units/${unitId}/readings`,
    (v): v is ReadingPoint[] => isArrayOf(v, isReadingPoint),
    {
      run_id: options?.runId,
      sensors: options?.sensors && options.sensors.length > 0 ? options.sensors.join(',') : undefined,
      limit: String(limit),
    },
  );
}

export async function fetchUnitPredictions(
  unitId: number,
  options?: { runId?: string; limit?: number },
): Promise<PredictionPoint[]> {
  if (!Number.isInteger(unitId) || unitId <= 0) {
    throw new ApiClientError(422, 'INVALID_UNIT_ID', 'Parameter unit_id harus bilangan bulat positif.');
  }
  const limit = options?.limit ?? 200;
  if (limit < 1 || limit > 1000) {
    throw new ApiClientError(422, 'INVALID_LIMIT', 'Parameter limit harus antara 1 dan 1000.');
  }

  if (isMockMode()) {
    assertMockHealthy();
    const rows = mockEngine.getUnitPredictions(unitId, options);
    if (rows === null) {
      throw new ApiClientError(404, 'UNIT_NOT_FOUND', 'Unit tidak ditemukan');
    }
    return rows;
  }

  return requestJson(
    `/api/units/${unitId}/predictions`,
    (v): v is PredictionPoint[] => isArrayOf(v, isPredictionPoint),
    {
      run_id: options?.runId,
      limit: String(limit),
    },
  );
}

export async function fetchAlerts(options?: {
  runId?: string;
  level?: AlertLevel;
  unitId?: number;
}): Promise<Alert[]> {
  if (isMockMode()) {
    assertMockHealthy();
    return mockEngine.getAlerts(options);
  }
  return requestJson(
    '/api/alerts',
    (v): v is Alert[] => isArrayOf(v, isAlert),
    {
      run_id: options?.runId,
      level: options?.level,
      unit_id: options?.unitId !== undefined ? String(options.unitId) : undefined,
    },
  );
}

export async function fetchStats(runId?: string): Promise<SystemStats> {
  if (isMockMode()) {
    assertMockHealthy();
    return mockEngine.getStats(runId);
  }
  return requestJson('/api/stats', isSystemStats, { run_id: runId });
}
