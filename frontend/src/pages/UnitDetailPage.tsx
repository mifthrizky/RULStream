import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { MaintenanceCard } from '@/components/MaintenanceCard';
import { RulTrendChart } from '@/components/RulTrendChart';
import { SensorChart } from '@/components/SensorChart';
import {
  DatabaseUnavailableView,
  UnitDetailSkeleton,
  UnitNotFoundView,
  ValidationErrorView,
} from '@/components/StateViews';
import { StatusPill } from '@/components/StatusPill';
import {
  ApiClientError,
  fetchAlerts,
  fetchUnitPredictions,
  fetchUnitReadings,
  fetchUnits,
} from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { DEFAULT_SENSORS, MAX_SELECTED_SENSORS } from '@/lib/sensors';
import type { Status, StreamConnectionState } from '@/lib/types';
import { cn } from '@/lib/utils';

interface UnitDetailPageProps {
  runId: string | undefined;
  runsLoading: boolean;
  runsError: Error | null;
  connectionState: StreamConnectionState;
  onRetryAll: () => void;
  onResetFilters: () => void;
}

export function UnitDetailPage({
  runId,
  runsLoading,
  runsError,
  connectionState,
  onRetryAll,
  onResetFilters,
}: UnitDetailPageProps) {
  const { t } = useI18n();
  const { unitId: rawUnitId = '' } = useParams<{ unitId: string }>();
  const parsedUnitId = /^\d+$/.test(rawUnitId) ? Number(rawUnitId) : NaN;
  const isValidUnitId = Number.isInteger(parsedUnitId) && parsedUnitId > 0;

  const [selectedSensors, setSelectedSensors] = useState<string[]>([...DEFAULT_SENSORS]);

  const queryEnabled = isValidUnitId && Boolean(runId);

  const unitsQuery = useQuery({
    queryKey: ['units', runId],
    queryFn: () => fetchUnits(runId),
    enabled: queryEnabled,
    retry: false,
  });

  const predictionsQuery = useQuery({
    queryKey: ['predictions', runId, parsedUnitId],
    queryFn: () => fetchUnitPredictions(parsedUnitId, { runId, limit: 200 }),
    enabled: queryEnabled,
    retry: false,
  });

  const readingsQuery = useQuery({
    queryKey: ['readings', runId, parsedUnitId, selectedSensors],
    queryFn: () =>
      fetchUnitReadings(parsedUnitId, {
        runId,
        sensors: selectedSensors,
        limit: 200,
      }),
    enabled: queryEnabled,
    placeholderData: keepPreviousData,
    retry: false,
  });

  const alertsQuery = useQuery({
    queryKey: ['alerts', runId],
    queryFn: () => fetchAlerts({ runId }),
    enabled: queryEnabled,
    retry: false,
  });

  const handleToggleSensor = (sensorId: string): void => {
    setSelectedSensors((prev) => {
      if (prev.includes(sensorId)) {
        return prev.filter((id) => id !== sensorId);
      }
      if (prev.length >= MAX_SELECTED_SENSORS) {
        return prev;
      }
      return [...prev, sensorId];
    });
  };

  const handleResetFilters = (): void => {
    setSelectedSensors([...DEFAULT_SENSORS]);
    onResetFilters();
  };

  const unitSummary = useMemo(
    () => unitsQuery.data?.find((u) => u.unit_id === parsedUnitId),
    [unitsQuery.data, parsedUnitId],
  );

  const unitAlert = useMemo(
    () => alertsQuery.data?.find((a) => a.unit_id === parsedUnitId) ?? null,
    [alertsQuery.data, parsedUnitId],
  );

  if (!isValidUnitId) {
    return (
      <div className="space-y-[14px]">
        <Link
          to="/ringkasan"
          className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.unitDetail.backToSummary}
        </Link>
        <ValidationErrorView
          message={t.unitDetail.invalidUnitParam(rawUnitId)}
          onResetFilter={handleResetFilters}
        />
      </div>
    );
  }

  const activeError =
    runsError ?? predictionsQuery.error ?? readingsQuery.error ?? unitsQuery.error ?? alertsQuery.error;

  if (activeError instanceof ApiClientError && activeError.status === 404) {
    return <UnitNotFoundView />;
  }

  if (activeError instanceof ApiClientError && activeError.status === 422) {
    return (
      <div className="space-y-[14px]">
        <Link
          to="/ringkasan"
          className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.unitDetail.backToSummary}
        </Link>
        <ValidationErrorView message={activeError.message} onResetFilter={handleResetFilters} />
      </div>
    );
  }

  if (activeError) {
    return (
      <div className="space-y-[14px]">
        <Link
          to="/ringkasan"
          className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.unitDetail.backToSummary}
        </Link>
        <DatabaseUnavailableView
          onRetry={() => {
            onRetryAll();
            void unitsQuery.refetch();
            void predictionsQuery.refetch();
            void readingsQuery.refetch();
            void alertsQuery.refetch();
          }}
          isRetrying={predictionsQuery.isFetching || readingsQuery.isFetching}
        />
      </div>
    );
  }

  if (runsLoading || (queryEnabled && (predictionsQuery.isLoading || readingsQuery.isLoading))) {
    return <UnitDetailSkeleton />;
  }

  if (!runId) {
    return <UnitNotFoundView />;
  }

  const predictions = predictionsQuery.data ?? [];
  const readings = readingsQuery.data ?? [];
  const latestPred = predictions[predictions.length - 1];
  const latestReading = readings[readings.length - 1];

  const currentCycle = unitSummary?.cycle ?? latestReading?.cycle ?? 0;
  const currentStatus: Status =
    unitSummary?.status ?? (latestPred ? latestPred.risk_level : 'WARMING_UP');
  const currentRul: number | null =
    currentStatus === 'WARMING_UP' ? null : (unitSummary?.rul_pred ?? latestPred?.rul_pred ?? null);

  const dimmed = connectionState === 'disconnected';

  return (
    <div className={cn('space-y-[14px] transition-opacity duration-150', dimmed && 'opacity-65')}>
      {/* Header row */}
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/ringkasan"
          className="inline-flex items-center gap-1.5 rounded-[11px] border border-border bg-card px-3 py-1.5 text-[13.5px] font-semibold text-foreground transition-colors duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.unitDetail.backToSummary}
        </Link>
        <h1 className="text-[28px] leading-[32px] font-extrabold tracking-[-0.035em] text-foreground">
          Unit {parsedUnitId}
        </h1>
        <StatusPill status={currentStatus} />
      </div>

      {/* Top 2-column row: Hero RUL slab + Unit Alert card */}
      <div className="grid grid-cols-1 gap-[14px] md:grid-cols-2">
        <section
          aria-label={t.unitDetail.summaryRulAria}
          className="hero-slab flex flex-col justify-between gap-4 p-5"
        >
          <p className="text-[12.5px] font-semibold text-hero-foreground/75">
            {t.unitDetail.latestRulPrediction}
          </p>

          {currentStatus === 'WARMING_UP' || currentRul === null ? (
            <div className="space-y-1">
              <p className="text-[44px] font-extrabold leading-none tracking-[-0.04em] sm:text-[56px]">
                —
              </p>
              <p className="text-[14.5px] font-semibold text-hero-foreground/80">
                {t.unitTable.warmingUpCycle(currentCycle)}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-[44px] font-extrabold leading-none tracking-[-0.04em] sm:text-[56px]">
                  {currentRul.toFixed(1)}
                </span>
                <span className="text-[16px] font-semibold text-hero-foreground/80">
                  {t.hero.cyclesLeft}
                </span>
              </div>
              <p className="text-[13.5px] text-hero-foreground/70">Cycle {currentCycle}</p>
            </div>
          )}
        </section>

        <section
          aria-label={t.unitDetail.unitAlertAria}
          className="surface-card flex flex-col justify-between gap-4 p-5"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[15.5px] font-extrabold tracking-[-0.02em] text-foreground">
              {t.alertList.title}
            </h2>
            <span className="text-[12.5px] font-semibold text-muted-foreground">
              {t.alertList.highestLevel}
            </span>
          </div>

          {unitAlert === null ? (
            <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-border px-4 py-6 text-center text-[13.5px] text-muted-foreground">
              {t.alertList.empty}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <StatusPill status={unitAlert.level} />
                <span className="text-[12.5px] text-muted-foreground">
                  Cycle {unitAlert.first_cycle}–{unitAlert.last_cycle}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-[12px] bg-muted/70 p-3 text-[13.5px]">
                <div>
                  <dt className="text-[12.5px] text-muted-foreground">
                    {t.unitDetail.rulAtOpenLabel}
                  </dt>
                  <dd className="mt-0.5 font-extrabold text-foreground">
                    {unitAlert.rul_at_open.toFixed(1)} cycle
                  </dd>
                </div>
                <div>
                  <dt className="text-[12.5px] text-muted-foreground">
                    {t.unitDetail.latestRulLabel}
                  </dt>
                  <dd className="mt-0.5 font-extrabold text-foreground">
                    {unitAlert.latest_rul.toFixed(1)} cycle
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </section>
      </div>

      {/* Panduan Maintenance & Siklus Hidup Mesin */}
      <MaintenanceCard
        status={currentStatus}
        currentRul={currentRul}
        currentCycle={currentCycle}
        predictions={predictions}
        unitAlert={unitAlert}
      />

      {/* Tren RUL */}
      <RulTrendChart
        predictions={predictions}
        currentCycle={currentCycle}
        isWarmingUp={currentStatus === 'WARMING_UP'}
      />

      {/* Sensor */}
      <SensorChart
        readings={readings}
        selectedSensors={selectedSensors}
        onToggleSensor={handleToggleSensor}
      />
    </div>
  );
}
