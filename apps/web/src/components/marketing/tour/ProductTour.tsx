"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import { ChoiceGrid } from "@/components/learner/lesson-shell/ChoiceGrid";
import { stepPromptText } from "@/components/learner/lesson-shell/identity";
import { track } from "@/lib/marketing/analytics";
import { TOUR_STEP_NUMBERS } from "@/lib/marketing/event-schema";
import {
  buildTourFixture,
  TOUR_REVEAL,
  TOUR_SUPPORT_CONFIGS,
  type TourFixture,
  type TourProvenance,
  type TourSupportConfig,
  type TourWorkOutcome,
} from "@/lib/marketing/tour-fixture";
import { AssessmentCta } from "../AssessmentCta";
import { Cta } from "../primitives/Cta";

/**
 * The product tour (D02): a compact, keyboard-operable walkthrough of ONE
 * synthetic learner — Free-plan start → inputs → profile with provenance →
 * reason → adapted lesson → session summary → what may change next.
 *
 * The lesson step renders the REAL learner `ChoiceGrid` with a key-free wire
 * step; "Show the answer" flips it to the `support` phase with `TOUR_REVEAL`,
 * the same separate reveal object the live shell receives (A06). Picking a
 * choice marks nothing: this page holds no key to grade with.
 *
 * Figures on the Free step arrive through `freePlan` from the family-pricing
 * view model (null ⇒ copy + safe CTA, no figures). The SyntheticBadge is an
 * async server component, so the server slots it in through `synthetic` and
 * every card that shows learner-like data renders it.
 */

export const TOUR_STEPS = ["free", "inputs", "profile", "reason", "lesson", "summary", "next"] as const;
export type TourStepId = (typeof TOUR_STEPS)[number];

export interface TourFreePlanFacts {
  /** Catalog display name, e.g. "AIVO Free". */
  name: string;
  /** Formatted once by the adapter, e.g. "$0". */
  price: string;
  tutors: number;
  minutes: number;
  trialDays: number;
}

export interface ProductTourProps {
  freePlan: TourFreePlanFacts | null;
  /** appHostUrl("/signup?plan=free") — the Free/signup return path. */
  signupHref: string;
  pricingHref: string;
  /** `<SyntheticBadge />`, rendered server-side; the parent card is `relative`. */
  synthetic: React.ReactNode;
}

type Translate = ReturnType<typeof useTranslations>;

const CARD = "relative rounded-card border border-subtle bg-card p-6 shadow-card";
const STEP_TITLE = "mt-2 font-heading text-[22px] font-bold text-ink";
const STEP_BODY = "mt-2 max-w-[68ch] font-body text-[15px] leading-relaxed text-muted-strong";
const NOTE = "mt-3 font-body text-[13px] leading-relaxed text-muted-strong";
const EYEBROW = "font-body text-xs font-extrabold uppercase tracking-[0.08em] text-muted";
const FOCUS = "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2";
const CHIP = "inline-flex shrink-0 items-center whitespace-nowrap rounded-pill border px-[11px] py-1 text-[10.5px] font-body font-extrabold";
const NAV_BUTTON = `hit-target inline-flex items-center justify-center rounded-pill border-[1.5px] border-default bg-card px-5 py-2.5 font-body text-sm font-bold text-ink transition hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none ${FOCUS}`;

/** Chip colours mirror the evidence palette in primitives/StatusChip. */
const PROVENANCE_CLASSES: Record<TourProvenance, string> = {
  observed: "text-emerald-700 bg-emerald-50 border-emerald-200",
  adult_reported: "text-cyan-700 bg-cyan-50 border-cyan-200",
  not_assessed: "text-slate-600 bg-slate-100 border-dashed border-slate-300",
};

const OUTCOME_CLASSES: Record<TourWorkOutcome, string> = {
  independent: "text-emerald-700 bg-emerald-50 border-emerald-200",
  supported: "text-violet-800 bg-violet-50 border-violet-200",
  not_assessed: "text-slate-600 bg-slate-100 border-dashed border-slate-300",
};

export function ProductTour({ freePlan, signupHref, pricingHref, synthetic }: ProductTourProps) {
  const t = useTranslations("marketing.gtm.tour.walkthrough");
  const td = useTranslations("marketing.gtm.tour.walkthrough.data");
  const tc = useTranslations("marketing.cta");
  const fixture = React.useMemo(() => buildTourFixture((key) => td(key)), [td]);

  const [active, setActive] = React.useState(0);
  const [cfg, setCfg] = React.useState<TourSupportConfig>("focus");
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const opened = React.useRef(false);
  const lastStepTracked = React.useRef<number | null>(null);

  // Once per mount, even under StrictMode's doubled effects.
  React.useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    track({ name: "product_tour_opened" });
  }, []);

  // Numbers only: the step position (1-based, from the schema's literal
  // tuple so the event is typed 1..7), never what the step shows.
  React.useEffect(() => {
    const step = TOUR_STEP_NUMBERS[active];
    if (lastStepTracked.current === step) return;
    lastStepTracked.current = step;
    track({ name: "tour_step_viewed", step });
  }, [active]);

  const clamp = (index: number) => Math.max(0, Math.min(TOUR_STEPS.length - 1, index));
  const selectTab = (index: number) => {
    const next = clamp(index);
    setActive(next);
    tabRefs.current[next]?.focus();
  };
  const move = (index: number) => {
    setActive(clamp(index));
    panelRef.current?.focus();
  };

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // Arrow semantics follow reading direction so Arabic mirrors.
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const backward = rtl ? "ArrowRight" : "ArrowLeft";
    let next: number | null = null;
    if (event.key === forward || event.key === "ArrowDown") next = (active + 1) % TOUR_STEPS.length;
    else if (event.key === backward || event.key === "ArrowUp") next = (active - 1 + TOUR_STEPS.length) % TOUR_STEPS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TOUR_STEPS.length - 1;
    if (next === null) return;
    event.preventDefault();
    selectTab(next);
  };

  const stepId = TOUR_STEPS[active];

  return (
    <section id="tour" data-testid="product-tour" aria-labelledby="product-tour-title" className="@container scroll-mt-24 bg-surface">
      <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
        <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">{t("eyebrow")}</p>
        <h2 id="product-tour-title" className="mt-3 max-w-[26ch] font-heading text-section-h2-sub font-bold text-ink">
          {t("title")}
        </h2>
        <p className="mt-3 max-w-[68ch] font-body text-base leading-relaxed text-muted-strong">{t("body")}</p>

        {/* The synthetic learner strip — learner-like data ⇒ badge */}
        <div data-testid="tour-learner" className="relative mt-6 flex items-center gap-3 rounded-card border border-subtle bg-card p-4 pe-28 shadow-card">
          {synthetic}
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl text-xl text-ink-inverse" style={{ background: fixture.tutor.color }}>
            {fixture.tutor.emoji}
          </span>
          <div className="min-w-0">
            <p className="font-body text-sm font-extrabold text-ink">{t("learnerLabel", { name: fixture.learnerName })}</p>
            <p className="mt-0.5 font-body text-xs font-bold text-muted-strong">{t("tutorLabel", { tutor: fixture.tutor.name })}</p>
          </div>
        </div>

        <div role="tablist" aria-label={t("tablistLabel")} onKeyDown={onTabKeyDown} className="mt-8 flex flex-wrap gap-2">
          {TOUR_STEPS.map((id, i) => {
            const selected = i === active;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`tour-tab-${id}`}
                aria-selected={selected}
                aria-controls="tour-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => selectTab(i)}
                className={`hit-target inline-flex items-center gap-2 rounded-pill border-[1.5px] px-4 py-2 font-body text-[13.5px] font-bold transition motion-reduce:transition-none ${FOCUS} ${
                  selected ? "border-primary bg-primary text-ink-inverse shadow-purple" : "border-default bg-card text-ink hover:bg-surface-hover"
                }`}
              >
                <span aria-hidden className={`grid size-6 place-items-center rounded-full text-xs font-extrabold ${selected ? "bg-glass text-ink-inverse" : "bg-violet-50 text-primary-dark"}`}>
                  {i + 1}
                </span>
                {t(`tabs.${id}`)}
              </button>
            );
          })}
        </div>

        <div
          ref={panelRef}
          role="tabpanel"
          id="tour-panel"
          aria-labelledby={`tour-tab-${stepId}`}
          tabIndex={0}
          className={`mt-4 rounded-card ${FOCUS}`}
        >
          <p className={EYEBROW}>{t("stepOf", { current: active + 1, total: TOUR_STEPS.length })}</p>
          {stepId === "free" ? (
            <FreeStep t={t} freePlan={freePlan} signupHref={signupHref} pricingHref={pricingHref} pricingLabel={tc("seeFamilyPricing")} />
          ) : stepId === "inputs" ? (
            <InputsStep t={t} />
          ) : stepId === "profile" ? (
            <ProfileStep t={t} fixture={fixture} synthetic={synthetic} />
          ) : stepId === "reason" ? (
            <ReasonStep t={t} fixture={fixture} synthetic={synthetic} />
          ) : stepId === "lesson" ? (
            <LessonStep t={t} fixture={fixture} cfg={cfg} onCfg={setCfg} synthetic={synthetic} />
          ) : stepId === "summary" ? (
            <SummaryStep t={t} fixture={fixture} synthetic={synthetic} />
          ) : (
            <NextStep t={t} fixture={fixture} signupHref={signupHref} pricingHref={pricingHref} pricingLabel={tc("seeFamilyPricing")} />
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => move(active - 1)} disabled={active === 0} className={NAV_BUTTON}>
            {t("prev")}
          </button>
          <button type="button" onClick={() => move(active + 1)} disabled={active === TOUR_STEPS.length - 1} className={NAV_BUTTON}>
            {t("next")}
          </button>
        </div>

        <p className="mt-6 max-w-[72ch] font-body text-[13px] leading-relaxed text-muted-strong">{t("disclaimer")}</p>
      </div>
    </section>
  );
}

function ProvenanceChip({ t, provenance }: { t: Translate; provenance: TourProvenance }) {
  return <span className={`${CHIP} ${PROVENANCE_CLASSES[provenance]}`}>{t(`provenance.${provenance}`)}</span>;
}

function OutcomeChip({ t, outcome }: { t: Translate; outcome: TourWorkOutcome }) {
  return <span className={`${CHIP} ${OUTCOME_CLASSES[outcome]}`}>{t(`outcome.${outcome}`)}</span>;
}

function FreeStep({
  t,
  freePlan,
  signupHref,
  pricingHref,
  pricingLabel,
}: {
  t: Translate;
  freePlan: TourFreePlanFacts | null;
  signupHref: string;
  pricingHref: string;
  pricingLabel: string;
}) {
  return (
    <article className={CARD} data-testid="tour-step-free">
      <h3 className={STEP_TITLE}>{t("steps.free.title")}</h3>
      <p className={STEP_BODY}>{t("steps.free.body")}</p>
      {freePlan ? (
        <ul className="mt-4 grid gap-2 sm:grid-cols-3">
          {[
            t("steps.free.price", { name: freePlan.name, price: freePlan.price }),
            t("steps.free.includes", { tutors: freePlan.tutors, minutes: freePlan.minutes }),
            t("steps.free.trials", { days: freePlan.trialDays }),
          ].map((line) => (
            <li key={line} className="rounded-xl border border-violet-100 bg-violet-50 px-4 py-3 font-body text-sm font-bold text-ink-2">
              {line}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 font-body text-sm text-amber-800">{t("steps.free.degraded")}</p>
      )}
      <p className={NOTE}>{t("steps.free.noCard")}</p>
      <div className="mt-5 flex flex-wrap items-center gap-3.5">
        <AssessmentCta href={signupHref} from="product_tour_free" size="default">
          {t("steps.free.cta")}
        </AssessmentCta>
        <Cta href={pricingHref} variant="secondary">
          {pricingLabel}
        </Cta>
      </div>
    </article>
  );
}

function InputsStep({ t }: { t: Translate }) {
  return (
    <article className={CARD} data-testid="tour-step-inputs">
      <h3 className={STEP_TITLE}>{t("steps.inputs.title")}</h3>
      <p className={STEP_BODY}>{t("steps.inputs.body")}</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {(
          [
            { key: "adult", provenance: "adult_reported", items: ["how", "correct"], tone: "border-cyan-200 bg-cyan-50" },
            { key: "child", provenance: "observed", items: ["activities", "supports"], tone: "border-emerald-200 bg-emerald-50" },
          ] as const
        ).map((column) => (
          <div key={column.key} className={`rounded-2xl border p-5 ${column.tone}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-heading text-[17px] font-semibold text-ink">{t(`steps.inputs.${column.key}.title`)}</h4>
              <ProvenanceChip t={t} provenance={column.provenance} />
            </div>
            <ul className="mt-3 flex flex-col gap-2">
              {column.items.map((item) => (
                <li key={item} className="font-body text-sm leading-relaxed text-ink-2">
                  {t(`steps.inputs.${column.key}.items.${item}`)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </article>
  );
}

function ProfileStep({ t, fixture, synthetic }: { t: Translate; fixture: TourFixture; synthetic: React.ReactNode }) {
  return (
    <article className={CARD} data-testid="tour-step-profile">
      {synthetic}
      <h3 className={`${STEP_TITLE} pe-28`}>{t("steps.profile.title")}</h3>
      <p className={STEP_BODY}>{t("steps.profile.body")}</p>
      <ul className="mt-4 flex flex-col gap-3">
        {fixture.profile.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-subtle bg-canvas px-4 py-3">
            <ProvenanceChip t={t} provenance={row.provenance} />
            <span className="font-body text-sm leading-relaxed text-ink-2">{row.text}</span>
          </li>
        ))}
      </ul>
      <p className={NOTE}>{t("steps.profile.note")}</p>
    </article>
  );
}

function ReasonStep({ t, fixture, synthetic }: { t: Translate; fixture: TourFixture; synthetic: React.ReactNode }) {
  return (
    <article className="relative rounded-card border border-violet-100 bg-violet-50 p-6" data-testid="tour-step-reason">
      {synthetic}
      <h3 className={`${STEP_TITLE} pe-28`}>{t("steps.reason.title")}</h3>
      <p className="mt-3 max-w-[68ch] font-body text-[15px] leading-relaxed text-ink-2">{fixture.reason}</p>
      <p className="mt-3 font-body text-[12.5px] font-bold text-muted-strong">{t("steps.reason.note")}</p>
      <p className="mt-1.5 font-body text-[12.5px] font-bold text-muted-strong">{t("steps.reason.transparency")}</p>
    </article>
  );
}

function LessonStep({
  t,
  fixture,
  cfg,
  onCfg,
  synthetic,
}: {
  t: Translate;
  fixture: TourFixture;
  cfg: TourSupportConfig;
  onCfg: (cfg: TourSupportConfig) => void;
  synthetic: React.ReactNode;
}) {
  const [phase, setPhase] = React.useState<StepPhase>("idle");
  const [picked, setPicked] = React.useState(false);
  const step = fixture.lesson.steps[fixture.demoStepIndex];
  const renderProfile = fixture.renderProfiles[cfg];
  const support = phase === "support";

  const switchConfig = (next: TourSupportConfig) => {
    onCfg(next);
    setPhase("idle");
    setPicked(false);
  };

  return (
    <article className={CARD} data-testid="tour-step-lesson">
      {synthetic}
      <h3 className={`${STEP_TITLE} pe-28`}>{t("steps.lesson.title")}</h3>
      <p className={STEP_BODY}>{t("steps.lesson.body")}</p>

      <fieldset className="mt-4">
        <legend className={EYEBROW}>{t("steps.lesson.configLabel")}</legend>
        <div className="mt-2 inline-flex flex-wrap gap-1.5 rounded-pill border border-default bg-card p-1.5">
          {TOUR_SUPPORT_CONFIGS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={cfg === key}
              onClick={() => switchConfig(key)}
              className={`hit-target rounded-pill px-3.5 py-1.5 font-body text-[12.5px] font-bold transition motion-reduce:transition-none ${FOCUS} ${
                cfg === key ? "bg-primary text-ink-inverse" : "text-muted-strong hover:bg-surface-hover"
              }`}
            >
              {t(`configs.${key}`)}
            </button>
          ))}
        </div>
        <p className={NOTE}>{t("steps.lesson.configNote")}</p>
      </fieldset>

      <div className="mt-4 rounded-xl border border-violet-100 bg-violet-50 p-4">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl text-xl text-ink-inverse" style={{ background: fixture.tutor.color }}>
            {fixture.tutor.emoji}
          </span>
          <div className="min-w-0">
            <p className="font-body text-sm font-extrabold text-ink">{fixture.lesson.title}</p>
            <p className="mt-0.5 font-body text-xs font-bold text-muted-strong">{renderProfile.brainLine}</p>
          </div>
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-1.5 font-body text-[13px] leading-relaxed text-ink-2 sm:grid-cols-2">
          {(
            [
              ["objective", fixture.lesson.objective],
              ["why", fixture.lesson.why],
              ["alreadyKnow", fixture.lesson.already.join(" · ")],
              ["byEnd", fixture.lesson.byEnd],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <dt className="inline font-extrabold text-ink">{t(`steps.lesson.${key}`)}: </dt>
              <dd className="inline">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <p className={`${EYEBROW} mt-4`}>{t("steps.lesson.supportsTitle")}</p>
      <ul data-testid="tour-supports" className="mt-2 flex flex-wrap gap-2">
        {renderProfile.supports.map((label) => (
          <li key={label} className={`${CHIP} border-violet-200 bg-violet-50 text-violet-800`}>
            {label}
          </li>
        ))}
      </ul>

      <div className="mt-5 rounded-2xl border border-subtle bg-canvas p-4" data-testid="tour-choice-step">
        <p className={`font-heading font-semibold text-ink ${renderProfile.largeText ? "text-[19px]" : "text-[17px]"}`}>
          {stepPromptText(step, renderProfile)}
        </p>
        <div className="mt-3">
          <ChoiceGrid
            key={cfg}
            step={step}
            phase={phase}
            awaitingNext={support}
            reveal={support ? TOUR_REVEAL : null}
            tutor={fixture.tutor}
            largeText={renderProfile.largeText}
            reducedOn={renderProfile.reducedChoices}
            onPick={() => setPicked(true)}
          />
        </div>
        {picked && !support ? (
          <p role="status" className={NOTE}>
            {t("steps.lesson.pickedNote", { tutor: fixture.tutor.name })}
          </p>
        ) : null}
        {step.hints.length ? (
          <details className="mt-3">
            <summary className={`cursor-pointer font-body text-[13px] font-bold text-primary ${FOCUS} rounded`}>{t("steps.lesson.hints")}</summary>
            <ol className="mt-2 list-decimal ps-5 font-body text-[13px] leading-relaxed text-ink-2">
              {step.hints.map((hint) => (
                <li key={hint}>{hint}</li>
              ))}
            </ol>
          </details>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {support ? (
            <button type="button" onClick={() => setPhase("idle")} className={NAV_BUTTON}>
              {t("steps.lesson.reset")}
            </button>
          ) : (
            <button type="button" onClick={() => setPhase("support")} className={NAV_BUTTON}>
              {t("steps.lesson.reveal")}
            </button>
          )}
        </div>
        <p className={NOTE}>{t("steps.lesson.revealNote")}</p>
      </div>
    </article>
  );
}

function SummaryStep({ t, fixture, synthetic }: { t: Translate; fixture: TourFixture; synthetic: React.ReactNode }) {
  return (
    <article className={CARD} data-testid="tour-step-summary">
      {synthetic}
      <h3 className={`${STEP_TITLE} pe-28`}>{t("steps.summary.title")}</h3>
      <p className={STEP_BODY}>{t("steps.summary.body")}</p>
      <ul className="mt-4 flex flex-col gap-3">
        {fixture.summary.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-subtle bg-canvas px-4 py-3">
            <OutcomeChip t={t} outcome={row.outcome} />
            <span className="font-body text-sm leading-relaxed text-ink-2">{row.text}</span>
          </li>
        ))}
      </ul>
      <p className={NOTE}>{t("steps.summary.break")}</p>
      <p className="mt-3 font-body text-sm text-ink-2">
        <span className="font-extrabold text-ink">{t("steps.summary.nextUp")}: </span>
        {fixture.lesson.nextUp}
      </p>
      <p className="mt-3 font-body text-[12.5px] font-bold text-muted-strong">{t("steps.summary.note")}</p>
    </article>
  );
}

function NextStep({
  t,
  fixture,
  signupHref,
  pricingHref,
  pricingLabel,
}: {
  t: Translate;
  fixture: TourFixture;
  signupHref: string;
  pricingHref: string;
  pricingLabel: string;
}) {
  return (
    <article className={CARD} data-testid="tour-step-next">
      <h3 className={STEP_TITLE}>{t("steps.next.title")}</h3>
      <ul className="mt-4 flex flex-col gap-2.5">
        {(["independent", "support", "breaks"] as const).map((item) => (
          <li key={item} className="flex gap-2.5 font-body text-sm leading-relaxed text-ink-2">
            <span aria-hidden className="font-black text-primary">
              ·
            </span>
            {t(`steps.next.items.${item}`)}
          </li>
        ))}
        {/* Stated only because the product supports it (TOUR_FACTS). */}
        {fixture.facts.syllabusAlignmentSupported ? (
          <li className="flex gap-2.5 font-body text-sm leading-relaxed text-ink-2" data-testid="tour-syllabus">
            <span aria-hidden className="font-black text-primary">
              ·
            </span>
            {t("steps.next.syllabus")}
          </li>
        ) : null}
      </ul>
      <div className="mt-6 flex flex-wrap items-center gap-3.5">
        <AssessmentCta href={signupHref} from="product_tour_next" size="default">
          {t("steps.next.cta")}
        </AssessmentCta>
        <Cta href={pricingHref} variant="tertiary">
          {pricingLabel}
        </Cta>
      </div>
    </article>
  );
}
