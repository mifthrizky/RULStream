import type {
  Alert,
  AlertLevel,
  ApiError,
  ApiResponse,
  PredictionPoint,
  ReadingPoint,
  RiskLevel,
  RunSummary,
  Status,
  SystemStats,
  UnitSummary,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function isRiskLevel(value: unknown): value is RiskLevel {
  return value === 'NORMAL' || value === 'WARNING' || value === 'CRITICAL';
}

export function isAlertLevel(value: unknown): value is AlertLevel {
  return value === 'WARNING' || value === 'CRITICAL';
}

export function isStatus(value: unknown): value is Status {
  return value === 'WARMING_UP' || isRiskLevel(value);
}

export function isApiError(value: unknown): value is ApiError {
  return isRecord(value) && isString(value.code) && isString(value.message);
}

export function isRunSummary(value: unknown): value is RunSummary {
  return isRecord(value) && isString(value.run_id) && isString(value.started_at);
}

export function isUnitSummary(value: unknown): value is UnitSummary {
  return (
    isRecord(value) &&
    isFiniteNumber(value.unit_id) &&
    isFiniteNumber(value.cycle) &&
    isStatus(value.status) &&
    (value.rul_pred === null || isFiniteNumber(value.rul_pred))
  );
}

export function isReadingPoint(value: unknown): value is ReadingPoint {
  if (!isRecord(value) || !isFiniteNumber(value.cycle) || !isRecord(value.values)) {
    return false;
  }
  return Object.values(value.values).every(isFiniteNumber);
}

export function isPredictionPoint(value: unknown): value is PredictionPoint {
  return (
    isRecord(value) &&
    isFiniteNumber(value.cycle) &&
    isFiniteNumber(value.rul_pred) &&
    isRiskLevel(value.risk_level)
  );
}

export function isAlert(value: unknown): value is Alert {
  return (
    isRecord(value) &&
    isFiniteNumber(value.id) &&
    isString(value.run_id) &&
    isFiniteNumber(value.unit_id) &&
    isAlertLevel(value.level) &&
    isFiniteNumber(value.first_cycle) &&
    isFiniteNumber(value.last_cycle) &&
    isFiniteNumber(value.rul_at_open) &&
    isFiniteNumber(value.latest_rul) &&
    isFiniteNumber(value.model_version_id) &&
    isString(value.created_at) &&
    isString(value.updated_at)
  );
}

export function isSystemStats(value: unknown): value is SystemStats {
  return (
    isRecord(value) &&
    (value.p95_inference_ms === null || isFiniteNumber(value.p95_inference_ms)) &&
    (value.p95_e2e_ms === null || isFiniteNumber(value.p95_e2e_ms)) &&
    isFiniteNumber(value.rejected_last_hour)
  );
}

export function isArrayOf<T>(
  value: unknown,
  itemGuard: (item: unknown) => item is T,
): value is T[] {
  return Array.isArray(value) && value.every(itemGuard);
}

export function isApiResponse<T>(
  value: unknown,
  dataGuard: (data: unknown) => data is T,
): value is ApiResponse<T> {
  if (!isRecord(value) || !('data' in value) || !('error' in value)) {
    return false;
  }
  if (value.error === null) {
    return dataGuard(value.data);
  }
  return value.data === null && isApiError(value.error);
}
