# DESIGN.md: RULStream Web Dashboard

Draft v0.1 · 25 December 2026 · Companion to `PRD.md` v0.2

Applies to Phase 3B. The API notes in section 10 are needed in Phase 3A. If this file and `PRD.md` disagree, `PRD.md` wins.

## 1. Direction

The visual reference is the Halden CRM dashboard (`halden-sales-crm.tsx`, by Code and Chill). We borrow its **look**, not its code.

| Keep from Halden | Change | Drop |
| --- | --- | --- |
| Petrol accent, cool grey surfaces, dark by default | Sales stage bar becomes a fleet status bar | Pipeline drag and drop, New deal, call timer |
| Manrope, tabular numbers, tight headings | Green/amber/rose become Normal/Warning/Critical | Contacts, Activities, Reports, Settings, locked pages |
| 18px cards with a 1px inset border | Hero slab shows the most urgent unit | Profile, avatars, notifications, greeting, search |
| Grid-textured hero slab | Hand-rolled SVG charts become Recharts | Letter-rise titles, count-ups, magnetic buttons |
| Status pills, segmented filter, empty states | Scoped `.hd-*` CSS becomes global shadcn tokens | Mobile "More" sheet (only three pages + drawer) |

Why not paste the component in:

- Its data is hard-coded sales data, including a fixed "today".
- Most of its features break PRD non-goals (auth, write actions, notifications, extra pages).
- Count-ups and staggered entrances (about 1 s or more) would never settle with data arriving every second.
- It is a free piece that promotes a full template. Check its license terms before copying any code.

## 2. Principles

1. **The unit that needs attention comes first.** Everything else stays quiet.
2. **RUL is measured in cycles.** Never show hours, days or dates as remaining life.
3. **Never invent a number.** `WARMING_UP` and missing values show `—`.
4. **Status is never color alone.** Always icon + label + color.
5. **Rows do not jump.** Live values change in place.
6. **Read-only.** No control may suggest acknowledging or closing an alert.

UI copy is in Indonesian, matching the PRD. Glossary terms (Unit, Cycle, Run, RUL, Alert, Normal, Warning, Critical) stay as written. An alert is never called a prediction.

## 3. Stack

PRD stack: Vite, React, TypeScript strict, TanStack Query, Recharts.

**Additions to approve and add to PRD section 3:**

| Package | Version | Use |
| --- | --- | --- |
| `tailwindcss`, `@tailwindcss/vite` | 4.3.5 | Styling |
| `shadcn` (CLI) | 4.24.1 | `Button`, `Select` primitives |
| `lucide-react` | 1.89.0 | Icons |
| `react-router` | 8.5.4 | `/`, `/ringkasan`, and `/units/:unitId` |
| `@fontsource-variable/manrope` | 5.3.2 | Self-hosted font, works offline |

`motion` is not needed; CSS transitions cover section 8.

## 4. Tokens

Replace the color variables that `shadcn init` writes to `src/index.css`. Keep its `@theme inline` block and add the status colors to it.

```css
:root {
  --background: #f3f4f3;  --foreground: #111a1b;
  --card: #fdfdfc;        --card-foreground: #111a1b;
  --muted: #eceeed;       --muted-foreground: #5d6869;
  --border: #e0e4e3;      --ring: #198591;
  --primary: #12707a;     --primary-foreground: #f1f8f8;
  --hero: #0a3338;        --hero-foreground: #eef7f7;

  --normal: #1d7745;      --normal-bg: #e3f3e8;
  --warning: #945608;     --warning-bg: #fdf2e0;  /* darker than Halden for AA contrast */
  --critical: #bf3838;    --critical-bg: #fdeceb;
}

.dark {
  --background: #0d1112;  --foreground: #e8eeee;
  --card: #161c1e;        --card-foreground: #e8eeee;
  --muted: #1f2628;       --muted-foreground: #a0abac;
  --border: #263032;      --ring: #55b4bc;
  --primary: #55b4bc;     --primary-foreground: #0d1112;
  --hero: #072427;        --hero-foreground: #eef7f7;

  --normal: #63c78d;      --normal-bg: rgb(99 199 141 / .13);
  --warning: #e6a54a;     --warning-bg: rgb(230 165 74 / .13);
  --critical: #f08080;    --critical-bg: rgb(240 128 128 / .13);
}

@theme inline {
  --font-sans: "Manrope Variable", ui-sans-serif, system-ui, sans-serif;
  --color-hero: var(--hero);
  --color-hero-foreground: var(--hero-foreground);
  --color-normal: var(--normal);       --color-normal-bg: var(--normal-bg);
  --color-warning: var(--warning);     --color-warning-bg: var(--warning-bg);
  --color-critical: var(--critical);   --color-critical-bg: var(--critical-bg);
}

body { font-variant-numeric: tabular-nums; }
```

Set `<html class="dark">` by default. A top-bar button toggles it and stores the choice in `localStorage`.

**Type:** page title 28/32 weight 800, tracking -0.035em. Card title 15.5 weight 800. Body 14.5 weight 500. Caption 12.5. Hero number 56 weight 800.

**Shape:** cards radius 18px, padding 20px, gap 14px. Buttons 11px. Pills 6px. No drop shadows in dark mode.

### Status mapping

| Status | RUL | Color | Icon (lucide) |
| --- | --- | --- | --- |
| Critical | ≤ 20 | `critical` | `OctagonAlert` |
| Warning | 20 < RUL ≤ 50 | `warning` | `TriangleAlert` |
| Normal | > 50 | `normal` | `CircleCheck` |
| Warming up | none | `muted-foreground` | `Hourglass` |

The frontend uses `status` / `risk_level` from the API and never recomputes it. Show RUL with one decimal, so 20.4 does not read as "20" beside a Warning pill.

## 5. Layout

Persistent left sidebar (`240px` on `>= 1024px`, slide-over drawer on `< 1024px`): brand logo `RULStream`, primary links (`Tentang Project` `/`, `Ringkasan` `/ringkasan`), and a live scrollable `Unit` navigator linking directly to `/units/:unitId`.

Top bar (64px, sticky): mobile menu trigger (on `< 1024px`) · active page title · run selector · connection indicator · theme toggle. Content max width 1600px.

### Tentang Project `/`

```
┌ HERO: RULStream — Real-Time IoT Predictive Maintenance     [Buka Ringkasan →] ┐
├───────────────────────────────────────────────────────────────────────────────┤
│ Alur Arsitektur: Simulator → Mosquitto → Ingestion → InfluxDB → ONNX → UI     │
├────────────────────────────────────────┬──────────────────────────────────────┤
│ Aturan Risk Level & Glosarium          │ Tech Stack & Target Benchmark        │
└────────────────────────────────────────┴──────────────────────────────────────┘
```

- Explains objective, end-to-end architecture, domain glossary, risk thresholds, stack, and PRD benchmark targets in Indonesian.
- Always accessible even when the simulator has not started or the database is unavailable.

### Summary `/ringkasan`

```
┌ Top bar: RULStream      [Run: terbaru ▾]  ● Terhubung  ☾ ┐
├──────────────────────────────────────┬───────────────────┤
│ HERO                                 │ Kesehatan sistem  │
│ Unit 81 paling mendesak              │ p95 inferensi     │
│ 14.2 cycle tersisa          [Detail] │ p95 end-to-end    │
│ ▓▓▓░░░░▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒           │ Ditolak (1 jam)   │
│ 2 Critical  3 Warning  14 Normal     │                   │
├──────────────────────────────────────┼───────────────────┤
│ Unit            [Semua|Critical|...] │ Alert             │
│ Unit | Status | RUL | ▬▬▬ | Cycle    │ Level  Unit  RUL  │
│ ...                                  │ cycle awal–akhir  │
└──────────────────────────────────────┴───────────────────┘
```

- **Hero:** the unit with the lowest `rul_pred`. The bar below is split by number of units per status. If no unit has a prediction: "Menunggu 30 cycle pertama".
- **Unit table:** sorted by severity, then `unit_id`, so rows move only when status changes. The meter is `min(rul_pred / 125, 1)`. The whole row links to detail.
- **Alerts:** Critical first, then newest `updated_at`. The level is the **highest reached in this run**, so a unit can show Normal in the table and still have a Warning alert. Label the column "Level tertinggi".
- **System health:** show targets beside values (inference < 10 ms, end-to-end < 3 s). A missed target turns the value `warning`.

### Unit detail `/units/:unitId`

```
┌ ← Ringkasan     Unit 81   [▲ Warning]                   ┐
├──────────────────────────┬───────────────────────────────┤
│ HERO: 34.6 cycle tersisa │ Alert: level, cycle awal,     │
│ Cycle 162                │ RUL saat dibuka, RUL terbaru  │
├──────────────────────────┴───────────────────────────────┤
│ Tren RUL          (reference lines: 125, 50, 20)         │
├──────────────────────────────────────────────────────────┤
│ Sensor  [pilih maks. 4]                                  │
│ ┌ s_4 ──────────┐ ┌ s_11 ─────────┐ ┌ s_12 ──────────┐   │
└──────────────────────────────────────────────────────────┘
```

- Sensors use **one small chart each**. Their scales differ too much to share an axis.
- Default sensors: `s_4`, `s_11`, `s_12`. Revisit after the Phase 2A EDA.
- Sensor labels: `s_2` T24, `s_3` T30, `s_4` T50, `s_7` P30, `s_8` Nf, `s_9` Nc, `s_11` Ps30, `s_12` phi, `s_13` NRf, `s_14` NRc, `s_15` BPR, `s_17` htBleed, `s_20` W31, `s_21` W32. Others show the raw ID.

### Responsive

| Width | Layout |
| --- | --- |
| ≥ 1180px | 12 columns: hero 8 + health 4; table 7 + alerts 5 |
| 768–1179px | Hero and health full width; table and alerts stacked; sensors 2 columns |
| < 768px | One column; unit rows become two-line items without the meter |

## 6. Code Structure

```
frontend/src/
  components/ui/        # shadcn primitives only
  components/           # AppSidebar, AppHeader, RunSelect, ConnectionIndicator, FleetHero,
                        # SystemHealth, UnitTable, AlertList, StatusPill,
                        # RulTrendChart, SensorChart, StateViews
  pages/                # AboutPage, SummaryPage, UnitDetailPage
  lib/                  # api.ts, types.ts, guards.ts, useLiveStream.ts, sensors.ts
```

`components/ui` is where the shadcn CLI writes, as set in `components.json`. Keeping it for primitives means CLI updates never mix with RULStream logic.

```ts
export type Status = 'WARMING_UP' | 'NORMAL' | 'WARNING' | 'CRITICAL';
export type RiskLevel = Exclude<Status, 'WARMING_UP'>;

export type ApiResponse<T> =
  | { data: T; error: null }
  | { data: null; error: { code: string; message: string } };

export interface UnitSummary {
  unit_id: number;
  cycle: number;
  status: Status;
  rul_pred: number | null;
}

export interface Alert {
  id: number;
  run_id: string;
  unit_id: number;
  level: Exclude<RiskLevel, 'NORMAL'>;
  first_cycle: number;
  last_cycle: number;
  rul_at_open: number;
  latest_rul: number;
  model_version_id: number;
  created_at: string;
  updated_at: string;
}
```

No `any`. Parse JSON as `unknown` and narrow it with type guards. Enforce with `@typescript-eslint/no-explicit-any`.

## 7. Data and Live Updates

Server data lives only in the TanStack Query cache. Local state holds the run choice, status filter, selected sensors and theme. No global store.

| Query key | Source | Refresh |
| --- | --- | --- |
| `['runs']` | `/api/runs` | every 5 s |
| `['units', runId]` | `/api/units` | patched by SSE |
| `['alerts', runId]` | `/api/alerts` | upsert by `id` from SSE |
| `['stats', runId]` | `/api/stats` | every 5 s |
| `['predictions', runId, unitId]` | `.../predictions` | appended from SSE |
| `['readings', runId, unitId, sensors]` | `.../readings` | refetched on that unit's `unit_update` |

**Run selection:** "Terbaru" resolves to a real `run_id` from `/api/runs`, which is then sent on every request and on the stream. When a newer run appears, "Terbaru" switches to it.

**SSE (`useLiveStream`):**

- On reconnect, show "Terhubung" and invalidate all queries for the run.
- On error, show "Terputus". `EventSource` retries after a dropped connection, but **stops** if the server answers with a non-200 status. If `readyState` is `CLOSED`, create a new one with backoff (1, 2, 4 … 30 s).
- If connected but no event arrives for 5 s, show "Data terakhir 12 dtk lalu". An open connection does not prove the simulator or worker is running.

**2-second requirement:** API polling can use 1 s of the budget, so the UI applies each event immediately.

**nginx:** serve React with `try_files $uri /index.html;`. For `/api/stream`, set `proxy_buffering off;`, `proxy_http_version 1.1;` and a long `proxy_read_timeout`.

## 8. Charts and Motion

**Recharts**

- `isAnimationActive={false}` on all live series.
- Numeric X axis labelled "Cycle". Insert `null` for missing cycles and keep `connectNulls={false}`, so gaps stay visible.
- RUL line in `--primary`, 2.5px. Threshold lines dashed: 50 `warning`, 20 `critical`, 125 `muted-foreground` labelled "batas model".
- RUL Y axis starts at 0. Sensor Y axes use `['auto', 'auto']`.
- Each chart has a text summary for screen readers (latest value and cycle).

**Motion**

- Status change: one 200 ms background highlight on the row.
- Filter control and hover: 150 ms.
- No entrance animations, count-ups or looping effects.
- `prefers-reduced-motion` removes all of them.

## 9. States

| Condition | UI |
| --- | --- |
| First load | Skeleton blocks with the final layout |
| No run or no data | "Belum ada data. Jalankan simulator untuk mulai." |
| Warming up | "Warming up · cycle 17", RUL `—`, no meter |
| No alerts | "Belum ada alert pada run ini." |
| SSE disconnected | Indicator "Terputus"; keep last values, dimmed |
| 404 unit | "Unit tidak ditemukan" + link to Ringkasan |
| 422 | Show `error.message`; offer "Reset filter" |
| 503 | "Database tidak tersedia." + "Coba lagi" button |

FastAPI's default 422 body is `{ "detail": ... }`. Override the exception handler so it returns `{ data, error }`.

Warming up shows no "x/30" progress: after a gap resets the window, the API's `cycle` no longer equals the number of readings in it.

**Accessibility:** visible focus ring, full keyboard navigation, real `<table>` markup, WCAG AA contrast. Announce only new or escalated alerts with `aria-live="polite"`, not every tick.

## 10. API Details to Confirm Before Phase 3A

The PRD does not define these. Proposed defaults:

1. `unit_update` payload = `UnitSummary`, sent on every new cycle, including during warm-up.
2. `alert` payload = `Alert`, sent on creation **and** every update.
3. `limit` on readings and predictions returns the latest N rows, in ascending cycle order.
4. An unknown unit returns 404. A known unit with no rows returns an empty list.

## 11. Setup

Requires Node 22.22 or newer (for `react-router` 8).

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install -E react@19.3.1 react-dom@19.3.1 react-is@19.3.1 react-router@8.5.4 \
  @tanstack/react-query@5.108.7 recharts@3.11.3 lucide-react@1.89.0 \
  @fontsource-variable/manrope@5.3.2
npm install -D -E vite@8.4.2 typescript@6.0.3 tailwindcss@4.3.5 \
  @tailwindcss/vite@4.3.5 vitest@5.1.2 @types/node eslint@9.39.5 typescript-eslint@8.77.0
```

TypeScript stays on 6.0 because `typescript-eslint` 8.77 does not yet accept 7.x.

Before `shadcn init`:

- Add `@import "tailwindcss";` to `src/index.css`.
- Add the `tailwindcss()` plugin and the `@` → `./src` alias in `vite.config.ts`.
- Add `"paths": { "@/*": ["./src/*"] }` to `tsconfig.json` and `tsconfig.app.json`.

```bash
npx shadcn@4.24.1 init -t vite -b radix
npx shadcn@4.24.1 add button select
```

Then import the font in `main.tsx` (`import '@fontsource-variable/manrope';`), change any remaining `^` ranges to exact versions, and commit the lockfile. No image assets are needed.

## 12. Done When

- [ ] All three pages (`Tentang Project`, `Ringkasan`, `Detail Unit`) and sidebar match section 5 at 375px, 768px and 1440px, in both themes.
- [ ] A stored prediction appears on screen within 2 s.
- [ ] Every row in section 9 has a Vitest test or a manual check.
- [ ] Stopping the API shows "Terputus"; restarting it recovers without reload.
- [ ] No `any`, no write actions, no direct database access.