import type {
  Alert,
  AlertLevel,
  MockScenario,
  PredictionPoint,
  ReadingPoint,
  RiskLevel,
  RunSummary,
  SystemStats,
  UnitSummary,
} from './types';
import { RUL_CRITICAL_THRESHOLD, RUL_MODEL_LIMIT, RUL_WARNING_THRESHOLD } from './types';

interface SimulatedUnit {
  unit_id: number;
  cycle: number;
  failureCycle: number;
  readings: ReadingPoint[];
  predictions: PredictionPoint[];
  alert: Alert | null;
}

interface SimulatedRun {
  summary: RunSummary;
  units: Map<number, SimulatedUnit>;
  stats: SystemStats;
  live: boolean;
}

export interface MockStreamHandlers {
  onUnitUpdate: (payload: UnitSummary) => void;
  onAlert: (payload: Alert) => void;
  onConnectionChange: (connected: boolean) => void;
}

export const ACTIVE_RUN_ID = '7b3f9d20-4c1a-4e82-9f51-10a8c3e45b01';
export const ARCHIVED_RUN_ID = '2a91e4c8-8f03-41d0-b724-9c0e71a2d614';

const WARMUP_WINDOW = 30;

const SENSOR_BASELINES: Record<string, { base: number; drift: number; noise: number }> = {
  s_1: { base: 518.67, drift: 0.0, noise: 0.0 },
  s_2: { base: 641.82, drift: 1.45, noise: 0.14 },
  s_3: { base: 1582.5, drift: 14.2, noise: 1.8 },
  s_4: { base: 1398.1, drift: 22.8, noise: 2.1 },
  s_5: { base: 14.62, drift: 0.0, noise: 0.0 },
  s_6: { base: 21.61, drift: 0.0, noise: 0.0 },
  s_7: { base: 554.36, drift: -2.4, noise: 0.28 },
  s_8: { base: 2388.02, drift: 0.22, noise: 0.03 },
  s_9: { base: 9046.2, drift: 48.0, noise: 4.5 },
  s_10: { base: 1.3, drift: 0.0, noise: 0.0 },
  s_11: { base: 47.18, drift: 0.92, noise: 0.07 },
  s_12: { base: 522.14, drift: -2.35, noise: 0.25 },
  s_13: { base: 2388.04, drift: 0.21, noise: 0.03 },
  s_14: { base: 8131.5, drift: 35.0, noise: 3.4 },
  s_15: { base: 8.405, drift: 0.095, noise: 0.01 },
  s_16: { base: 0.03, drift: 0.0, noise: 0.0 },
  s_17: { base: 391.4, drift: 4.2, noise: 0.5 },
  s_18: { base: 2388.0, drift: 0.0, noise: 0.0 },
  s_19: { base: 100.0, drift: 0.0, noise: 0.0 },
  s_20: { base: 39.04, drift: -0.46, noise: 0.05 },
  s_21: { base: 23.42, drift: -0.28, noise: 0.03 },
};

function seededNoise(unitId: number, cycle: number, salt: number): number {
  const x = Math.sin(unitId * 12.9898 + cycle * 78.233 + salt * 37.719) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function classifyRulServerSide(rul: number): RiskLevel {
  if (rul <= RUL_CRITICAL_THRESHOLD) {
    return 'CRITICAL';
  }
  if (rul <= RUL_WARNING_THRESHOLD) {
    return 'WARNING';
  }
  return 'NORMAL';
}

function generateSensors(unitId: number, cycle: number, failureCycle: number): Record<string, number> {
  const progress = Math.min(1.15, Math.max(0, cycle / failureCycle));
  const degradation = Math.pow(progress, 2.1);
  const values: Record<string, number> = {};

  Object.entries(SENSOR_BASELINES).forEach(([key, cfg], idx) => {
    const jitter = seededNoise(unitId, cycle, idx + 1) * cfg.noise;
    values[key] = Number((cfg.base + cfg.drift * degradation + jitter).toFixed(2));
  });

  return values;
}

function simulateRul(unitId: number, cycle: number, failureCycle: number): number {
  const trueRul = Math.max(0, failureCycle - cycle);
  const capped = Math.min(RUL_MODEL_LIMIT, trueRul);
  const error = seededNoise(unitId, cycle, 99) * 2.1;
  return Number(Math.max(0, capped + error).toFixed(1));
}

function toUnitSummary(u: SimulatedUnit): UnitSummary {
  const latestPred = u.predictions[u.predictions.length - 1];
  if (!latestPred || u.cycle < WARMUP_WINDOW) {
    return {
      unit_id: u.unit_id,
      cycle: u.cycle,
      status: 'WARMING_UP',
      rul_pred: null,
    };
  }
  return {
    unit_id: u.unit_id,
    cycle: u.cycle,
    status: latestPred.risk_level,
    rul_pred: latestPred.rul_pred,
  };
}

class MockTelemetryEngine {
  private runs: Map<string, SimulatedRun> = new Map();
  private nextAlertId = 1;
  private scenario: MockScenario = 'live';
  private subscribers: Set<{ runId: string | undefined; handlers: MockStreamHandlers }> = new Set();
  private scenarioListeners: Set<(scenario: MockScenario) => void> = new Set();
  private timerId: ReturnType<typeof setInterval> | null = null;
  private tickCounter = 0;

  constructor() {
    this.init();
  }

  public reset(): void {
    this.stopTicker();
    this.runs.clear();
    this.nextAlertId = 1;
    this.scenario = 'live';
    this.tickCounter = 0;
    this.init();
    this.notifyScenario();
  }

  private init(): void {
    const now = Date.now();
    const activeStart = new Date(now - 1000 * 60 * 14).toISOString();
    const archivedStart = new Date(now - 1000 * 60 * 88).toISOString();

    const activeSeeds: ReadonlyArray<{ unitId: number; cycle: number; failureCycle: number }> = [
      { unitId: 81, cycle: 182, failureCycle: 196 }, // CRITICAL (~14.2)
      { unitId: 82, cycle: 162, failureCycle: 179 }, // CRITICAL (~17)
      { unitId: 85, cycle: 141, failureCycle: 167 }, // WARNING (~26)
      { unitId: 88, cycle: 128, failureCycle: 171 }, // WARNING (~43)
      { unitId: 91, cycle: 112, failureCycle: 165 }, // NORMAL (~53 -> crosses WARNING soon)
      { unitId: 93, cycle: 94, failureCycle: 182 },  // NORMAL (~88)
      { unitId: 95, cycle: 72, failureCycle: 198 },  // NORMAL (~125)
      { unitId: 97, cycle: 56, failureCycle: 205 },  // NORMAL (~125)
      { unitId: 99, cycle: 25, failureCycle: 190 },  // WARMING_UP
      { unitId: 100, cycle: 17, failureCycle: 210 }, // WARMING_UP
    ];

    const archivedSeeds: ReadonlyArray<{ unitId: number; cycle: number; failureCycle: number }> = [
      { unitId: 81, cycle: 190, failureCycle: 196 },
      { unitId: 82, cycle: 175, failureCycle: 179 },
      { unitId: 85, cycle: 155, failureCycle: 167 },
      { unitId: 88, cycle: 140, failureCycle: 171 },
      { unitId: 91, cycle: 110, failureCycle: 165 },
    ];

    this.runs.set(
      ACTIVE_RUN_ID,
      this.createRun(ACTIVE_RUN_ID, activeStart, activeSeeds, true, 3.8, 740, 2),
    );
    this.runs.set(
      ARCHIVED_RUN_ID,
      this.createRun(ARCHIVED_RUN_ID, archivedStart, archivedSeeds, false, 4.4, 920, 4),
    );
  }

  private createRun(
    runId: string,
    startedAt: string,
    seeds: ReadonlyArray<{ unitId: number; cycle: number; failureCycle: number }>,
    live: boolean,
    p95Inf: number,
    p95E2e: number,
    rejected: number,
  ): SimulatedRun {
    const units = new Map<number, SimulatedUnit>();
    const startMs = Date.parse(startedAt);

    for (const seed of seeds) {
      const readings: ReadingPoint[] = [];
      const predictions: PredictionPoint[] = [];
      let alert: Alert | null = null;

      for (let c = 1; c <= seed.cycle; c += 1) {
        // Introduce a realistic 2-cycle telemetry gap on Unit 85 (cycles 95-96) to show gap rendering
        if (seed.unitId === 85 && (c === 95 || c === 96)) {
          continue;
        }
        readings.push({
          cycle: c,
          values: generateSensors(seed.unitId, c, seed.failureCycle),
        });

        if (c >= WARMUP_WINDOW) {
          const rulPred = simulateRul(seed.unitId, c, seed.failureCycle);
          const risk = classifyRulServerSide(rulPred);
          predictions.push({ cycle: c, rul_pred: rulPred, risk_level: risk });

          if (risk === 'WARNING' || risk === 'CRITICAL') {
            const ts = new Date(startMs + c * 1000).toISOString();
            alert = this.upsertAlert(alert, runId, seed.unitId, c, rulPred, risk, ts);
          }
        }
      }

      units.set(seed.unitId, {
        unit_id: seed.unitId,
        cycle: seed.cycle,
        failureCycle: seed.failureCycle,
        readings,
        predictions,
        alert,
      });
    }

    return {
      summary: { run_id: runId, started_at: startedAt },
      units,
      stats: {
        p95_inference_ms: p95Inf,
        p95_e2e_ms: p95E2e,
        rejected_last_hour: rejected,
      },
      live,
    };
  }

  private upsertAlert(
    existing: Alert | null,
    runId: string,
    unitId: number,
    cycle: number,
    rulPred: number,
    incomingLevel: AlertLevel,
    tsIso: string,
  ): Alert {
    if (!existing) {
      return {
        id: this.nextAlertId++,
        run_id: runId,
        unit_id: unitId,
        level: incomingLevel,
        first_cycle: cycle,
        last_cycle: cycle,
        rul_at_open: rulPred,
        latest_rul: rulPred,
        model_version_id: 1,
        created_at: tsIso,
        updated_at: tsIso,
      };
    }

    const nextLevel: AlertLevel =
      existing.level === 'CRITICAL' || incomingLevel === 'CRITICAL' ? 'CRITICAL' : 'WARNING';

    return {
      ...existing,
      level: nextLevel,
      last_cycle: cycle,
      latest_rul: rulPred,
      updated_at: tsIso,
    };
  }

  public getScenario(): MockScenario {
    return this.scenario;
  }

  public setScenario(next: MockScenario): void {
    const prev = this.scenario;
    this.scenario = next;

    if (next === 'sse_disconnected') {
      this.subscribers.forEach(({ handlers }) => handlers.onConnectionChange(false));
    } else if (prev === 'sse_disconnected' || next === 'live') {
      this.subscribers.forEach(({ handlers }) => handlers.onConnectionChange(true));
    }

    this.notifyScenario();
  }

  public subscribeScenario(listener: (scenario: MockScenario) => void): () => void {
    this.scenarioListeners.add(listener);
    return () => {
      this.scenarioListeners.delete(listener);
    };
  }

  private notifyScenario(): void {
    this.scenarioListeners.forEach((l) => l(this.scenario));
  }

  private resolveRun(runId?: string): SimulatedRun | null {
    if (this.scenario === 'empty') {
      return null;
    }
    if (runId) {
      return this.runs.get(runId) ?? null;
    }
    return this.runs.get(ACTIVE_RUN_ID) ?? null;
  }

  public getRuns(): RunSummary[] {
    if (this.scenario === 'empty') {
      return [];
    }
    return Array.from(this.runs.values())
      .map((r) => r.summary)
      .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
  }

  public getUnits(runId?: string): UnitSummary[] {
    const run = this.resolveRun(runId);
    if (!run) {
      return [];
    }
    return Array.from(run.units.values())
      .map(toUnitSummary)
      .sort((a, b) => a.unit_id - b.unit_id);
  }

  public getUnitReadings(
    unitId: number,
    options?: { runId?: string; sensors?: string[]; limit?: number },
  ): ReadingPoint[] | null {
    const run = this.resolveRun(options?.runId);
    if (!run) {
      return null;
    }
    const unit = run.units.get(unitId);
    if (!unit) {
      return null;
    }
    const limit = Math.min(1000, Math.max(1, options?.limit ?? 200));
    const sliced = unit.readings.slice(-limit);
    const sensorSet =
      options?.sensors && options.sensors.length > 0 ? new Set(options.sensors) : null;

    return sliced.map((pt) => {
      if (!sensorSet) {
        return { cycle: pt.cycle, values: { ...pt.values } };
      }
      const filtered: Record<string, number> = {};
      for (const s of sensorSet) {
        const val = pt.values[s];
        if (val !== undefined) {
          filtered[s] = val;
        }
      }
      return { cycle: pt.cycle, values: filtered };
    });
  }

  public getUnitPredictions(
    unitId: number,
    options?: { runId?: string; limit?: number },
  ): PredictionPoint[] | null {
    const run = this.resolveRun(options?.runId);
    if (!run) {
      return null;
    }
    const unit = run.units.get(unitId);
    if (!unit) {
      return null;
    }
    const limit = Math.min(1000, Math.max(1, options?.limit ?? 200));
    return unit.predictions.slice(-limit).map((p) => ({ ...p }));
  }

  public getAlerts(options?: {
    runId?: string;
    level?: AlertLevel;
    unitId?: number;
  }): Alert[] {
    const run = this.resolveRun(options?.runId);
    if (!run) {
      return [];
    }
    const list: Alert[] = [];
    for (const unit of run.units.values()) {
      if (!unit.alert) {
        continue;
      }
      if (options?.level && unit.alert.level !== options.level) {
        continue;
      }
      if (options?.unitId !== undefined && unit.alert.unit_id !== options.unitId) {
        continue;
      }
      list.push({ ...unit.alert });
    }
    return list;
  }

  public getStats(runId?: string): SystemStats {
    const run = this.resolveRun(runId);
    if (!run) {
      return { p95_inference_ms: null, p95_e2e_ms: null, rejected_last_hour: 0 };
    }
    return { ...run.stats };
  }

  public subscribe(runId: string | undefined, handlers: MockStreamHandlers): () => void {
    const entry = { runId, handlers };
    this.subscribers.add(entry);
    handlers.onConnectionChange(this.scenario !== 'sse_disconnected');
    this.ensureTicker();

    return () => {
      this.subscribers.delete(entry);
      if (this.subscribers.size === 0) {
        this.stopTicker();
      }
    };
  }

  private ensureTicker(): void {
    if (this.timerId !== null) {
      return;
    }
    this.timerId = setInterval(() => {
      this.tickOnce();
    }, 1000);
  }

  private stopTicker(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public tickOnce(): void {
    if (this.scenario !== 'live') {
      return;
    }

    const activeRun = this.runs.get(ACTIVE_RUN_ID);
    if (!activeRun || !activeRun.live) {
      return;
    }

    this.tickCounter += 1;
    const nowIso = new Date().toISOString();
    const unitsArray = Array.from(activeRun.units.values());
    const batchCount = 3;
    const startIdx = (this.tickCounter * batchCount) % unitsArray.length;

    const infMs = Number((3.4 + ((this.tickCounter * 7) % 15) * 0.14).toFixed(1));
    const e2eMs = Number((640 + ((this.tickCounter * 11) % 21) * 20).toFixed(0));
    activeRun.stats = {
      p95_inference_ms: infMs,
      p95_e2e_ms: e2eMs,
      rejected_last_hour: activeRun.stats.rejected_last_hour,
    };

    for (let i = 0; i < batchCount; i += 1) {
      const unit = unitsArray[(startIdx + i) % unitsArray.length];
      if (!unit || unit.cycle >= unit.failureCycle + 4) {
        continue;
      }

      unit.cycle += 1;
      unit.readings.push({
        cycle: unit.cycle,
        values: generateSensors(unit.unit_id, unit.cycle, unit.failureCycle),
      });
      if (unit.readings.length > 1000) {
        unit.readings.shift();
      }

      let alertUpdated: Alert | null = null;
      if (unit.cycle >= WARMUP_WINDOW) {
        const rulPred = simulateRul(unit.unit_id, unit.cycle, unit.failureCycle);
        const risk = classifyRulServerSide(rulPred);
        unit.predictions.push({ cycle: unit.cycle, rul_pred: rulPred, risk_level: risk });
        if (unit.predictions.length > 1000) {
          unit.predictions.shift();
        }
        if (risk === 'WARNING' || risk === 'CRITICAL') {
          unit.alert = this.upsertAlert(
            unit.alert,
            activeRun.summary.run_id,
            unit.unit_id,
            unit.cycle,
            rulPred,
            risk,
            nowIso,
          );
          alertUpdated = { ...unit.alert };
        }
      }

      const summary = toUnitSummary(unit);

      this.subscribers.forEach(({ runId, handlers }) => {
        if (runId && runId !== activeRun.summary.run_id) {
          return;
        }
        handlers.onUnitUpdate(summary);
        if (alertUpdated) {
          handlers.onAlert(alertUpdated);
        }
      });
    }
  }
}

export const mockEngine = new MockTelemetryEngine();
