import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  Radio,
  Wrench,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface WelcomeModalProps {
  open: boolean;
  onClose: () => void;
  onStartMonitoring: () => void;
}

const STEP_ICONS = [
  [Activity, Wrench],
  [Radio, Bell],
] as const;

export function WelcomeModal({ open, onClose, onStartMonitoring }: WelcomeModalProps) {
  const { t } = useI18n();
  const [pageIndex, setPageIndex] = useState(0);
  const totalPages = t.welcome.pages.length;

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (evt: KeyboardEvent): void => {
      if (evt.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const safeIndex = Math.min(pageIndex, totalPages - 1);
  const currentPage = t.welcome.pages[safeIndex];
  const currentIcons = STEP_ICONS[safeIndex] ?? STEP_ICONS[0];
  const isLastPage = safeIndex === totalPages - 1;

  const handleClose = (): void => {
    setPageIndex(0);
    onClose();
  };

  const handleFinish = (): void => {
    setPageIndex(0);
    onStartMonitoring();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.welcome.dialogAria}
        onClick={(evt) => evt.stopPropagation()}
        className="modal-pop relative w-full max-w-[540px] overflow-hidden rounded-[20px] border border-border bg-card text-card-foreground shadow-[0_24px_64px_rgb(7_36_39/0.45)]"
      >
        <div className="space-y-5 p-6 sm:p-7">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="text-[24px] leading-tight font-extrabold tracking-[-0.03em] text-foreground sm:text-[26px]">
                {t.welcome.titlePrefix}{' '}
                <span className="border-b-2 border-primary/70 pb-0.5 text-primary">
                  {t.welcome.titleBrand}
                </span>
              </h2>
              <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                {t.welcome.subtitle}
              </p>
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label={t.welcome.closeAria}
              className="rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <X className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
          </div>

          {/* 2 Step Blocks (inspired by reference card layout) */}
          {currentPage && (
            <div className="space-y-3">
              {currentPage.items.map((item, idx) => {
                const StepIcon = currentIcons[idx] ?? Activity;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3.5 rounded-[14px] border border-dashed border-border bg-background/65 p-4"
                  >
                    <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
                      <StepIcon className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-[14.5px] font-extrabold tracking-[-0.015em] text-foreground">
                        {item.title}
                      </h3>
                      <p className="text-[13px] leading-relaxed text-muted-foreground">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}

              {/* Highlighted takeaway callout box */}
              <div className="space-y-1 rounded-[12px] border border-border bg-muted/65 px-4 py-3.5 text-[13px] leading-relaxed">
                <p className="font-extrabold text-foreground">{currentPage.calloutTitle}</p>
                <p className="text-muted-foreground">{currentPage.calloutBody}</p>
              </div>
            </div>
          )}

          {/* Footer: step counter, pagination dots, navigation actions */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[12.5px] font-semibold text-muted-foreground">
              {t.welcome.stepCounter(safeIndex + 1, totalPages)}
            </span>

            <div className="flex items-center gap-3">
              {/* Pagination dots */}
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Steps">
                {t.welcome.pages.map((_, idx) => {
                  const active = idx === safeIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={t.welcome.stepCounter(idx + 1, totalPages)}
                      onClick={() => setPageIndex(idx)}
                      className={cn(
                        'h-2.5 rounded-full transition-all duration-200 cursor-pointer',
                        active
                          ? 'w-5 bg-primary'
                          : 'w-2.5 bg-muted-foreground/35 hover:bg-muted-foreground/60',
                      )}
                    />
                  );
                })}
              </div>

              {safeIndex > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPageIndex((prev) => Math.max(0, prev - 1))}
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.welcome.backBtn}
                </Button>
              )}

              {isLastPage ? (
                <Button type="button" variant="default" size="sm" onClick={handleFinish}>
                  {t.welcome.startBtn}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => setPageIndex((prev) => Math.min(totalPages - 1, prev + 1))}
                >
                  {t.welcome.nextBtn}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
