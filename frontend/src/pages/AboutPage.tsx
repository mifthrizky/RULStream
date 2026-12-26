import { ArrowRight, BookOpen, Gauge } from 'lucide-react';
import { Link } from 'react-router';
import { ArchitectureFlowSvg } from '@/components/about/ArchitectureFlowSvg';
import { TurbofanHeroSvg } from '@/components/about/TurbofanHeroSvg';
import { StatusPill } from '@/components/StatusPill';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

interface AboutPageProps {
  onOpenWelcome: () => void;
}

export function AboutPage({ onOpenWelcome }: AboutPageProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-5">
      {/* Section 1: Asymmetric 7/5 Petrol Hero with Turbofan Cutaway SVG */}
      <section aria-label={t.about.heroAria} className="hero-slab p-6 sm:p-7">
        <div className="grid grid-cols-1 items-center gap-6 min-[1180px]:grid-cols-12">
          {/* Left Editorial Column (7 cols) */}
          <div className="flex flex-col justify-between gap-6 min-[1180px]:col-span-7">
            <div className="space-y-3.5">
              <p className="text-[12px] font-bold tracking-[0.04em] text-[#9be4ea]/85 uppercase">
                {t.about.eyebrow}
              </p>

              <h1 className="max-w-[24ch] text-[28px] leading-[1.15] font-extrabold tracking-[-0.035em] text-balance text-hero-foreground sm:text-[36px]">
                {t.about.headline}
              </h1>

              <p className="max-w-[58ch] text-[14.5px] leading-relaxed font-medium text-hero-foreground/80">
                {t.about.descriptionPrefix} <em>{t.about.descriptionMiddle}</em>{' '}
                {t.about.descriptionSuffix}
              </p>
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center gap-2.5">
              <Button asChild variant="hero" size="default">
                <Link to="/ringkasan">
                  {t.about.openSummaryBtn}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>

              <button
                type="button"
                onClick={onOpenWelcome}
                className="inline-flex h-10 items-center gap-2 rounded-[11px] border border-white/[0.18] bg-white/[0.06] px-4 text-[13.5px] font-bold text-hero-foreground transition-colors duration-150 hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <BookOpen className="h-4 w-4 text-[#9be4ea]" aria-hidden="true" />
                {t.about.openGuideBtn}
              </button>
            </div>

            {/* Inline compact metrics bar (replaces generic 3-box row) */}
            <dl className="flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-white/[0.1] pt-4">
              <div>
                <dt className="text-[11.5px] font-medium text-hero-foreground/60">
                  {t.about.heroStat1Label}
                </dt>
                <dd className="text-[19px] font-extrabold tracking-[-0.025em] text-hero-foreground">
                  {t.about.heroStat1Value}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-medium text-hero-foreground/60">
                  {t.about.heroStat2Label}
                </dt>
                <dd className="text-[19px] font-extrabold tracking-[-0.025em] text-hero-foreground">
                  {t.about.heroStat2Value}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-medium text-hero-foreground/60">
                  {t.about.heroStat3Label}
                </dt>
                <dd className="text-[19px] font-extrabold tracking-[-0.025em] text-[#9be4ea]">
                  {t.about.heroStat3Value}
                </dd>
              </div>
            </dl>
          </div>

          {/* Right Turbofan Engine Telemetry Blueprint SVG (5 cols) */}
          <div className="min-[1180px]:col-span-5">
            <TurbofanHeroSvg />
          </div>
        </div>
      </section>

      {/* Section 2: Interactive Animated Architecture Flow SVG */}
      <ArchitectureFlowSvg />

      {/* Section 3: Asymmetric 7/5 Bento (Measured Model Benchmarks | Risk Policy & Glossary) */}
      <div className="grid grid-cols-1 gap-5 min-[1180px]:grid-cols-12">
        {/* Left (7 cols): Real XGBoost vs 1D-CNN Benchmarks + Measured SLA + Stack */}
        <section
          aria-label={t.about.benchmarkTitle}
          className="surface-card flex flex-col gap-5 p-5 min-[1180px]:col-span-7"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-foreground">
                {t.about.benchmarkTitle}
              </h2>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                {t.about.benchmarkSubtitle}
              </p>
            </div>
            <Gauge className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          </div>

          {/* Visual XGBoost vs 1D-CNN comparison bars (actual metrics.json values) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Test RMSE Comparison */}
            <div className="space-y-3 rounded-[14px] border border-border bg-background/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-bold text-foreground">
                  {t.about.metricRmseLabel}
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between text-[12.5px]">
                    <span className="font-extrabold text-foreground">
                      XGBoost{' '}
                      <span className="ml-1 rounded-md bg-normal-bg px-1.5 py-0.5 text-[10.5px] font-bold text-normal">
                        {t.about.modelWinnerBadge}
                      </span>
                    </span>
                    <span className="font-extrabold text-primary">12.24</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: '61.2%' }} />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-baseline justify-between text-[12.5px]">
                    <span className="font-semibold text-muted-foreground">
                      1D-CNN ({t.about.modelChallengerBadge})
                    </span>
                    <span className="font-bold text-muted-foreground">19.58</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-muted-foreground/45"
                      style={{ width: '97.9%' }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Test NASA Score Comparison */}
            <div className="space-y-3 rounded-[14px] border border-border bg-background/60 p-4">
              <div>
                <span className="text-[12.5px] font-bold text-foreground">
                  {t.about.metricNasaLabel}
                </span>
                <p className="text-[11.5px] text-muted-foreground">{t.about.metricNasaHint}</p>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between text-[12.5px]">
                    <span className="font-extrabold text-foreground">XGBoost</span>
                    <span className="font-extrabold text-normal">221.4</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-normal" style={{ width: '16.1%' }} />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-baseline justify-between text-[12.5px]">
                    <span className="font-semibold text-muted-foreground">1D-CNN</span>
                    <span className="font-bold text-muted-foreground">1,377.0</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-muted-foreground/45"
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 10-Unit Measured Streaming SLA Grid */}
          <div className="space-y-2.5">
            <h3 className="text-[13px] font-extrabold tracking-[-0.015em] text-foreground">
              {t.about.slaTitle}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {t.about.benchmarks.map((item) => (
                <div
                  key={item.label}
                  className="rounded-[12px] border border-border bg-background/60 p-3"
                >
                  <p className="text-[11.5px] font-semibold text-muted-foreground">{item.label}</p>
                  <p className="mt-1 text-[18px] font-extrabold tracking-[-0.025em] text-foreground">
                    {item.value}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    {item.note}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Core Tech Stack */}
          <div className="space-y-2">
            <h3 className="text-[13px] font-extrabold tracking-[-0.015em] text-foreground">
              {t.about.stackTitle}
            </h3>
            <dl className="divide-y divide-border rounded-[12px] border border-border bg-background/50 px-3.5">
              {t.about.stack.map((row) => (
                <div
                  key={row.layer}
                  className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[155px_1fr] sm:gap-3"
                >
                  <dt className="text-[12.5px] font-bold text-foreground">{row.layer}</dt>
                  <dd className="text-[13px] text-muted-foreground">{row.items}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Right (5 cols): Risk Level Policy + Domain Glossary */}
        <section
          aria-label={t.about.riskTitle}
          className="surface-card flex flex-col justify-between gap-5 p-5 min-[1180px]:col-span-5"
        >
          <div className="space-y-3">
            <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-foreground">
              {t.about.riskTitle}
            </h2>

            {/* Visual 3-zone scale strip */}
            <div className="space-y-1.5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-normal/80" style={{ width: '60%' }} />
                <div className="h-full border-l border-card bg-warning/85" style={{ width: '24%' }} />
                <div className="h-full border-l border-card bg-critical/90" style={{ width: '16%' }} />
              </div>
              <div className="flex justify-between text-[11px] font-semibold text-muted-foreground">
                <span>125 cycle</span>
                <span>50</span>
                <span>20</span>
                <span>0</span>
              </div>
            </div>

            <div className="divide-y divide-border rounded-[12px] border border-border bg-background/50 px-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <StatusPill status="CRITICAL" />
                <span className="text-[12.5px] font-semibold text-foreground">
                  {t.about.riskCritical}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <StatusPill status="WARNING" />
                <span className="text-[12.5px] font-semibold text-foreground">
                  {t.about.riskWarning}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <StatusPill status="NORMAL" />
                <span className="text-[12.5px] font-semibold text-foreground">
                  {t.about.riskNormal}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <StatusPill status="WARMING_UP" />
                <span className="text-[12.5px] font-medium text-muted-foreground">
                  {t.about.riskWarming}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-[14.5px] font-extrabold tracking-[-0.015em] text-foreground">
              {t.about.glossaryTitle}
            </h3>
            <dl className="divide-y divide-border">
              {t.about.glossary.map((g) => (
                <div key={g.term} className="grid grid-cols-[84px_1fr] gap-3 py-2.5 text-[13px]">
                  <dt className="font-extrabold text-foreground">{g.term}</dt>
                  <dd className="leading-relaxed text-muted-foreground">{g.desc}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>
    </div>
  );
}
