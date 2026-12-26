import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardShell } from '@/App';
import { AlertToastStack, type AlertToastItem } from '@/components/AlertToastStack';
import { I18nProvider } from '@/lib/i18n';
import * as api from '@/lib/api';
import { mockEngine } from '@/lib/mockEngine';
import { createAppQueryClient } from '@/lib/queryClient';

function renderAt(initialRoute = '/ringkasan') {
  const queryClient = createAppQueryClient();
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <DashboardShell />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

describe('RULStream Dashboard (3-Page Layout, Sidebar, DESIGN.md & PRD Flow D)', () => {
  beforeEach(() => {
    mockEngine.reset();
    window.localStorage.clear();
    window.localStorage.setItem('rulstream-welcome-seen', '1');
    document.documentElement.classList.add('dark');
    vi.restoreAllMocks();
  });

  it('renders Page 1 (Tentang Project) at "/" with Turbofan SVG, interactive architecture flow, real benchmarks, and CTA', async () => {
    const user = userEvent.setup();
    renderAt('/');

    expect(
      screen.getByRole('heading', {
        name: /Pantau degradasi mesin secara real-time sebelum unplanned downtime terjadi/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Skema sensor aktif pada mesin turbofan NASA C-MAPSS/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Alur Arsitektur End-to-End')).toBeInTheDocument();
    expect(screen.getByText('Aturan Risk Level')).toBeInTheDocument();
    expect(screen.getByText('Hasil Evaluasi Model dan SLA Terukur')).toBeInTheDocument();
    expect(screen.getByText('12.24')).toBeInTheDocument();
    expect(screen.getByText('221.4')).toBeInTheDocument();

    // Clicking a stage node updates the architecture inspector bar
    await user.click(screen.getByRole('button', { name: /01 Simulator FD001/i }));
    expect(screen.getByText('JSON / MQTT QoS 1')).toBeInTheDocument();

    // Reopening Welcome Modal via Panduan Singkat button works
    await user.click(screen.getByRole('button', { name: /Panduan Singkat/i }));
    const guideDialog = screen.getByRole('dialog', {
      name: /Panduan singkat cara menggunakan RULStream/i,
    });
    expect(within(guideDialog).getByText('1 dari 2')).toBeInTheDocument();
    await user.click(within(guideDialog).getByRole('button', { name: 'Tutup panduan' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Sidebar displays items in requested order: Ringkasan -> Detail Unit -> Tentang Project
    const sidebar = screen.getByLabelText('Sidebar navigasi');
    const nav = within(sidebar).getByRole('navigation', { name: 'Navigasi utama' });
    const navItems = Array.from(nav.querySelectorAll('a, button')).map((el) =>
      el.textContent?.trim() ?? '',
    );
    expect(navItems[0]).toMatch(/^Ringkasan/);
    expect(navItems[1]).toMatch(/^Detail Unit/);
    expect(navItems[2]).toBe('Tentang Project');

    const detailToggle = within(sidebar).getByRole('button', { name: /Detail Unit/i });
    expect(detailToggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(detailToggle);
    expect(detailToggle).toHaveAttribute('aria-expanded', 'true');
    expect(await within(sidebar).findByRole('link', { name: /Unit 81/i })).toBeInTheDocument();

    // Clicking CTA navigates to Page 2 (/ringkasan)
    await user.click(screen.getByRole('link', { name: /Buka Ringkasan Live/i }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('switches UI language between Indonesian (default) and English and persists in localStorage', async () => {
    const user = userEvent.setup();
    renderAt('/ringkasan');

    await screen.findByRole('table');
    expect(screen.getByText('Kesehatan sistem')).toBeInTheDocument();

    const langBtn = screen.getByRole('button', { name: /Ubah bahasa ke English/i });
    await user.click(langBtn);

    expect(screen.getByText('System health')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(window.localStorage.getItem('rulstream-lang')).toBe('en');
    expect(document.documentElement.lang).toBe('en');

    await user.click(screen.getByRole('button', { name: /Switch language to Bahasa Indonesia/i }));
    expect(screen.getByText('Kesehatan sistem')).toBeInTheDocument();
    expect(window.localStorage.getItem('rulstream-lang')).toBe('id');
  });

  it('toggles desktop sidebar into floating pill dock and persists choice in localStorage', async () => {
    const user = userEvent.setup();
    renderAt('/ringkasan');

    await screen.findByRole('table');
    const sidebar = screen.getByLabelText('Sidebar navigasi');
    expect(sidebar).toHaveAttribute('data-state', 'expanded');

    await user.click(screen.getByRole('button', { name: 'Tutup sidebar' }));
    expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    expect(window.localStorage.getItem('rulstream-sidebar')).toBe('closed');
    expect(screen.getByRole('navigation', { name: 'Navigasi ringkas' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Perluas sidebar' }));
    expect(sidebar).toHaveAttribute('data-state', 'expanded');
    expect(window.localStorage.getItem('rulstream-sidebar')).toBe('open');
  });

  it('renders Summary (/ringkasan) with petrol hero, 3 summary tiles, SystemHealth, Unit table, and Alert list', async () => {
    renderAt('/ringkasan');

    const table = await screen.findByRole('table');
    expect(await within(table).findByRole('link', { name: 'Unit 81' })).toBeInTheDocument();

    // Hero slab highlights most urgent unit + 3 compact tiles
    expect(screen.getByText(/Unit 81 paling mendesak/i)).toBeInTheDocument();
    expect(screen.getByText('Perlu tindakan')).toBeInTheDocument();
    expect(screen.getByText('Kritis berikutnya')).toBeInTheDocument();
    expect(screen.getByText('Total aktif')).toBeInTheDocument();

    // SystemHealth labels & targets
    expect(screen.getByText('Kesehatan sistem')).toBeInTheDocument();
    expect(screen.getByText('p95 inferensi')).toBeInTheDocument();
    expect(screen.getByText('p95 end-to-end')).toBeInTheDocument();
    expect(screen.getByText('Ditolak (1 jam)')).toBeInTheDocument();

    // Alerts label "Level tertinggi" & read-only (no acknowledge/close controls)
    const alertSection = screen.getByLabelText('Daftar Alert');
    expect(within(alertSection).getByText('Level tertinggi')).toBeInTheDocument();
    expect(
      within(alertSection).queryByRole('button', { name: /acknowledge|tutup|close/i }),
    ).not.toBeInTheDocument();

    // Section 9 Warming up: "Warming up (Cycle 17)", RUL "—", no "17/30" progress
    const unit100Row = within(table).getByRole('link', { name: 'Unit 100' }).closest('tr');
    expect(unit100Row).not.toBeNull();
    if (unit100Row) {
      expect(within(unit100Row).getByText('Warming up (Cycle 17)')).toBeInTheDocument();
      expect(within(unit100Row).getByText('—')).toBeInTheDocument();
      expect(within(unit100Row).queryByText(/\/30/)).not.toBeInTheDocument();
    }
  });

  it('defaults to dark theme and persists theme toggle to localStorage', async () => {
    const user = userEvent.setup();
    renderAt('/ringkasan');

    await screen.findByRole('table');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const toggleBtn = screen.getByRole('button', { name: /Ubah ke tema terang/i });
    await user.click(toggleBtn);

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem('rulstream-theme')).toBe('light');
  });

  it('patches live SSE unit_update events in place without reload', async () => {
    renderAt('/ringkasan');

    const table = await screen.findByRole('table');
    const rowBefore = (await within(table).findByRole('link', { name: 'Unit 81' })).closest('tr');
    const initialText = rowBefore?.textContent ?? '';

    act(() => {
      for (let i = 0; i < 4; i += 1) {
        mockEngine.tickOnce();
      }
    });

    await waitFor(() => {
      const updatedRow = within(screen.getByRole('table'))
        .getByRole('link', { name: 'Unit 81' })
        .closest('tr');
      expect(updatedRow?.textContent).not.toBe(initialText);
    });
  });

  it('shows exact empty state copy when no run or data exists (Section 9)', async () => {
    mockEngine.setScenario('empty');
    renderAt('/ringkasan');

    expect(
      await screen.findByText('Belum ada data. Jalankan simulator untuk mulai.'),
    ).toBeInTheDocument();
  });

  it('shows "Belum ada alert pada run ini." when no alerts exist (Section 9)', async () => {
    vi.spyOn(api, 'fetchAlerts').mockResolvedValue([]);
    renderAt('/ringkasan');

    expect(await screen.findByText('Belum ada alert pada run ini.')).toBeInTheDocument();
  });

  it('shows "Terputus" with dimmed values on SSE disconnect and refetches on reconnect (Section 9)', async () => {
    const fetchUnitsSpy = vi.spyOn(api, 'fetchUnits');
    renderAt('/ringkasan');

    await screen.findByRole('table');
    const callsBeforeDrop = fetchUnitsSpy.mock.calls.length;

    act(() => {
      mockEngine.setScenario('sse_disconnected');
    });

    expect(await screen.findByText('Terputus')).toBeInTheDocument();
    const heroSection = screen.getByLabelText('Ringkasan Unit Paling Mendesak');
    expect(heroSection.className).toContain('opacity-65');

    act(() => {
      mockEngine.setScenario('live');
    });

    expect(await screen.findByText('Terhubung')).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchUnitsSpy.mock.calls.length).toBeGreaterThan(callsBeforeDrop);
    });
  });

  it('shows "Unit tidak ditemukan" + Ringkasan link on 404 (Section 9)', async () => {
    renderAt('/units/999');

    const main = screen.getByRole('main');
    expect(
      await within(main).findByRole('heading', { name: 'Unit tidak ditemukan' }),
    ).toBeInTheDocument();
    expect(within(main).getByRole('link', { name: /Ringkasan/i })).toBeInTheDocument();
  });

  it('shows error.message and "Reset filter" button on 422 and recovers (Section 9)', async () => {
    const user = userEvent.setup();
    mockEngine.setScenario('invalid_422');
    renderAt('/ringkasan');

    expect(await screen.findByText(/Parameter filter tidak valid/i)).toBeInTheDocument();
    const resetBtn = screen.getByRole('button', { name: 'Reset filter' });
    await user.click(resetBtn);

    const table = await screen.findByRole('table');
    expect(await within(table).findByRole('link', { name: 'Unit 81' })).toBeInTheDocument();
  });

  it('shows "Database tidak tersedia." + "Coba lagi" button on 503 and recovers (Section 9)', async () => {
    const user = userEvent.setup();
    mockEngine.setScenario('db_down');
    renderAt('/ringkasan');

    expect(await screen.findByText('Database tidak tersedia.')).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: 'Coba lagi' });

    act(() => {
      mockEngine.setScenario('live');
    });
    await user.click(retryBtn);

    const table = await screen.findByRole('table');
    expect(await within(table).findByRole('link', { name: 'Unit 81' })).toBeInTheDocument();
  });

  it('renders Unit Detail with default sensors (s_4, s_11, s_12), max-4 selection cap, and Tren RUL', async () => {
    const user = userEvent.setup();
    renderAt('/units/81');

    expect(await screen.findByRole('heading', { name: 'Unit 81' })).toBeInTheDocument();
    expect(screen.getByText('Tren RUL')).toBeInTheDocument();
    expect(screen.getByText('Sensor')).toBeInTheDocument();
    expect(screen.getByText('Level tertinggi')).toBeInTheDocument();

    const s4Btn = screen.getByRole('button', { name: /Suhu Turbin LPT\s*s_4/i });
    const s11Btn = screen.getByRole('button', { name: /Tekanan Statis HPC\s*s_11/i });
    const s12Btn = screen.getByRole('button', { name: /Rasio Bahan Bakar\s*s_12/i });
    expect(s4Btn).toHaveAttribute('aria-pressed', 'true');
    expect(s11Btn).toHaveAttribute('aria-pressed', 'true');
    expect(s12Btn).toHaveAttribute('aria-pressed', 'true');

    const s2Btn = screen.getByRole('button', { name: /Suhu LPC\s*s_2/i });
    const s3Btn = screen.getByRole('button', { name: /Suhu HPC\s*s_3/i });
    await user.click(s2Btn);
    expect(s2Btn).toHaveAttribute('aria-pressed', 'true');
    expect(s3Btn).toBeDisabled();

    // Maintenance Guidance card renders for Critical Unit 81
    expect(screen.getByRole('heading', { name: 'Panduan Maintenance' })).toBeInTheDocument();
    expect(screen.getByText('Jadwalkan shutdown & inspeksi segera')).toBeInTheDocument();
    expect(screen.getByText('Posisi Siklus Hidup Mesin (125 hingga 0 cycle)')).toBeInTheDocument();
  });

  it('opens Notification Center popover from header bell, toggles sound, and marks alerts read', async () => {
    const user = userEvent.setup();
    renderAt('/ringkasan');

    await screen.findByRole('table');
    const bellBtn = await screen.findByRole('button', {
      name: /Buka notifikasi \(\d+ belum dibaca\)/i,
    });
    expect(bellBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(bellBtn);
    expect(bellBtn).toHaveAttribute('aria-expanded', 'true');

    const dialog = screen.getByRole('dialog', { name: 'Daftar notifikasi alert' });
    expect(within(dialog).getByRole('heading', { name: 'Notifikasi' })).toBeInTheDocument();
    expect(within(dialog).getByText('Unit 81')).toBeInTheDocument();

    // Toggle sound inside popover & verify localStorage persistence
    const soundBtn = within(dialog).getByRole('button', { name: /Matikan suara & popup alert/i });
    expect(soundBtn).toHaveAttribute('aria-pressed', 'true');
    await user.click(soundBtn);
    expect(soundBtn).toHaveAttribute('aria-pressed', 'false');
    expect(window.localStorage.getItem('rulstream-notifications')).toBe('off');

    // Mark all read clears unread badge count
    await user.click(within(dialog).getByRole('button', { name: 'Tandai dibaca' }));
    expect(screen.getByRole('button', { name: 'Buka notifikasi' })).toBeInTheDocument();
  });

  it('renders MaintenanceCard in calibration mode for WARMING_UP Unit 100', async () => {
    renderAt('/units/100');

    expect(await screen.findByRole('heading', { name: 'Unit 100' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Panduan Maintenance' })).toBeInTheDocument();
    expect(screen.getByText('Kalibrasi Awal')).toBeInTheDocument();
    expect(screen.getByText(/Window kalibrasi: cycle/i)).toBeInTheDocument();
  });

  it('renders AlertToastStack for escalated CRITICAL alert and dismisses on click', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    const sampleToast: AlertToastItem = {
      toastId: 't-1',
      kind: 'escalated',
      createdAtMs: Date.now(),
      alert: {
        id: 42,
        run_id: 'run-demo',
        unit_id: 34,
        level: 'CRITICAL',
        first_cycle: 151,
        last_cycle: 203,
        rul_at_open: 44.7,
        latest_rul: 6.6,
        model_version_id: 1,
        created_at: '2026-12-26T00:00:00Z',
        updated_at: '2026-12-26T00:05:00Z',
      },
    };

    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/ringkasan']}>
          <AlertToastStack toasts={[sampleToast]} onDismiss={onDismiss} />
        </MemoryRouter>
      </I18nProvider>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('ESKALASI CRITICAL - Unit 34')).toBeInTheDocument();
    expect(screen.getByText(/Sisa 6\.6 cycle pada Cycle 203/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Buka Unit 34/i }));
    expect(onDismiss).toHaveBeenCalledWith('t-1');
  });

  it('auto-opens 2-step WelcomeModal on first visit, steps through to Ringkasan, and persists seen flag', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem('rulstream-welcome-seen');
    renderAt('/');

    const dialog = screen.getByRole('dialog', {
      name: /Panduan singkat cara menggunakan RULStream/i,
    });
    expect(within(dialog).getByText('1 dari 2')).toBeInTheDocument();
    expect(within(dialog).getByText(/1\. Pantau seluruh mesin di Ringkasan/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Berikutnya/i }));
    expect(within(dialog).getByText('2 dari 2')).toBeInTheDocument();
    expect(within(dialog).getByText(/3\. Uji aliran sensor dengan Simulator FD001/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Mulai Pantau/i }));
    expect(window.localStorage.getItem('rulstream-welcome-seen')).toBe('1');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });
});
