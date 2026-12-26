export type Status = 'WARMING_UP' | 'NORMAL' | 'WARNING' | 'CRITICAL';

export type RiskLevel = Exclude<Status, 'WARMING_UP'>;

export type AlertLevel = Exclude<RiskLevel, 'NORMAL'>;

export interface ApiError {
  code: string;
  message: string;
}

export type ApiResponse<T> =
  | { data: T; error: null }
  | { data: null; error: ApiError };

export interface RunSummary {
  run_id: string;
  started_at: string;
}

export interface UnitSummary {
  unit_id: number;
  cycle: number;
  status: Status;
  rul_pred: number | null;
}

export interface ReadingPoint {
  cycle: number;
  values: Record<string, number>;
}

export interface PredictionPoint {
  cycle: number;
  rul_pred: number;
  risk_level: RiskLevel;
}

export interface Alert {
  id: number;
  run_id: string;
  unit_id: number;
  level: AlertLevel;
  first_cycle: number;
  last_cycle: number;
  rul_at_open: number;
  latest_rul: number;
  model_version_id: number;
  created_at: string;
  updated_at: string;
}

export interface SystemStats {
  p95_inference_ms: number | null;
  p95_e2e_ms: number | null;
  rejected_last_hour: number;
}

export type StreamConnectionState = 'connected' | 'disconnected';

export type MockScenario = 'live' | 'empty' | 'sse_disconnected' | 'db_down' | 'invalid_422';

export const RUL_MODEL_LIMIT = 125;
export const RUL_WARNING_THRESHOLD = 50;
export const RUL_CRITICAL_THRESHOLD = 20;
export const SLA_INFERENCE_MS = 10;
export const SLA_E2E_MS = 3000;
