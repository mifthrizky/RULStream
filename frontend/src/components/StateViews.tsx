import { AlertCircle, ArrowLeft, Database, RefreshCw, SearchX } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

export function SummarySkeleton() {
  const { t } = useI18n();
  return (
    <div aria-label={t.states.loadingSummary} className="space-y-[14px]">
      <div className="grid grid-cols-1 gap-[14px] min-[1180px]:grid-cols-12">
        <div className="surface-card h-48 p-5 min-[1180px]:col-span-8">
          <div className="h-4 w-44 rounded bg-muted" />
          <div className="mt-4 h-12 w-56 rounded bg-muted" />
          <div className="mt-8 h-2.5 w-full rounded-full bg-muted" />
        </div>
        <div className="surface-card h-48 p-5 min-[1180px]:col-span-4">
          <div className="h-4 w-36 rounded bg-muted" />
          <div className="mt-5 space-y-3">
            <div className="h-5 w-full rounded bg-muted" />
            <div className="h-5 w-full rounded bg-muted" />
            <div className="h-5 w-full rounded bg-muted" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-[14px] min-[1180px]:grid-cols-12">
        <div className="surface-card h-72 p-5 min-[1180px]:col-span-7">
          <div className="h-4 w-28 rounded bg-muted" />
          <div className="mt-5 space-y-3">
            <div className="h-9 w-full rounded bg-muted" />
            <div className="h-9 w-full rounded bg-muted" />
            <div className="h-9 w-full rounded bg-muted" />
            <div className="h-9 w-full rounded bg-muted" />
          </div>
        </div>
        <div className="surface-card h-72 p-5 min-[1180px]:col-span-5">
          <div className="h-4 w-28 rounded bg-muted" />
          <div className="mt-5 space-y-3">
            <div className="h-14 w-full rounded bg-muted" />
            <div className="h-14 w-full rounded bg-muted" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function UnitDetailSkeleton() {
  const { t } = useI18n();
  return (
    <div aria-label={t.states.loadingDetail} className="space-y-[14px]">
      <div className="h-8 w-52 rounded bg-muted" />
      <div className="grid grid-cols-1 gap-[14px] md:grid-cols-2">
        <div className="surface-card h-40 p-5" />
        <div className="surface-card h-40 p-5" />
      </div>
      <div className="surface-card h-80 p-5" />
      <div className="surface-card h-64 p-5" />
    </div>
  );
}

export function EmptyRunView() {
  const { t } = useI18n();
  return (
    <section className="surface-card flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-muted text-muted-foreground">
        <Database className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-[18px] font-extrabold tracking-[-0.02em] text-foreground">
        {t.states.emptyTitle}
      </h1>
      <p className="mt-1.5 max-w-md text-[13.5px] text-muted-foreground">
        {t.states.emptyDesc}
      </p>
    </section>
  );
}

export function UnitNotFoundView() {
  const { t } = useI18n();
  return (
    <section className="surface-card flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-muted text-muted-foreground">
        <SearchX className="h-5 w-5" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-[22px] font-extrabold tracking-[-0.03em] text-foreground">
        {t.states.unitNotFoundTitle}
      </h1>
      <p className="mt-1.5 max-w-md text-[13.5px] text-muted-foreground">
        {t.states.unitNotFoundDesc}
      </p>
      <Button asChild variant="outline" className="mt-5">
        <Link to="/ringkasan">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.unitDetail.backToSummary}
        </Link>
      </Button>
    </section>
  );
}

interface ValidationErrorViewProps {
  message: string;
  onResetFilter: () => void;
}

export function ValidationErrorView({ message, onResetFilter }: ValidationErrorViewProps) {
  const { t } = useI18n();
  return (
    <section
      role="alert"
      className="surface-card flex flex-col items-start justify-between gap-4 border-warning/40 p-5 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-[10px] bg-warning-bg p-2 text-warning">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-[15.5px] font-extrabold text-foreground">
            {t.states.invalidParamTitle}
          </h2>
          <p className="mt-0.5 text-[13.5px] text-muted-foreground">{message}</p>
        </div>
      </div>
      <Button type="button" variant="outline" onClick={onResetFilter}>
        {t.states.resetFilter}
      </Button>
    </section>
  );
}

interface DatabaseUnavailableViewProps {
  onRetry: () => void;
  isRetrying?: boolean;
}

export function DatabaseUnavailableView({
  onRetry,
  isRetrying = false,
}: DatabaseUnavailableViewProps) {
  const { t } = useI18n();
  return (
    <section
      role="alert"
      className="surface-card flex flex-col items-start justify-between gap-4 border-critical/40 p-5 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-[10px] bg-critical-bg p-2 text-critical">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-[15.5px] font-extrabold text-foreground">
            {t.states.dbUnavailableTitle}
          </h2>
          <p className="mt-0.5 text-[13.5px] text-muted-foreground">
            {t.states.dbUnavailableDesc}
          </p>
        </div>
      </div>
      <Button type="button" variant="default" onClick={onRetry} disabled={isRetrying}>
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        {t.states.retry}
      </Button>
    </section>
  );
}
