import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router';
import { AlertToastStack, type AlertToastItem } from '@/components/AlertToastStack';
import { AppHeader } from '@/components/AppHeader';
import { AppSidebar } from '@/components/AppSidebar';
import { MockScenarioBar } from '@/components/MockScenarioBar';
import { alertReadKey } from '@/components/NotificationMenu';
import { LATEST_RUN_VALUE } from '@/components/RunSelect';
import { WelcomeModal } from '@/components/WelcomeModal';
import { playAlertChime, playConfirmPing, unlockAlertAudio } from '@/lib/alertSound';
import { fetchAlerts, fetchRuns, fetchUnits, isMockMode } from '@/lib/api';
import { I18nProvider, useI18n } from '@/lib/i18n';
import { mockEngine } from '@/lib/mockEngine';
import { createAppQueryClient } from '@/lib/queryClient';
import type { Alert, AlertLevel } from '@/lib/types';
import { useLiveStream } from '@/lib/useLiveStream';
import { AboutPage } from '@/pages/AboutPage';
import { SummaryPage } from '@/pages/SummaryPage';
import { UnitDetailPage } from '@/pages/UnitDetailPage';

const THEME_STORAGE_KEY = 'rulstream-theme';
const SIDEBAR_STORAGE_KEY = 'rulstream-sidebar';
const NOTIF_STORAGE_KEY = 'rulstream-notifications';
const WELCOME_STORAGE_KEY = 'rulstream-welcome-seen';
const MAX_VISIBLE_TOASTS = 3;

function readInitialWelcomeOpen(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

function readInitialNotificationsEnabled(): boolean {
  try {
    const stored = window.localStorage.getItem(NOTIF_STORAGE_KEY);
    if (stored === 'off') {
      return false;
    }
    if (stored === 'on') {
      return true;
    }
  } catch {
    // Ignore storage access errors
  }
  return true;
}

function readInitialTheme(): 'dark' | 'light' {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'dark';
}

function readInitialSidebarOpen(): boolean {
  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (stored === 'closed') {
      return false;
    }
    if (stored === 'open') {
      return true;
    }
  } catch {
    // Ignore storage access errors
  }
  return true;
}

function DashboardLayout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [theme, setTheme] = useState<'dark' | 'light'>(readInitialTheme);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(readInitialSidebarOpen);
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(readInitialWelcomeOpen);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(
    readInitialNotificationsEnabled,
  );
  const [readAlertLevels, setReadAlertLevels] = useState<Record<string, AlertLevel>>({});
  const [toasts, setToasts] = useState<AlertToastItem[]>([]);
  const [runChoice, setRunChoice] = useState<string>(LATEST_RUN_VALUE);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const toastSeqRef = useRef(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(NOTIF_STORAGE_KEY, soundEnabled ? 'on' : 'off');
    } catch {
      // Ignore storage access errors
    }
  }, [soundEnabled]);

  // Unlock browser Web Audio on the first user gesture so live alert chimes play cleanly
  useEffect(() => {
    const unlock = (): void => {
      unlockAlertAudio();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const handleToggleSound = useCallback((): void => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        unlockAlertAudio();
        playConfirmPing();
      } else {
        setToasts([]);
      }
      return next;
    });
  }, []);

  const handleMarkAlertRead = useCallback((alert: Alert): void => {
    setReadAlertLevels((prev) => ({
      ...prev,
      [alertReadKey(alert)]: alert.level,
    }));
  }, []);

  const handleDismissToast = useCallback((toastId: string): void => {
    setToasts((prev) => prev.filter((item) => item.toastId !== toastId));
  }, []);

  const handleCloseWelcome = useCallback((): void => {
    setWelcomeOpen(false);
    try {
      window.localStorage.setItem(WELCOME_STORAGE_KEY, '1');
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleStartMonitoring = useCallback((): void => {
    handleCloseWelcome();
    navigate('/ringkasan');
  }, [handleCloseWelcome, navigate]);

  const handleAlertEvent = useCallback(
    (alert: Alert, kind: 'new' | 'escalated'): void => {
      if (!soundEnabled) {
        return;
      }
      playAlertChime(alert.level);
      toastSeqRef.current += 1;
      const toastId = `alert-${alert.id}-${alert.level}-${toastSeqRef.current}`;
      const nextItem: AlertToastItem = {
        toastId,
        alert,
        kind,
        createdAtMs: Date.now(),
      };
      setToasts((prev) => {
        // Replace any older toast for the same unit so escalations stay clean
        const deduped = prev.filter((item) => item.alert.unit_id !== alert.unit_id);
        return [nextItem, ...deduped].slice(0, MAX_VISIBLE_TOASTS);
      });
    },
    [soundEnabled],
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, sidebarOpen ? 'open' : 'closed');
    } catch {
      // Ignore storage access errors
    }
  }, [sidebarOpen]);

  const runsQuery = useQuery({
    queryKey: ['runs'],
    queryFn: fetchRuns,
    refetchInterval: 5000,
    retry: false,
  });

  const runs = useMemo(() => runsQuery.data ?? [], [runsQuery.data]);

  const resolvedRunId = useMemo(() => {
    if (runChoice === LATEST_RUN_VALUE) {
      return runs[0]?.run_id;
    }
    if (runs.some((r) => r.run_id === runChoice)) {
      return runChoice;
    }
    return runs[0]?.run_id;
  }, [runChoice, runs]);

  const sidebarUnitsQuery = useQuery({
    queryKey: ['units', resolvedRunId],
    queryFn: () => fetchUnits(resolvedRunId),
    enabled: Boolean(resolvedRunId),
    retry: false,
  });

  const headerAlertsQuery = useQuery({
    queryKey: ['alerts', resolvedRunId],
    queryFn: () => fetchAlerts({ runId: resolvedRunId }),
    enabled: Boolean(resolvedRunId),
    retry: false,
  });

  const activeAlerts = useMemo(() => headerAlertsQuery.data ?? [], [headerAlertsQuery.data]);

  const handleMarkAllAlertsRead = useCallback((): void => {
    setReadAlertLevels((prev) => {
      const next = { ...prev };
      for (const alert of activeAlerts) {
        next[alertReadKey(alert)] = alert.level;
      }
      return next;
    });
  }, [activeAlerts]);

  const { connectionState, staleSeconds } = useLiveStream(resolvedRunId, {
    onAlertEvent: handleAlertEvent,
  });

  const handleResetFilters = (): void => {
    setRunChoice(LATEST_RUN_VALUE);
    if (isMockMode() && mockEngine.getScenario() === 'invalid_422') {
      mockEngine.setScenario('live');
    }
    void queryClient.invalidateQueries();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[11px] focus:bg-primary focus:px-3 py-1.5 text-[13px] font-bold text-primary-foreground"
      >
        {t.skipToContent}
      </a>

      {/* Full-width top header (shifts inner content right by 240px when expanded sidebar is docked) */}
      <AppHeader
        runs={runs}
        selectedRunChoice={runChoice}
        onSelectRunChoice={setRunChoice}
        connectionState={connectionState}
        staleSeconds={staleSeconds}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        alerts={activeAlerts}
        readAlertLevels={readAlertLevels}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onMarkAlertRead={handleMarkAlertRead}
        onMarkAllAlertsRead={handleMarkAllAlertsRead}
        sidebarOpen={sidebarOpen}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      <AlertToastStack toasts={toasts} onDismiss={handleDismissToast} />

      <WelcomeModal
        open={welcomeOpen}
        onClose={handleCloseWelcome}
        onStartMonitoring={handleStartMonitoring}
      />

      <div className="flex flex-1">
        <AppSidebar
          units={sidebarUnitsQuery.data ?? []}
          desktopOpen={sidebarOpen}
          onExpandDesktop={() => setSidebarOpen(true)}
          onCollapseDesktop={() => setSidebarOpen(false)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <main
            id="main-content"
            className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6"
          >
            <Routes>
              <Route path="/" element={<AboutPage onOpenWelcome={() => setWelcomeOpen(true)} />} />
              <Route
                path="/ringkasan"
                element={
                  <SummaryPage
                    runId={resolvedRunId}
                    runsLoading={runsQuery.isLoading}
                    runsEmpty={!runsQuery.isLoading && runs.length === 0}
                    runsError={runsQuery.error}
                    connectionState={connectionState}
                    onRetryAll={() => {
                      void runsQuery.refetch();
                    }}
                    onResetFilters={handleResetFilters}
                  />
                }
              />
              <Route
                path="/units/:unitId"
                element={
                  <UnitDetailPage
                    runId={resolvedRunId}
                    runsLoading={runsQuery.isLoading}
                    runsError={runsQuery.error}
                    connectionState={connectionState}
                    onRetryAll={() => {
                      void runsQuery.refetch();
                    }}
                    onResetFilters={handleResetFilters}
                  />
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>

          <MockScenarioBar />
        </div>
      </div>
    </div>
  );
}

export function DashboardShell() {
  return (
    <I18nProvider>
      <DashboardLayout />
    </I18nProvider>
  );
}

const defaultQueryClient = createAppQueryClient();

export default function App() {
  return (
    <QueryClientProvider client={defaultQueryClient}>
      <BrowserRouter>
        <DashboardShell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
