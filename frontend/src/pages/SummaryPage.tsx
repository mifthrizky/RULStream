import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertList } from '@/components/AlertList';
import { FleetHero } from '@/components/FleetHero';
import {
  DatabaseUnavailableView,
  EmptyRunView,
  SummarySkeleton,
  ValidationErrorView,
} from '@/components/StateViews';
import { SystemHealth } from '@/components/SystemHealth';
import { UnitTable, type UnitStatusFilter } from '@/components/UnitTable';
import { ApiClientError, fetchAlerts, fetchStats, fetchUnits } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { StreamConnectionState } from '@/lib/types';

interface SummaryPageProps {
  runId: string | undefined;
  runsLoading: boolean;
  runsEmpty: boolean;
  runsError: Error | null;
  connectionState: StreamConnectionState;
  onRetryAll: () => void;
  onResetFilters: () => void;
}

export function SummaryPage({
  runId,
  runsLoading,
  runsEmpty,
  runsError,
  connectionState,
  onRetryAll,
  onResetFilters,
}: SummaryPageProps) {
  const { t } = useI18n();
  const [statusFilter, setStatusFilter] = useState<UnitStatusFilter>('ALL');

  const enabled = Boolean(runId);

  const unitsQuery = useQuery({
    queryKey: ['units', runId],
    queryFn: () => fetchUnits(runId),
    enabled,
    retry: false,
  });

  const alertsQuery = useQuery({
    queryKey: ['alerts', runId],
    queryFn: () => fetchAlerts({ runId }),
    enabled,
    retry: false,
  });

  const statsQuery = useQuery({
    queryKey: ['stats', runId],
    queryFn: () => fetchStats(runId),
    enabled,
    refetchInterval: 5000,
    retry: false,
  });

  const activeError = runsError ?? unitsQuery.error ?? alertsQuery.error ?? statsQuery.error;

  const handleRetry = (): void => {
    onRetryAll();
    void unitsQuery.refetch();
    void alertsQuery.refetch();
    void statsQuery.refetch();
  };

  const handleReset = (): void => {
    setStatusFilter('ALL');
    onResetFilters();
  };

  if (activeError) {
    if (activeError instanceof ApiClientError && activeError.status === 422) {
      return <ValidationErrorView message={activeError.message} onResetFilter={handleReset} />;
    }
    return (
      <DatabaseUnavailableView
        onRetry={handleRetry}
        isRetrying={unitsQuery.isFetching || alertsQuery.isFetching}
      />
    );
  }

  const isFirstLoad = runsLoading || (enabled && (unitsQuery.isLoading || statsQuery.isLoading));
  if (isFirstLoad) {
    return <SummarySkeleton />;
  }

  const units = unitsQuery.data ?? [];
  const alerts = alertsQuery.data ?? [];

  if (runsEmpty || units.length === 0) {
    return <EmptyRunView />;
  }

  const dimmed = connectionState === 'disconnected';

  return (
    <div className="space-y-[14px]">
      <h1 className="sr-only">{t.header.titleSummary}</h1>

      {/* Row 1: Hero (8 cols) + SystemHealth (4 cols) on >= 1180px */}
      <div className="grid grid-cols-1 gap-[14px] min-[1180px]:grid-cols-12">
        <div className="min-[1180px]:col-span-8">
          <FleetHero units={units} dimmed={dimmed} />
        </div>
        <div className="min-[1180px]:col-span-4">
          <SystemHealth stats={statsQuery.data} dimmed={dimmed} />
        </div>
      </div>

      {/* Row 2: UnitTable (7 cols) + AlertList (5 cols) on >= 1180px */}
      <div className="grid grid-cols-1 gap-[14px] min-[1180px]:grid-cols-12">
        <div className="min-[1180px]:col-span-7">
          <UnitTable
            units={units}
            statusFilter={statusFilter}
            onChangeStatusFilter={setStatusFilter}
            dimmed={dimmed}
          />
        </div>
        <div className="min-[1180px]:col-span-5">
          <AlertList alerts={alerts} dimmed={dimmed} />
        </div>
      </div>
    </div>
  );
}
