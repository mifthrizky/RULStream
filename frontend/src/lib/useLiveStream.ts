import { useEffect, useRef, useState } from 'react';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { isMockMode } from './api';
import { isAlert, isUnitSummary } from './guards';
import { mockEngine } from './mockEngine';
import type { Alert, AlertLevel, PredictionPoint, StreamConnectionState, UnitSummary } from './types';

function applyUnitUpdate(
  queryClient: QueryClient,
  runId: string,
  unit: UnitSummary,
): void {
  // Patch ['units', runId] in place
  queryClient.setQueryData<UnitSummary[]>(['units', runId], (prev) => {
    if (!prev) {
      return prev;
    }
    const idx = prev.findIndex((item) => item.unit_id === unit.unit_id);
    if (idx === -1) {
      return [...prev, unit];
    }
    const next = [...prev];
    next[idx] = unit;
    return next;
  });

  // Append to ['predictions', runId, unitId] when unit has a prediction
  if (unit.status !== 'WARMING_UP' && unit.rul_pred !== null) {
    const nextPoint: PredictionPoint = {
      cycle: unit.cycle,
      rul_pred: unit.rul_pred,
      risk_level: unit.status,
    };
    queryClient.setQueryData<PredictionPoint[]>(
      ['predictions', runId, unit.unit_id],
      (prev) => {
        if (!prev) {
          return prev;
        }
        const existingIdx = prev.findIndex((p) => p.cycle === nextPoint.cycle);
        if (existingIdx !== -1) {
          const copy = [...prev];
          copy[existingIdx] = nextPoint;
          return copy;
        }
        return [...prev, nextPoint].slice(-1000);
      },
    );
  }

  // Per DESIGN.md section 7: refetch ['readings', runId, unitId, sensors] on that unit's unit_update
  void queryClient.invalidateQueries({
    queryKey: ['readings', runId, unit.unit_id],
    refetchType: 'active',
  });
}

function applyAlertUpsert(
  queryClient: QueryClient,
  runId: string,
  incoming: Alert,
  notifiedLevels: Map<number, AlertLevel>,
  onAlertEvent?: (alert: Alert, kind: 'new' | 'escalated') => void,
): void {
  if (incoming.run_id !== runId) {
    return;
  }

  const existingList = queryClient.getQueryData<Alert[]>(['alerts', runId]);
  const cachedMatch = existingList?.find((a) => a.id === incoming.id);
  const previousLevel = notifiedLevels.get(incoming.id) ?? cachedMatch?.level;

  let changeKind: 'new' | 'escalated' | null = null;
  if (previousLevel === undefined) {
    changeKind = 'new';
  } else if (previousLevel === 'WARNING' && incoming.level === 'CRITICAL') {
    changeKind = 'escalated';
  }

  notifiedLevels.set(incoming.id, incoming.level);

  // Upsert by id per DESIGN.md section 7
  queryClient.setQueryData<Alert[]>(['alerts', runId], (prev) => {
    if (!prev) {
      return [incoming];
    }
    const idx = prev.findIndex((a) => a.id === incoming.id);
    if (idx === -1) {
      return [incoming, ...prev];
    }
    const copy = [...prev];
    copy[idx] = incoming;
    return copy;
  });

  if (changeKind !== null && onAlertEvent) {
    onAlertEvent(incoming, changeKind);
  }
}

export interface LiveStreamState {
  connectionState: StreamConnectionState;
  lastEventAt: number | null;
  staleSeconds: number | null;
}

export interface UseLiveStreamOptions {
  onAlertEvent?: (alert: Alert, kind: 'new' | 'escalated') => void;
}

const BACKOFF_SCHEDULE_MS = [1000, 2000, 4000, 8000, 16000, 30000] as const;

export function useLiveStream(
  runId: string | undefined,
  options?: UseLiveStreamOptions,
): LiveStreamState {
  const queryClient = useQueryClient();
  const [connectionState, setConnectionState] = useState<StreamConnectionState>('connected');
  const [lastEventAt, setLastEventAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const wasDisconnectedRef = useRef(false);
  const onAlertEventRef = useRef(options?.onAlertEvent);

  useEffect(() => {
    onAlertEventRef.current = options?.onAlertEvent;
  }, [options?.onAlertEvent]);

  // Track elapsed silence when connected (DESIGN.md section 7: > 5 s shows "Data terakhir X dtk lalu")
  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!runId) {
      return;
    }

    const notifiedLevels = new Map<number, AlertLevel>();

    const invalidateRunQueries = (): void => {
      void queryClient.invalidateQueries({ queryKey: ['units', runId] });
      void queryClient.invalidateQueries({ queryKey: ['alerts', runId] });
      void queryClient.invalidateQueries({ queryKey: ['stats', runId] });
      void queryClient.invalidateQueries({ queryKey: ['predictions', runId] });
      void queryClient.invalidateQueries({ queryKey: ['readings', runId] });
    };

    if (isMockMode()) {
      const unsubscribe = mockEngine.subscribe(runId, {
        onUnitUpdate: (unit) => {
          applyUnitUpdate(queryClient, runId, unit);
          setLastEventAt(Date.now());
        },
        onAlert: (alert) => {
          applyAlertUpsert(queryClient, runId, alert, notifiedLevels, onAlertEventRef.current);
          setLastEventAt(Date.now());
        },
        onConnectionChange: (connected) => {
          if (!connected) {
            wasDisconnectedRef.current = true;
            setConnectionState('disconnected');
            return;
          }
          setConnectionState('connected');
          if (wasDisconnectedRef.current) {
            wasDisconnectedRef.current = false;
            invalidateRunQueries();
          }
        },
      });
      return unsubscribe;
    }

    let disposed = false;
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let backoffIndex = 0;

    const openStream = (): void => {
      if (disposed) {
        return;
      }

      const base =
        typeof import.meta.env.VITE_API_BASE_URL === 'string'
          ? import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '')
          : '';
      const url = `${base}/api/stream?run_id=${encodeURIComponent(runId)}`;
      source = new EventSource(url);

      source.onopen = () => {
        if (disposed) {
          return;
        }
        backoffIndex = 0;
        setConnectionState('connected');
        if (wasDisconnectedRef.current) {
          wasDisconnectedRef.current = false;
          invalidateRunQueries();
        }
      };

      source.addEventListener('unit_update', (evt) => {
        if (disposed) {
          return;
        }
        try {
          const parsed: unknown = JSON.parse((evt as MessageEvent<string>).data);
          if (isUnitSummary(parsed)) {
            applyUnitUpdate(queryClient, runId, parsed);
            setLastEventAt(Date.now());
          }
        } catch {
          // Ignore malformed event
        }
      });

      source.addEventListener('alert', (evt) => {
        if (disposed) {
          return;
        }
        try {
          const parsed: unknown = JSON.parse((evt as MessageEvent<string>).data);
          if (isAlert(parsed)) {
            applyAlertUpsert(queryClient, runId, parsed, notifiedLevels, onAlertEventRef.current);
            setLastEventAt(Date.now());
          }
        } catch {
          // Ignore malformed event
        }
      });

      source.onerror = () => {
        if (disposed) {
          return;
        }
        wasDisconnectedRef.current = true;
        setConnectionState('disconnected');

        // Per DESIGN.md section 7: if readyState is CLOSED (e.g. non-200), recreate with 1..30s backoff
        if (source && source.readyState === EventSource.CLOSED) {
          source.close();
          source = null;
          const delay =
            BACKOFF_SCHEDULE_MS[Math.min(backoffIndex, BACKOFF_SCHEDULE_MS.length - 1)] ?? 30000;
          backoffIndex += 1;
          retryTimer = setTimeout(openStream, delay);
        }
      };
    };

    openStream();

    return () => {
      disposed = true;
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
      }
      source?.close();
    };
  }, [queryClient, runId]);

  const elapsedSec =
    connectionState === 'connected' && lastEventAt !== null
      ? Math.floor((nowMs - lastEventAt) / 1000)
      : null;
  const staleSeconds = elapsedSec !== null && elapsedSec >= 5 ? elapsedSec : null;

  return { connectionState, lastEventAt, staleSeconds };
}
