import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FlaskConical, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router';
import { isMockMode } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { mockEngine } from '@/lib/mockEngine';
import type { MockScenario } from '@/lib/types';
import { cn } from '@/lib/utils';

export function MockScenarioBar() {
  const [scenario, setScenario] = useState<MockScenario>(() => mockEngine.getScenario());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { t } = useI18n();

  useEffect(() => {
    return mockEngine.subscribeScenario(setScenario);
  }, []);

  if (!isMockMode()) {
    return null;
  }

  const scenarios: ReadonlyArray<{ id: MockScenario; label: string }> = [
    { id: 'live', label: t.mockBar.live },
    { id: 'empty', label: t.mockBar.empty },
    { id: 'sse_disconnected', label: t.mockBar.sseDisconnected },
    { id: 'invalid_422', label: t.mockBar.invalid422 },
    { id: 'db_down', label: t.mockBar.dbDown },
  ];

  const handleSelect = (next: MockScenario): void => {
    mockEngine.setScenario(next);
    void queryClient.invalidateQueries();
  };

  const handleReset = (): void => {
    mockEngine.reset();
    void queryClient.invalidateQueries();
    navigate('/ringkasan');
  };

  return (
    <footer className="border-t border-border bg-card/80">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[12.5px] sm:px-6">
        <div className="flex items-center gap-2 text-muted-foreground">
          <FlaskConical className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span className="font-bold text-foreground">{t.mockBar.title}</span>
          <span className="hidden md:inline">{t.mockBar.hint}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {scenarios.map((item) => {
            const active = scenario === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={cn(
                  'rounded-[8px] border px-2.5 py-1 text-[12px] font-semibold transition-colors duration-150 cursor-pointer',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-muted text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => navigate('/units/999')}
            className="rounded-[8px] border border-border bg-muted px-2.5 py-1 text-[12px] font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground cursor-pointer"
          >
            {t.mockBar.unit404}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-[8px] border border-border bg-muted px-2.5 py-1 text-[12px] font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            {t.mockBar.reset}
          </button>
        </div>
      </div>
    </footer>
  );
}
