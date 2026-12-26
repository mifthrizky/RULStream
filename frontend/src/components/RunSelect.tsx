import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useI18n } from '@/lib/i18n';
import type { RunSummary, StreamConnectionState } from '@/lib/types';
import { cn } from '@/lib/utils';

export const LATEST_RUN_VALUE = '__latest__';

interface RunSelectProps {
  runs: RunSummary[];
  selectedValue: string;
  onChange: (value: string) => void;
  connectionState: StreamConnectionState;
  staleSeconds: number | null;
}

export function RunSelect({
  runs,
  selectedValue,
  onChange,
  connectionState,
  staleSeconds,
}: RunSelectProps) {
  const { locale, t } = useI18n();
  const latestRun = runs[0];

  const formatStartedAt = (iso: string): string =>
    new Date(iso).toLocaleString(locale === 'id' ? 'id-ID' : 'en-US', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  const dotClass =
    connectionState === 'disconnected'
      ? 'bg-critical'
      : staleSeconds !== null
        ? 'bg-warning'
        : 'bg-normal';

  const statusTitle =
    connectionState === 'disconnected'
      ? t.connection.disconnected
      : staleSeconds !== null
        ? t.connection.stale(staleSeconds)
        : t.connection.connected;

  return (
    <Select
      value={selectedValue}
      onValueChange={onChange}
      disabled={runs.length === 0}
    >
      <SelectTrigger
        aria-label={t.runSelect.ariaLabel}
        title={statusTitle}
        className="h-9 min-w-[160px] rounded-full border-border/80 bg-card/80 px-3 shadow-none sm:min-w-[192px]"
      >
        <span
          aria-hidden="true"
          className={cn('h-2 w-2 shrink-0 rounded-full', dotClass)}
        />
        <SelectValue placeholder={t.runSelect.placeholder} />
      </SelectTrigger>
      <SelectContent>
        {latestRun && (
          <SelectItem value={LATEST_RUN_VALUE}>
            {t.runSelect.latest(latestRun.run_id.slice(0, 8))}
          </SelectItem>
        )}
        {runs.map((run) => (
          <SelectItem key={run.run_id} value={run.run_id}>
            {run.run_id.slice(0, 8)} ({formatStartedAt(run.started_at)})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
