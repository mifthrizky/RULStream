import { Languages, Menu, Moon, Sun } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { BrandMark } from '@/components/AppSidebar';
import { ConnectionIndicator } from '@/components/ConnectionIndicator';
import { NotificationMenu } from '@/components/NotificationMenu';
import { RunSelect } from '@/components/RunSelect';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Alert, AlertLevel, RunSummary, StreamConnectionState } from '@/lib/types';

interface AppHeaderProps {
  runs: RunSummary[];
  selectedRunChoice: string;
  onSelectRunChoice: (value: string) => void;
  connectionState: StreamConnectionState;
  staleSeconds: number | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  alerts: readonly Alert[];
  readAlertLevels: Readonly<Record<string, AlertLevel>>;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onMarkAlertRead: (alert: Alert) => void;
  onMarkAllAlertsRead: () => void;
  sidebarOpen: boolean;
  onOpenMobileMenu: () => void;
}

export function AppHeader({
  runs,
  selectedRunChoice,
  onSelectRunChoice,
  connectionState,
  staleSeconds,
  theme,
  onToggleTheme,
  alerts,
  readAlertLevels,
  soundEnabled,
  onToggleSound,
  onMarkAlertRead,
  onMarkAllAlertsRead,
  sidebarOpen,
  onOpenMobileMenu,
}: AppHeaderProps) {
  const location = useLocation();
  const { locale, t, toggleLocale } = useI18n();

  let pageTitle = 'RULStream';
  if (location.pathname === '/') {
    pageTitle = t.header.titleAbout;
  } else if (location.pathname === '/ringkasan') {
    pageTitle = t.header.titleSummary;
  } else {
    const unitMatch = /^\/units\/(.+)$/.exec(location.pathname);
    if (unitMatch && unitMatch[1]) {
      pageTitle = t.header.titleUnitDetail(unitMatch[1]);
    }
  }

  return (
    <header
      className={cn(
        'sticky top-0 z-30 h-16 w-full border-b border-border bg-background/95 backdrop-blur-sm transition-[padding] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]',
        sidebarOpen ? 'lg:pl-60' : 'lg:pl-0',
      )}
    >
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          {/* Mobile drawer trigger */}
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onOpenMobileMenu}
            aria-label={t.nav.openMenu}
            className="lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </Button>

          {/* Brand mark shown on mobile OR on desktop when sidebar is collapsed to floating dock */}
          <Link
            to="/"
            className={
              sidebarOpen
                ? 'inline-flex items-center gap-2 rounded-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden'
                : 'inline-flex items-center gap-2 rounded-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
            }
          >
            <BrandMark />
            <span className="text-[16px] font-extrabold tracking-[-0.03em] text-foreground">
              RULStream
            </span>
          </Link>

          {!sidebarOpen && (
            <span className="hidden text-muted-foreground lg:inline" aria-hidden="true">
              /
            </span>
          )}

          {/* Desktop contextual page title */}
          <p className="hidden text-[15px] font-extrabold tracking-[-0.02em] text-foreground lg:block">
            {pageTitle}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <RunSelect
            runs={runs}
            selectedValue={selectedRunChoice}
            onChange={onSelectRunChoice}
            connectionState={connectionState}
            staleSeconds={staleSeconds}
          />

          <ConnectionIndicator state={connectionState} staleSeconds={staleSeconds} />

          <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-border sm:inline-block" />

          {/* Clean ghost utility controls: Notification Center · Language · Theme */}
          <div className="flex items-center gap-0.5">
            <NotificationMenu
              alerts={alerts}
              readAlertLevels={readAlertLevels}
              soundEnabled={soundEnabled}
              onToggleSound={onToggleSound}
              onMarkRead={onMarkAlertRead}
              onMarkAllRead={onMarkAllAlertsRead}
            />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={toggleLocale}
              aria-label={t.header.switchLanguageAria}
              title={t.header.switchLanguageTitle}
              className="h-9 gap-1 rounded-full px-2.5 text-muted-foreground hover:text-foreground"
            >
              <Languages className="h-4 w-4" aria-hidden="true" />
              <span className="text-[12px] font-bold uppercase">{locale}</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? t.header.toLightTheme : t.header.toDarkTheme}
              title={theme === 'dark' ? t.header.lightThemeTitle : t.header.darkThemeTitle}
              className="rounded-full text-muted-foreground hover:text-foreground"
            >
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
