import { useId, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { getSensorMeta } from '@/lib/sensors';
import { cn } from '@/lib/utils';

interface EngineProbe {
  sensorId: string;
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  color: string;
  stage: string;
}

const ENGINE_PROBES: readonly EngineProbe[] = [
  {
    sensorId: 's_2',
    x: 132,
    y: 80,
    labelX: 112,
    labelY: 22,
    color: '#7ad3da',
    stage: 'LPC',
  },
  {
    sensorId: 's_11',
    x: 196,
    y: 83,
    labelX: 204,
    labelY: 22,
    color: '#55b4bc',
    stage: 'HPC',
  },
  {
    sensorId: 's_12',
    x: 248,
    y: 141,
    labelX: 248,
    labelY: 200,
    color: '#e6a54a',
    stage: 'Combustor',
  },
  {
    sensorId: 's_4',
    x: 326,
    y: 78,
    labelX: 344,
    labelY: 22,
    color: '#f08080',
    stage: 'LPT',
  },
];

/**
 * High-bypass NASA C-MAPSS turbofan cutaway SVG with multi-stage compressor/turbine blades,
 * annular combustor glow, bypass vs core airflow streamlines, and interactive sensor probes.
 */
export function TurbofanHeroSvg() {
  const { locale, t } = useI18n();
  const [selectedSensorId, setSelectedSensorId] = useState<string>('s_4');
  const uid = useId();

  const nacelleGrad = `${uid}-nacelle`;
  const coreThermalGrad = `${uid}-thermal`;
  const spinnerGrad = `${uid}-spinner`;
  const flameGrad = `${uid}-flame`;
  const plumeGrad = `${uid}-plume`;
  const curveGrad = `${uid}-curve`;

  const selectedMeta = getSensorMeta(selectedSensorId);
  const selectedProbe =
    ENGINE_PROBES.find((p) => p.sensorId === selectedSensorId) ?? ENGINE_PROBES[3];

  return (
    <figure className="flex h-full flex-col justify-between gap-3 rounded-[16px] border border-white/[0.11] bg-[#04191c]/80 p-4 backdrop-blur-sm">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold tracking-[0.06em] text-hero-foreground/70 uppercase">
          C-MAPSS Turbofan Cutaway
        </span>
        <span className="text-[11px] font-semibold text-hero-foreground/60">
          {t.about.turbofanBadge}
        </span>
      </div>

      {/* Main Engineering Cutaway SVG */}
      <svg
        viewBox="0 0 440 220"
        className="h-auto w-full select-none"
        role="img"
        aria-label={t.about.turbofanCaption}
      >
        <defs>
          {/* Outer nacelle metallic tint */}
          <linearGradient id={nacelleGrad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6dc8d0" stopOpacity="0.24" />
            <stop offset="50%" stopColor="#0e3c42" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#55b4bc" stopOpacity="0.22" />
          </linearGradient>

          {/* Core thermal progression: cool cyan -> high pressure amber -> hot exhaust coral */}
          <linearGradient id={coreThermalGrad} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#55b4bc" stopOpacity="0.34" />
            <stop offset="38%" stopColor="#55b4bc" stopOpacity="0.45" />
            <stop offset="58%" stopColor="#e6a54a" stopOpacity="0.52" />
            <stop offset="85%" stopColor="#f08080" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#f08080" stopOpacity="0.22" />
          </linearGradient>

          {/* Nose spinner gradient */}
          <linearGradient id={spinnerGrad} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#9be4ea" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#12707a" stopOpacity="0.85" />
          </linearGradient>

          {/* Combustor radial flame */}
          <radialGradient id={flameGrad} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#ffe08a" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#e6a54a" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#f08080" stopOpacity="0" />
          </radialGradient>

          {/* Exhaust plume fade */}
          <linearGradient id={plumeGrad} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f08080" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#f08080" stopOpacity="0" />
          </linearGradient>

          {/* Mini RUL curve gradient */}
          <linearGradient id={curveGrad} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#63c78d" />
            <stop offset="62%" stopColor="#e6a54a" />
            <stop offset="100%" stopColor="#f08080" />
          </linearGradient>
        </defs>

        {/* Subtle technical axis reference line */}
        <line
          x1="12"
          y1="112"
          x2="430"
          y2="112"
          stroke="#9be4ea"
          strokeOpacity="0.14"
          strokeWidth="1"
          strokeDasharray="3 5"
        />

        {/* Animated cool intake & upper/lower bypass airflow streamlines */}
        <g fill="none" stroke="#7ad3da" strokeOpacity="0.42" strokeWidth="1.25" strokeLinecap="round">
          <path d="M 8 76 C 36 74, 52 60, 108 58 C 174 56, 236 60, 290 68" className="svg-flow-slow" />
          <path d="M 8 148 C 36 150, 52 164, 108 166 C 174 168, 236 164, 290 156" className="svg-flow-slow" />
          <path d="M 10 96 L 68 96" className="svg-flow-line" />
          <path d="M 10 128 L 68 128" className="svg-flow-line" />
        </g>

        {/* Outer engine nacelle (upper & lower aerodynamic cowling walls) */}
        <path
          d="M 60 56 C 84 44, 168 42, 248 52 L 304 62 L 298 72 L 244 64 C 172 56, 98 56, 72 64 Z"
          fill={`url(#${nacelleGrad})`}
          stroke="#7ad3da"
          strokeOpacity="0.65"
          strokeWidth="1.25"
        />
        <path
          d="M 60 168 C 84 180, 168 182, 248 172 L 304 162 L 298 152 L 244 160 C 172 168, 98 168, 72 160 Z"
          fill={`url(#${nacelleGrad})`}
          stroke="#7ad3da"
          strokeOpacity="0.65"
          strokeWidth="1.25"
        />

        {/* Nacelle front lip curvature */}
        <path
          d="M 60 56 C 52 84, 52 140, 60 168"
          fill="none"
          stroke="#9be4ea"
          strokeOpacity="0.4"
          strokeWidth="1.2"
        />

        {/* Large front bypass fan blades (upper & lower swept airfoils) */}
        <g fill="#55b4bc" fillOpacity="0.28" stroke="#9be4ea" strokeWidth="1.25">
          <path d="M 74 96 L 78 62 L 88 64 L 84 96 Z" />
          <path d="M 74 128 L 78 162 L 88 160 L 84 128 Z" />
          {/* Secondary perspective fan blades */}
          <path d="M 85 95 L 91 66 L 97 68 L 92 96 Z" fillOpacity="0.16" strokeOpacity="0.55" />
          <path d="M 85 129 L 91 158 L 97 156 L 92 128 Z" fillOpacity="0.16" strokeOpacity="0.55" />
        </g>

        {/* Spinner nosecone */}
        <path
          d="M 38 112 Q 52 98 74 96 L 74 128 Q 52 126 38 112 Z"
          fill={`url(#${spinnerGrad})`}
          stroke="#b8eff3"
          strokeWidth="1.2"
        />
        <path
          d="M 46 109 Q 57 102 70 101"
          fill="none"
          stroke="#eef7f7"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Inner Core Casing (conical LPC -> HPC -> Combustor -> HPT -> LPT -> Exhaust Nozzle) */}
        <path
          d="M 96 78 L 154 84 L 214 87 L 230 82 L 266 82 L 284 86 L 342 78 L 372 88 L 372 136 L 342 146 L 284 138 L 266 142 L 230 142 L 214 137 L 154 140 L 96 146 Z"
          fill={`url(#${coreThermalGrad})`}
          stroke="#9be4ea"
          strokeOpacity="0.65"
          strokeWidth="1.3"
        />

        {/* LPC blades (3 stages, wider spacing) */}
        <g stroke="#9be4ea" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.82">
          <line x1="112" y1="81" x2="112" y2="104" />
          <line x1="112" y1="120" x2="112" y2="143" />
          <line x1="126" y1="82" x2="126" y2="104" />
          <line x1="126" y1="120" x2="126" y2="142" />
          <line x1="140" y1="83" x2="140" y2="105" />
          <line x1="140" y1="119" x2="140" y2="141" />
        </g>

        {/* HPC blades (5 tighter high-compression stages) */}
        <g stroke="#7ad3da" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.9">
          {[162, 173, 184, 195, 206].map((xPos) => (
            <g key={xPos}>
              <line x1={xPos} y1="86" x2={xPos} y2="105" />
              <line x1={xPos} y1="119" x2={xPos} y2="138" />
            </g>
          ))}
        </g>

        {/* Annular Combustor Chamber (upper + lower flame liners) */}
        <g>
          <rect
            x="224"
            y="85"
            width="46"
            height="19"
            rx="7"
            fill={`url(#${flameGrad})`}
            stroke="#e6a54a"
            strokeOpacity="0.85"
            strokeWidth="1.2"
            className="svg-flame"
          />
          <rect
            x="224"
            y="120"
            width="46"
            height="19"
            rx="7"
            fill={`url(#${flameGrad})`}
            stroke="#e6a54a"
            strokeOpacity="0.85"
            strokeWidth="1.2"
            className="svg-flame"
          />
          {/* Fuel injector dots */}
          <circle cx="229" cy="94.5" r="2.2" fill="#ffe08a" />
          <circle cx="229" cy="129.5" r="2.2" fill="#ffe08a" />
        </g>

        {/* HPT (2 dense stages) & LPT (3 expanding stages) turbine blades */}
        <g stroke="#f08080" strokeWidth="1.7" strokeLinecap="round" strokeOpacity="0.88">
          {/* HPT */}
          <line x1="286" y1="87" x2="286" y2="105" />
          <line x1="286" y1="119" x2="286" y2="137" />
          <line x1="297" y1="86" x2="297" y2="105" />
          <line x1="297" y1="119" x2="297" y2="138" />
          {/* LPT */}
          <line x1="312" y1="83" x2="312" y2="105" />
          <line x1="312" y1="119" x2="312" y2="141" />
          <line x1="325" y1="81" x2="325" y2="105" />
          <line x1="325" y1="119" x2="325" y2="143" />
          <line x1="338" y1="80" x2="338" y2="105" />
          <line x1="338" y1="119" x2="338" y2="144" />
        </g>

        {/* Dual coaxial shafts (N1 inner low-pressure shaft + N2 outer high-pressure spool) */}
        <rect
          x="156"
          y="106.5"
          width="144"
          height="11"
          rx="3"
          fill="#0c2e33"
          stroke="#e6a54a"
          strokeOpacity="0.65"
          strokeWidth="1.1"
        />
        <rect
          x="74"
          y="109.5"
          width="274"
          height="5"
          rx="2.5"
          fill="#55b4bc"
          fillOpacity="0.85"
        />

        {/* Exhaust plug cone & hot thermal plume */}
        <path
          d="M 352 94 L 398 112 L 352 130 Z"
          fill="#f08080"
          fillOpacity="0.28"
          stroke="#f08080"
          strokeOpacity="0.75"
          strokeWidth="1.25"
        />
        <path
          d="M 372 88 L 434 98 L 434 126 L 372 136 Z"
          fill={`url(#${plumeGrad})`}
        />
        <g fill="none" stroke="#f08080" strokeOpacity="0.58" strokeWidth="1.25" strokeLinecap="round">
          <path d="M 382 100 L 428 100" className="svg-flow-line" />
          <path d="M 396 112 L 434 112" className="svg-flow-line" />
          <path d="M 382 124 L 428 124" className="svg-flow-line" />
        </g>

        {/* Stage callout labels along the lower duct */}
        <g fill="#eef7f7" fillOpacity="0.6" fontSize="8.5" fontWeight="800" textAnchor="middle">
          <text x="82" y="177">FAN</text>
          <text x="126" y="156">LPC</text>
          <text x="184" y="151">HPC</text>
          <text x="324" y="158">LPT</text>
        </g>

        {/* Interactive Pulsing Sensor Probes */}
        {ENGINE_PROBES.map((probe) => {
          const isSelected = probe.sensorId === selectedSensorId;
          const meta = getSensorMeta(probe.sensorId);
          const chipLabel = meta ? `${probe.sensorId} ${meta.code}` : probe.sensorId;
          const pillW = 78;
          const pillX = Math.max(4, Math.min(440 - pillW - 4, probe.labelX - pillW / 2));
          const pillY = probe.labelY - 11;
          const lineEndY = probe.labelY < probe.y ? pillY + 22 : pillY;

          return (
            <g
              key={probe.sensorId}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={meta ? `${meta.name[locale]} (${probe.sensorId})` : probe.sensorId}
              onClick={() => setSelectedSensorId(probe.sensorId)}
              onMouseEnter={() => setSelectedSensorId(probe.sensorId)}
              onKeyDown={(evt) => {
                if (evt.key === 'Enter' || evt.key === ' ') {
                  evt.preventDefault();
                  setSelectedSensorId(probe.sensorId);
                }
              }}
              className="cursor-pointer outline-none"
            >
              {/* Leader line */}
              <line
                x1={probe.x}
                y1={probe.y}
                x2={probe.labelX}
                y2={lineEndY}
                stroke={probe.color}
                strokeOpacity={isSelected ? 0.95 : 0.45}
                strokeWidth={isSelected ? '1.6' : '1.1'}
                strokeDasharray={isSelected ? undefined : '3 2'}
              />

              {/* Pulsing sensor node on engine body */}
              {isSelected && (
                <circle
                  cx={probe.x}
                  cy={probe.y}
                  r="4.5"
                  fill="none"
                  stroke={probe.color}
                  strokeWidth="1.5"
                  className="svg-probe-pulse"
                />
              )}
              <circle
                cx={probe.x}
                cy={probe.y}
                r={isSelected ? '5' : '3.8'}
                fill={probe.color}
                stroke="#04191c"
                strokeWidth="1.5"
              />

              {/* Probe chip */}
              <rect
                x={pillX}
                y={pillY}
                width={pillW}
                height="22"
                rx="7"
                fill={isSelected ? '#0b3237' : '#061f23'}
                stroke={probe.color}
                strokeOpacity={isSelected ? 1 : 0.48}
                strokeWidth={isSelected ? '1.6' : '1'}
              />
              <text
                x={pillX + pillW / 2}
                y={pillY + 14.5}
                fill={isSelected ? '#eef7f7' : '#c6dadb'}
                fontSize="9.5"
                fontWeight="800"
                textAnchor="middle"
              >
                {chipLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Active sensor probe inspector + airflow legend */}
      {selectedMeta && selectedProbe && (
        <div className="space-y-2 rounded-[12px] border border-white/[0.09] bg-white/[0.045] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: selectedProbe.color }}
                aria-hidden="true"
              />
              <span className="text-[12.5px] font-extrabold text-hero-foreground">
                {selectedMeta.name[locale]}
              </span>
              <span className="rounded bg-white/[0.09] px-1.5 py-0.5 text-[10.5px] font-bold text-hero-foreground/80">
                {selectedMeta.id} ({selectedMeta.unit})
              </span>
            </div>

            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                selectedMeta.wearDirection === 'up'
                  ? 'bg-[#f08080]/20 text-[#f5a3a3]'
                  : 'bg-[#e6a54a]/20 text-[#f3c278]',
              )}
            >
              {selectedMeta.wearDirection === 'up' ? (
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
              )}
              {selectedMeta.wearDirection === 'up'
                ? t.about.turbofanWearUp
                : t.about.turbofanWearDown}
            </span>
          </div>

          <p className="text-[12px] leading-snug text-hero-foreground/75">
            {selectedMeta.hint[locale]}
          </p>

          {/* Compact airflow & RUL bar footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2 text-[10.5px] font-semibold text-hero-foreground/65">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-4 rounded-full bg-[#7ad3da]" aria-hidden="true" />
                {t.about.turbofanBypassFlow}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-1.5 w-4 rounded-full"
                  style={{ background: 'linear-gradient(90deg, #55b4bc, #e6a54a, #f08080)' }}
                  aria-hidden="true"
                />
                {t.about.turbofanCoreFlow}
              </span>
            </div>

            <svg viewBox="0 0 88 14" className="h-3.5 w-[88px]" aria-hidden="true">
              <path
                d="M 2 3 L 34 3 C 52 3, 64 6, 86 12"
                fill="none"
                stroke={`url(#${curveGrad})`}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="86" cy="12" r="2.3" fill="#f08080" />
            </svg>
          </div>
        </div>
      )}
    </figure>
  );
}
