import { CircleCheck, Hourglass, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { Status } from '@/lib/types';
import { cn } from '@/lib/utils';

interface StatusPillProps {
  status: Status;
  className?: string;
}

const STATUS_META: Record<
  Status,
  {
    label: string;
    icon: typeof OctagonAlert;
    classes: string;
  }
> = {
  CRITICAL: {
    label: 'Critical',
    icon: OctagonAlert,
    classes: 'bg-critical-bg text-critical',
  },
  WARNING: {
    label: 'Warning',
    icon: TriangleAlert,
    classes: 'bg-warning-bg text-warning',
  },
  NORMAL: {
    label: 'Normal',
    icon: CircleCheck,
    classes: 'bg-normal-bg text-normal',
  },
  WARMING_UP: {
    label: 'Warming up',
    icon: Hourglass,
    classes: 'bg-muted text-muted-foreground',
  },
};

export function StatusPill({ status, className }: StatusPillProps) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[12.5px] font-bold leading-none whitespace-nowrap',
        meta.classes,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
