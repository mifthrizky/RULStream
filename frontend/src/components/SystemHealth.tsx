import { useI18n } from '@/lib/i18n';
import type { SystemStats } from '@/lib/types';
import { SLA_E2E_MS, SLA_INFERENCE_MS } from '@/lib/types';
import { cn } from '@/lib/utils';

interface SystemHealthProps {
  stats: SystemStats | undefined;
  dimmed: boolean;
}

function formatInference(ms: number | null): string {
  if (ms === null) {
    return '—';
  }
  return `${ms.toFixed(1)} ms`;
}

export function SystemHealth({ stats, dimmed }: SystemHealthProps) {
  const { t } = useI18n();
  const infMs = stats?.p95_inference_ms ?? null;
  const e2eMs = stats?.p95_e2e_ms ?? null;
  const rejected = stats?.rejected_last_hour;

  const infMissed = infMs !== null && infMs >= SLA_INFERENCE_MS;
  const e2eMissed = e2eMs !== null && e2eMs >= SLA_E2E_MS;

  const formatE2e = (ms: number | null): string => {
    if (ms === null) {
      return '—';
    }
    if (ms >= 1000) {
      return `${(ms / 1000).toFixed(2)} ${t.health.secShort}`;
    }
    return `${Math.round(ms)} ms`;
  };

  return (
    <section
      aria-label={t.health.title}
      className={cn(
        'surface-card flex h-full flex-col justify-between gap-4 p-5 transition-opacity duration-150',
        dimmed && 'opacity-65',
      )}
    >
      <h2 className="text-[15.5px] font-extrabold tracking-[-0.02em] text-foreground">
        {t.health.title}
      </h2>

      <dl className="divide-y divide-border">
        <div className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0">
          <div>
            <dt className="text-[14.5px] font-medium text-foreground">{t.health.p95Inference}</dt>
            <p className="text-[12.5px] text-muted-foreground">{t.health.targetInference}</p>
          </div>
          <dd
            className={cn(
              'text-[18px] font-extrabold tracking-[-0.02em]',
              infMissed ? 'text-warning' : 'text-foreground',
            )}
          >
            {formatInference(infMs)}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <div>
            <dt className="text-[14.5px] font-medium text-foreground">{t.health.p95E2e}</dt>
            <p className="text-[12.5px] text-muted-foreground">{t.health.targetE2e}</p>
          </div>
          <dd
            className={cn(
              'text-[18px] font-extrabold tracking-[-0.02em]',
              e2eMissed ? 'text-warning' : 'text-foreground',
            )}
          >
            {formatE2e(e2eMs)}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-3 pt-2.5">
          <div>
            <dt className="text-[14.5px] font-medium text-foreground">{t.health.rejected1h}</dt>
            <p className="text-[12.5px] text-muted-foreground">{t.health.invalidPayloads}</p>
          </div>
          <dd
            className={cn(
              'text-[18px] font-extrabold tracking-[-0.02em]',
              rejected !== undefined && rejected > 0 ? 'text-warning' : 'text-foreground',
            )}
          >
            {rejected !== undefined ? rejected : '—'}
          </dd>
        </div>
      </dl>
    </section>
  );
}
