import { useId, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  CircleCheck,
  Cpu,
  Hourglass,
  LayoutDashboard,
  OctagonAlert,
  PanelLeftClose,
  PanelLeftOpen,
  TriangleAlert,
  X,
} from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useI18n } from '@/lib/i18n';
import type { Status, UnitSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

interface AppSidebarProps {
  units: UnitSummary[];
  desktopOpen: boolean;
  onExpandDesktop: () => void;
  onCollapseDesktop: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SEVERITY_ORDER: Record<Status, number> = {
  CRITICAL: 0,
  WARNING: 1,
  NORMAL: 2,
  WARMING_UP: 3,
};

function StatusMiniIcon({ status }: { status: Status }) {
  switch (status) {
    case 'CRITICAL':
      return <OctagonAlert className="h-3.5 w-3.5 shrink-0 text-critical" aria-label="Critical" />;
    case 'WARNING':
      return <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-warning" aria-label="Warning" />;
    case 'NORMAL':
      return <CircleCheck className="h-3.5 w-3.5 shrink-0 text-normal" aria-label="Normal" />;
    case 'WARMING_UP':
      return (
        <Hourglass
          className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
          aria-label="Warming up"
        />
      );
  }
}

export function BrandMark() {
  const gradId = useId();

  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-[#55b4bc]/35 bg-hero text-hero-foreground"
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="h-8 w-8" fill="none">
        <defs>
          <linearGradient
            id={gradId}
            x1="6"
            y1="9"
            x2="25"
            y2="21"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#eef7f7" />
            <stop offset="100%" stopColor="#55b4bc" />
          </linearGradient>
        </defs>
        <path
          d="M6.5 23.2H25.5"
          stroke="#55b4bc"
          strokeOpacity="0.35"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="2.5 3"
        />
        <path
          d="M6.5 11.5H11L13.5 7.5L16.8 17.5L19.6 13.8L24.2 19"
          stroke={`url(#${gradId})`}
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24.2" cy="19" r="3.8" fill="#55b4bc" fillOpacity="0.24" />
        <circle cx="24.2" cy="19" r="2.1" fill="#55b4bc" />
      </svg>
    </span>
  );
}

export function AppSidebar({
  units,
  desktopOpen,
  onExpandDesktop,
  onCollapseDesktop,
  mobileOpen,
  onCloseMobile,
}: AppSidebarProps) {
  const location = useLocation();
  const { t } = useI18n();
  const isUnitDetailRoute = location.pathname.startsWith('/units/');
  const [unitsExpanded, setUnitsExpanded] = useState<boolean>(() =>
    location.pathname.startsWith('/units/'),
  );

  const isDropdownOpen = unitsExpanded;

  const sortedUnits = useMemo(() => {
    return [...units].sort((a, b) => {
      const diff = SEVERITY_ORDER[a.status] - SEVERITY_ORDER[b.status];
      if (diff !== 0) {
        return diff;
      }
      return a.unit_id - b.unit_id;
    });
  }, [units]);

  const attentionCount = useMemo(
    () => units.filter((u) => u.status === 'CRITICAL' || u.status === 'WARNING').length,
    [units],
  );

  const isAbout = location.pathname === '/';
  const isSummary = location.pathname === '/ringkasan';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-card text-card-foreground">
      {/* Brand header aligned with 64px top bar */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
        <Link
          to="/"
          onClick={onCloseMobile}
          className="inline-flex items-center gap-2.5 rounded-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandMark />
          <div className="leading-tight">
            <span className="block text-[16px] font-extrabold tracking-[-0.03em] text-foreground">
              RULStream
            </span>
            <span className="block text-[11px] font-semibold text-muted-foreground">
              FD001 Engine
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-1">
          <button
            type="button"
            tabIndex={desktopOpen ? 0 : -1}
            onClick={onCollapseDesktop}
            aria-label={t.nav.collapseSidebar}
            title={t.nav.collapseSidebar}
            className="hidden h-8 w-8 items-center justify-center rounded-[10px] text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex cursor-pointer"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t.nav.closeMenu}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Sidebar menu in requested order: Ringkasan -> Detail Unit (inner child) -> Tentang Project */}
      <nav aria-label={t.nav.mainNavAria} className="flex min-h-0 flex-1 flex-col gap-5 p-3">
        <div className="space-y-1">
          <p className="px-2.5 pb-1 text-[11.5px] font-bold tracking-[0.02em] text-muted-foreground">
            {t.nav.pagesLabel}
          </p>

          {/* 1. Ringkasan */}
          <Link
            to="/ringkasan"
            onClick={onCloseMobile}
            aria-current={isSummary ? 'page' : undefined}
            className={cn(
              'flex items-center justify-between gap-2 rounded-[11px] px-3 py-2 text-[14px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isSummary
                ? 'bg-primary/12 text-primary font-bold'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <span className="inline-flex items-center gap-2.5">
              <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.nav.summary}</span>
            </span>
            {attentionCount > 0 && (
              <span className="rounded-[6px] bg-critical-bg px-1.5 py-0.5 text-[11px] font-bold text-critical">
                {attentionCount}
              </span>
            )}
          </Link>

          {/* 2. Detail Unit (collapsible parent + inner-child list) */}
          <div>
            <button
              type="button"
              aria-expanded={isDropdownOpen}
              aria-controls="sidebar-unit-list"
              onClick={() => setUnitsExpanded((prev) => !prev)}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-[11px] px-3 py-2 text-[14px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                isUnitDetailRoute
                  ? 'bg-primary/12 text-primary font-bold'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <span className="inline-flex items-center gap-2.5">
                <Cpu className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.nav.unitDetail}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded-[6px] bg-muted px-1.5 py-0.5 text-[11px] font-bold text-muted-foreground">
                  {sortedUnits.length}
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150',
                    isDropdownOpen && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </span>
            </button>

            {isDropdownOpen && (
              <div
                id="sidebar-unit-list"
                className="mt-1 ml-4 border-l border-border pl-2.5"
              >
                {sortedUnits.length === 0 ? (
                  <p className="px-2 py-2 text-[12.5px] text-muted-foreground">
                    {t.nav.noActiveUnits}
                  </p>
                ) : (
                  <ul className="max-h-[calc(100dvh-310px)] space-y-0.5 overflow-y-auto pr-0.5">
                    {sortedUnits.map((unit) => {
                      const target = `/units/${unit.unit_id}`;
                      const active = location.pathname === target;
                      const isWarming = unit.status === 'WARMING_UP' || unit.rul_pred === null;

                      return (
                        <li key={unit.unit_id}>
                          <Link
                            to={target}
                            onClick={onCloseMobile}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'flex items-center justify-between gap-2 rounded-[9px] px-2.5 py-1.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              active
                                ? 'bg-muted font-bold text-foreground'
                                : 'font-medium text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                            )}
                          >
                            <span className="inline-flex items-center gap-2">
                              <StatusMiniIcon status={unit.status} />
                              <span>Unit {unit.unit_id}</span>
                            </span>
                            <span
                              className={cn(
                                'text-[12px] font-bold',
                                unit.status === 'CRITICAL'
                                  ? 'text-critical'
                                  : unit.status === 'WARNING'
                                    ? 'text-warning'
                                    : 'text-muted-foreground',
                              )}
                            >
                              {isWarming ? '—' : unit.rul_pred?.toFixed(1)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* 3. Tentang Project */}
          <Link
            to="/"
            onClick={onCloseMobile}
            aria-current={isAbout ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2.5 rounded-[11px] px-3 py-2 text-[14px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isAbout
                ? 'bg-primary/12 text-primary font-bold'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.nav.about}</span>
          </Link>
        </div>
      </nav>

      <div className="shrink-0 border-t border-border px-4 py-3 text-[11.5px] text-muted-foreground">
        {t.nav.footerMeta}
      </div>
    </div>
  );

  const handleOpenUnitsFromDock = (): void => {
    setUnitsExpanded(true);
    onExpandDesktop();
  };

  return (
    <>
      {/* Desktop animated sidebar lane (240px open <-> 76px floating dock lane below full-width header) */}
      <aside
        aria-label={t.nav.sidebarAria}
        data-state={desktopOpen ? 'expanded' : 'collapsed'}
        className={cn(
          'hidden shrink-0 transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] lg:block',
          desktopOpen ? 'w-60' : 'w-[76px]',
        )}
      >
        {/* Expanded docked sidebar overlay spanning full viewport height (top-0..bottom-0) */}
        <div
          aria-hidden={!desktopOpen}
          className={cn(
            'fixed inset-y-0 left-0 z-40 w-60 border-r border-border transition-[opacity,transform] duration-200 ease-out',
            desktopOpen
              ? 'pointer-events-auto translate-x-0 opacity-100'
              : 'pointer-events-none -translate-x-3 opacity-0',
          )}
        >
          {sidebarContent}
        </div>

        {/* Collapsed floating pill dock living cleanly inside its dedicated 76px lane below the 64px header */}
        <div
          aria-hidden={desktopOpen}
          className={cn(
            'sticky top-[84px] flex justify-center transition-[opacity,transform] duration-200 ease-out',
            desktopOpen
              ? 'pointer-events-none scale-95 opacity-0'
              : 'pointer-events-auto scale-100 opacity-100',
          )}
        >
          <nav
            aria-label={t.nav.compactNavAria}
            className="flex flex-col items-center gap-2 rounded-full border border-border bg-card/95 p-1.5 shadow-[0_10px_28px_-12px_rgba(17,26,27,0.22)] backdrop-blur-sm dark:shadow-none"
          >
            <button
              type="button"
              tabIndex={desktopOpen ? -1 : 0}
              onClick={onExpandDesktop}
              aria-label={t.nav.expandSidebar}
              title={t.nav.expandSidebar}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-muted/70 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            <div className="h-px w-6 bg-border" aria-hidden="true" />

            {/* 1. Ringkasan */}
            <Link
              to="/ringkasan"
              tabIndex={desktopOpen ? -1 : 0}
              aria-label={t.nav.summary}
              title={t.nav.summary}
              aria-current={isSummary ? 'page' : undefined}
              className={cn(
                'relative flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSummary
                  ? 'bg-primary/15 text-primary ring-1 ring-primary/35'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <LayoutDashboard className="h-[18px] w-[18px]" aria-hidden="true" />
              {attentionCount > 0 && (
                <span
                  className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-critical ring-2 ring-card"
                  aria-hidden="true"
                />
              )}
            </Link>

            {/* 2. Detail Unit */}
            <button
              type="button"
              tabIndex={desktopOpen ? -1 : 0}
              onClick={handleOpenUnitsFromDock}
              aria-label={t.nav.selectUnitDetail}
              title={`${t.nav.unitDetail} (${sortedUnits.length})`}
              className={cn(
                'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                isUnitDetailRoute
                  ? 'bg-primary/15 text-primary ring-1 ring-primary/35'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Cpu className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            {/* 3. Tentang Project */}
            <Link
              to="/"
              tabIndex={desktopOpen ? -1 : 0}
              aria-label={t.nav.about}
              title={t.nav.about}
              aria-current={isAbout ? 'page' : undefined}
              className={cn(
                'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isAbout
                  ? 'bg-primary/15 text-primary ring-1 ring-primary/35'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <BookOpen className="h-[18px] w-[18px]" aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </aside>

      {/* Mobile slide-over drawer (< 1024px) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.nav.mainNavAria}
        >
          <div
            className="fixed inset-0 bg-black/55"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64 max-w-[82vw] border-r border-border">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
