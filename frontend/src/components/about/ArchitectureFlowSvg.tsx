import { useId, useState } from 'react';
import {
  Activity,
  Cpu,
  Database,
  Radio,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const NODE_ICONS: Readonly<Record<string, typeof Radio>> = {
  simulator: Radio,
  mqtt: Activity,
  ingestion: ShieldCheck,
  inference: Cpu,
  storage: Database,
  web: Server,
};

interface VisualNode {
  key: string;
  stepId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  accent: string;
  titleOverride?: string;
  spec: string;
}

const VISUAL_NODES: readonly VisualNode[] = [
  {
    key: 'simulator',
    stepId: 'simulator',
    x: 16,
    y: 96,
    w: 132,
    h: 72,
    accent: 'var(--primary)',
    spec: 'FD001 Replay',
  },
  {
    key: 'mqtt',
    stepId: 'mqtt',
    x: 196,
    y: 96,
    w: 132,
    h: 72,
    accent: 'var(--primary)',
    spec: 'Broker :1883',
  },
  {
    key: 'ingestion',
    stepId: 'ingestion',
    x: 392,
    y: 26,
    w: 148,
    h: 72,
    accent: 'var(--primary)',
    spec: 'Pydantic v2',
  },
  {
    key: 'inference',
    stepId: 'inference',
    x: 392,
    y: 166,
    w: 148,
    h: 72,
    accent: 'var(--warning)',
    spec: 'ONNX 0.15 ms',
  },
  {
    key: 'influxdb',
    stepId: 'storage',
    x: 604,
    y: 26,
    w: 144,
    h: 72,
    accent: 'var(--primary)',
    titleOverride: 'InfluxDB 2.7',
    spec: 'Time-Series',
  },
  {
    key: 'postgres',
    stepId: 'storage',
    x: 604,
    y: 166,
    w: 144,
    h: 72,
    accent: 'var(--warning)',
    titleOverride: 'PostgreSQL 16',
    spec: 'Alerts & Models',
  },
  {
    key: 'web',
    stepId: 'web',
    x: 804,
    y: 96,
    w: 140,
    h: 72,
    accent: 'var(--normal)',
    spec: 'FastAPI + SSE',
  },
];

function NodeGlyph({ nodeKey, x, y, color }: { nodeKey: string; x: number; y: number; color: string }) {
  switch (nodeKey) {
    case 'simulator':
      return (
        <g stroke={color} fill="none" strokeWidth="1.5" strokeLinecap="round">
          <circle cx={x + 8} cy={y + 8} r="2.2" fill={color} />
          <path d={`M ${x + 4} ${y + 4} A 6 6 0 0 0 ${x + 4} ${y + 12}`} />
          <path d={`M ${x + 12} ${y + 4} A 6 6 0 0 1 ${x + 12} ${y + 12}`} />
        </g>
      );
    case 'mqtt':
      return (
        <g stroke={color} fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={`${x + 1},${y + 9} ${x + 5},${y + 9} ${x + 7},${y + 3} ${x + 10},${y + 13} ${x + 12},${y + 9} ${x + 15},${y + 9}`} />
        </g>
      );
    case 'ingestion':
      return (
        <g stroke={color} fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d={`M ${x + 8} ${y + 2} L ${x + 14} ${y + 4.5} V ${y + 9} C ${x + 14} ${y + 12.2} ${x + 11.4} ${y + 14} ${x + 8} ${y + 15} C ${x + 4.6} ${y + 14} ${x + 2} ${y + 12.2} ${x + 2} ${y + 9} V ${y + 4.5} Z`} />
          <polyline points={`${x + 5.5},${y + 8.5} ${x + 7.5},${y + 10.5} ${x + 11},${y + 6.5}`} />
        </g>
      );
    case 'inference':
      return (
        <g stroke={color} fill="none" strokeWidth="1.5" strokeLinecap="round">
          <rect x={x + 4} y={y + 4} width="8" height="8" rx="1.5" />
          <line x1={x + 6} y1={y + 1.5} x2={x + 6} y2={y + 4} />
          <line x1={x + 10} y1={y + 1.5} x2={x + 10} y2={y + 4} />
          <line x1={x + 6} y1={y + 12} x2={x + 6} y2={y + 14.5} />
          <line x1={x + 10} y1={y + 12} x2={x + 10} y2={y + 14.5} />
        </g>
      );
    case 'influxdb':
    case 'postgres':
      return (
        <g stroke={color} fill="none" strokeWidth="1.45">
          <ellipse cx={x + 8} cy={y + 4} rx="5.5" ry="2.2" />
          <path d={`M ${x + 2.5} ${y + 4} V ${y + 12} C ${x + 2.5} ${y + 13.3} ${x + 5} ${y + 14.2} ${x + 8} ${y + 14.2} C ${x + 11} ${y + 14.2} ${x + 13.5} ${y + 13.3} ${x + 13.5} ${y + 12} V ${y + 4}`} />
          <path d={`M ${x + 2.5} ${y + 8} C ${x + 2.5} ${y + 9.2} ${x + 5} ${y + 10} ${x + 8} ${y + 10} C ${x + 11} ${y + 10} ${x + 13.5} ${y + 9.2} ${x + 13.5} ${y + 8}`} />
        </g>
      );
    default:
      return (
        <g stroke={color} fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x={x + 2} y={y + 3} width="12" height="9" rx="1.8" />
          <line x1={x + 5.5} y1={y + 14.5} x2={x + 10.5} y2={y + 14.5} />
        </g>
      );
  }
}

export function ArchitectureFlowSvg() {
  const { t } = useI18n();
  const [activeId, setActiveId] = useState<string>('inference');
  const uid = useId();
  const gridId = `${uid}-dots`;
  const arrowPrimary = `${uid}-arr-p`;
  const arrowWarn = `${uid}-arr-w`;
  const arrowNormal = `${uid}-arr-n`;

  const stepsById = Object.fromEntries(t.about.steps.map((s) => [s.id, s]));
  const activeStep = stepsById[activeId] ?? t.about.steps[0];
  const ActiveIcon = (activeStep ? NODE_ICONS[activeStep.id] : undefined) ?? Server;

  return (
    <section aria-label={t.about.archTitle} className="surface-card space-y-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-foreground">
            {t.about.archTitle}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">{t.about.archSubtitle}</p>
        </div>

        {/* Stream color legend */}
        <div className="flex flex-wrap items-center gap-3.5 text-[11.5px] font-semibold text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-full bg-primary" aria-hidden="true" />
            {t.about.archLegendTelemetry}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-full bg-warning" aria-hidden="true" />
            {t.about.archLegendPrediction}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-full bg-normal" aria-hidden="true" />
            {t.about.archLegendServe}
          </span>
        </div>
      </div>

      {/* Desktop Interactive Architecture Blueprint SVG */}
      <div className="hidden overflow-x-auto rounded-[16px] border border-border bg-background/70 p-3 md:block">
        <svg
          viewBox="0 0 960 264"
          className="h-auto w-full min-w-[780px] select-none"
          role="img"
          aria-label={t.about.archTitle}
        >
          <defs>
            <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1" fill="var(--muted-foreground)" fillOpacity="0.16" />
            </pattern>
            <marker
              id={arrowPrimary}
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 1 1 L 7 4 L 1 7 Z" fill="var(--primary)" />
            </marker>
            <marker
              id={arrowWarn}
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 1 1 L 7 4 L 1 7 Z" fill="var(--warning)" />
            </marker>
            <marker
              id={arrowNormal}
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 1 1 L 7 4 L 1 7 Z" fill="var(--normal)" />
            </marker>
          </defs>

          {/* Blueprint subtle dot grid */}
          <rect x="0" y="0" width="960" height="264" rx="12" fill={`url(#${gridId})`} />

          {/* Connectors: solid faint rails + animated flow overlays + arrowheads */}
          <g fill="none" strokeWidth="2" strokeLinecap="round">
            {/* Simulator -> Mosquitto */}
            <path d="M 148 132 L 194 132" stroke="var(--border)" />
            <path
              d="M 148 132 L 194 132"
              stroke="var(--primary)"
              markerEnd={`url(#${arrowPrimary})`}
              className="svg-flow-line"
            />

            {/* Mosquitto -> Ingestion (top fan-out) */}
            <path d="M 328 118 C 360 118, 358 62, 390 62" stroke="var(--border)" />
            <path
              d="M 328 118 C 360 118, 358 62, 390 62"
              stroke="var(--primary)"
              markerEnd={`url(#${arrowPrimary})`}
              className="svg-flow-line"
            />

            {/* Mosquitto -> ONNX Worker (bottom fan-out) */}
            <path d="M 328 146 C 360 146, 358 202, 390 202" stroke="var(--border)" />
            <path
              d="M 328 146 C 360 146, 358 202, 390 202"
              stroke="var(--primary)"
              markerEnd={`url(#${arrowPrimary})`}
              className="svg-flow-line"
            />

            {/* Ingestion -> InfluxDB */}
            <path d="M 540 56 L 602 56" stroke="var(--border)" />
            <path
              d="M 540 56 L 602 56"
              stroke="var(--primary)"
              markerEnd={`url(#${arrowPrimary})`}
              className="svg-flow-line"
            />

            {/* ONNX Worker -> InfluxDB (rul_prediction cross-link) */}
            <path d="M 540 186 C 574 186, 570 74, 602 74" stroke="var(--border)" />
            <path
              d="M 540 186 C 574 186, 570 74, 602 74"
              stroke="var(--warning)"
              markerEnd={`url(#${arrowWarn})`}
              className="svg-flow-line"
            />

            {/* ONNX Worker -> PostgreSQL (alert upsert) */}
            <path d="M 540 206 L 602 206" stroke="var(--border)" />
            <path
              d="M 540 206 L 602 206"
              stroke="var(--warning)"
              markerEnd={`url(#${arrowWarn})`}
              className="svg-flow-line"
            />

            {/* InfluxDB -> FastAPI + Web */}
            <path d="M 748 62 C 778 62, 774 120, 802 120" stroke="var(--border)" />
            <path
              d="M 748 62 C 778 62, 774 120, 802 120"
              stroke="var(--normal)"
              markerEnd={`url(#${arrowNormal})`}
              className="svg-flow-line"
            />

            {/* PostgreSQL -> FastAPI + Web */}
            <path d="M 748 202 C 778 202, 774 144, 802 144" stroke="var(--border)" />
            <path
              d="M 748 202 C 778 202, 774 144, 802 144"
              stroke="var(--normal)"
              markerEnd={`url(#${arrowNormal})`}
              className="svg-flow-line"
            />
          </g>

          {/* Compact edge protocol pill annotations */}
          <g fontSize="9.5" fontWeight="700" textAnchor="middle">
            <rect x="150" y="109" width="44" height="16" rx="5" fill="var(--card)" stroke="var(--border)" />
            <text x="172" y="120" fill="var(--muted-foreground)">QoS 1</text>

            <rect x="546" y="34" width="52" height="16" rx="5" fill="var(--card)" stroke="var(--border)" />
            <text x="572" y="45" fill="var(--muted-foreground)">Batch 50</text>

            <rect x="547" y="214" width="50" height="16" rx="5" fill="var(--card)" stroke="var(--border)" />
            <text x="572" y="225" fill="var(--warning)">Upsert</text>

            <rect x="752" y="124" width="46" height="16" rx="5" fill="var(--card)" stroke="var(--border)" />
            <text x="775" y="135" fill="var(--normal)">SSE 1s</text>
          </g>

          {/* Interactive Stage Nodes */}
          {VISUAL_NODES.map((node) => {
            const step = stepsById[node.stepId];
            if (!step) {
              return null;
            }
            const isSelected = activeId === node.stepId;
            const title = node.titleOverride ?? step.shortTitle;

            return (
              <g
                key={node.key}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${step.step} ${node.titleOverride ?? step.title}`}
                onClick={() => setActiveId(node.stepId)}
                onKeyDown={(evt) => {
                  if (evt.key === 'Enter' || evt.key === ' ') {
                    evt.preventDefault();
                    setActiveId(node.stepId);
                  }
                }}
                className="cursor-pointer outline-none"
              >
                {/* Card shell */}
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.w}
                  height={node.h}
                  rx="14"
                  fill={isSelected ? 'var(--hero)' : 'var(--card)'}
                  stroke={isSelected ? node.accent : 'var(--border)'}
                  strokeWidth={isSelected ? '2' : '1.25'}
                />

                {/* Top accent bar */}
                <rect
                  x={node.x + 12}
                  y={node.y + 1}
                  width="36"
                  height="3"
                  rx="1.5"
                  fill={node.accent}
                  fillOpacity={isSelected ? 1 : 0.65}
                />

                {/* Custom SVG glyph badge */}
                <rect
                  x={node.x + 11}
                  y={node.y + 14}
                  width="24"
                  height="24"
                  rx="7"
                  fill={isSelected ? 'rgba(255,255,255,0.08)' : 'var(--muted)'}
                />
                <NodeGlyph
                  nodeKey={node.key}
                  x={node.x + 15}
                  y={node.y + 18}
                  color={isSelected ? '#9be4ea' : node.accent}
                />

                {/* Step tag */}
                <text
                  x={node.x + node.w - 12}
                  y={node.y + 24}
                  fill={isSelected ? '#9be4ea' : 'var(--muted-foreground)'}
                  fontSize="9.5"
                  fontWeight="800"
                  textAnchor="end"
                >
                  {step.step}
                </text>

                {/* Primary node title */}
                <text
                  x={node.x + 12}
                  y={node.y + 52}
                  fill={isSelected ? '#eef7f7' : 'var(--foreground)'}
                  fontSize="12.5"
                  fontWeight="800"
                >
                  {title}
                </text>

                {/* Micro protocol spec */}
                <text
                  x={node.x + 12}
                  y={node.y + 64}
                  fill={isSelected ? '#b2d5d8' : 'var(--muted-foreground)'}
                  fontSize="9.5"
                  fontWeight="600"
                >
                  {node.spec}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Mobile stage selector pills */}
      <div className="flex flex-wrap gap-1.5 md:hidden" role="group" aria-label={t.about.archTitle}>
        {t.about.steps.map((step) => {
          const isSelected = activeId === step.id;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setActiveId(step.id)}
              aria-pressed={isSelected}
              className={cn(
                'rounded-[10px] border px-3 py-1.5 text-[12.5px] font-bold transition-colors cursor-pointer',
                isSelected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-muted text-foreground',
              )}
            >
              {step.step} {step.shortTitle}
            </button>
          );
        })}
      </div>

      {/* Selected stage detail bar */}
      {activeStep && (
        <div className="flex flex-wrap items-start gap-3.5 rounded-[14px] border border-primary/25 bg-primary/[0.06] px-4 py-3.5">
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-primary/15 text-primary">
            <ActiveIcon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[11px] font-extrabold text-primary">
                {t.about.stepPrefix} {activeStep.step}
              </span>
              <h3 className="text-[15px] font-extrabold tracking-[-0.02em] text-foreground">
                {activeStep.title}
              </h3>
              <span className="rounded-md bg-muted px-2 py-0.5 text-[11.5px] font-semibold text-muted-foreground">
                {activeStep.protocol}
              </span>
            </div>
            <p className="max-w-[78ch] text-[13.5px] leading-relaxed text-foreground/85">
              {activeStep.detail}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
