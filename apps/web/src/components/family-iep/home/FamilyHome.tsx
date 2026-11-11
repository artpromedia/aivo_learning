"use client";

/**
 * W5 §6.1 — the family IEP home at `/family/:learnerId`, rendered over the
 * REAL family overview read (`getCanonicalFamilyOverview` →
 * `GET /api/iep/family/:learnerId/overview`). See familyHomeState.ts for the
 * exhaustive wire→state mapping and for which prototype states are
 * deliberately NOT shipped (no wire source on the family plane).
 *
 * Composition seam: this home never re-implements the canonical overview —
 * the "Full plan & consent center" tile and the consent CTA link INTO the
 * existing `/family/:learnerId/iep` route (`FamilyIepCanonical`, untouched),
 * and only exported shared pieces are composed (`FamilyAskAgent`,
 * `NotEnabledState`).
 */
import * as React from "react";
import Link from "next/link";
import { ArrowDownToLine, BookOpen, CalendarDays, ChartNoAxesColumn, Check, ChevronRight, Coffee, FolderClosed, Sparkles, Target } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  getCanonicalFamilyOverview,
  isCanonicalNotEnabled,
  type CanonicalFamilyOverview,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { FamilyAskAgent } from "@/components/iep-canonical/FamilyAskAgent";
import {
  WARM,
  consentKindLabel,
  derivePhase,
  formatFamilyDate,
  formatFamilyDateTime,
  isNoPlanError,
  meetingTypeLabel,
  upcomingMeeting,
  type FamilyPlanPhase,
} from "./familyHomeState";
import { FamilyLoadingSkeleton, FamilyPageHeader, Kicker, OfflineBanner, WarmCard } from "./FamilyChrome";
import { downloadParentPackage } from "./parentPackageDownload";

/* ----------------------------- journey card ------------------------------ */

/**
 * "Where things are" — three phases, because three is exactly what the wire
 * can distinguish (no plan / plan without an active version / active
 * version). The prototype's four-step journey with per-step placement needs
 * `lifecycleState`, which the family overview does not carry — so it is not
 * drawn (recorded absence, not CSS-hidden).
 */
function JourneyCard({ phase }: { phase: FamilyPlanPhase }) {
  const t = useTranslations("familyIep.home");
  const current = phase === "noPlan" ? 0 : phase === "preparing" ? 1 : 2;
  const steps = [
    { name: t("journeyStep1"), sub: t("journeyStep1Sub") },
    { name: t("journeyStep2"), sub: t("journeyStep2Sub") },
    { name: t("journeyStep3"), sub: t("journeyStep3Sub") },
  ];
  return (
    <WarmCard aria-label={t("journeyLabel")} role="group">
      <Kicker>{t("journeyLabel")}</Kicker>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {steps.map((step, i) => {
          const state = i < current ? "done" : i === current ? "current" : "todo";
          const tile =
            state === "current"
              ? "border-action bg-action/5 text-ink"
              : state === "done"
                ? "border-subtle bg-card text-ink"
                : "border-subtle border-dashed bg-canvas text-muted";
          return (
            <div
              key={step.name}
              data-journey-step={i + 1}
              data-state={state}
              className={`flex flex-col gap-1 rounded-md border p-3 ${tile}`}
            >
              <span
                aria-hidden
                className={`grid size-6 place-items-center rounded-sm text-xs font-semibold ${state === "current" ? "bg-action text-action-fg" : state === "done" ? "bg-action/10 text-action" : "border border-default bg-card text-muted"}`}
              >
                {state === "done" ? <Check className="size-4" aria-hidden /> : i + 1}
              </span>
              <span className="text-sm font-extrabold leading-snug">{step.name}</span>
              <span className="text-xs font-semibold leading-snug">{step.sub}</span>
            </div>
          );
        })}
      </div>
      {phase === "preparing" && (
        <p className="mt-3 font-semibold leading-relaxed text-muted-strong">
          {t("journeyPreparingNote")}
        </p>
      )}
    </WarmCard>
  );
}

/* ---------------------------- needs-me card ------------------------------ */

function NeedsMeCard({ overview }: { overview: CanonicalFamilyOverview }) {
  const t = useTranslations("familyIep.home");
  const locale = useLocale();
  const pending = overview.consentsPending;

  if (pending.length === 0) {
    return (
      <WarmCard aria-label={t("needsMeLabel")} role="group">
        <div className="flex flex-wrap items-start gap-3">
          <Coffee className="size-6 shrink-0 text-muted" aria-hidden />
          <div className="min-w-[200px] flex-1">
            <h2 className="font-heading text-lg font-bold text-ink">
              {t("nothingNeededTitle")}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-strong">
              {t("nothingNeededBody")}
            </p>
          </div>
        </div>
      </WarmCard>
    );
  }

  return (
    <WarmCard highlighted aria-label={t("needsMeLabel")} role="group">
      <div className="flex flex-wrap items-start gap-3">
        <Sparkles className="size-6 shrink-0 text-action" aria-hidden />
        <div className="min-w-[200px] flex-1">
          <h2 className="font-heading text-lg font-bold text-ink">
            {pending.length === 1 ? t("consentNeededTitle") : t("consentNeededTitleMany", { count: pending.length })}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-strong">
            {t("consentNeededBody")}
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {pending.map((c) => {
              const date = formatFamilyDate(c.requestedAt, locale);
              return (
                <li key={c.id} className="text-sm font-semibold text-ink">
                  {date
                    ? t("consentKindLine", { kind: consentKindLabel(t, c.kind), date })
                    : consentKindLabel(t, c.kind)}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </WarmCard>
  );
}

/* ------------------------------ info cards ------------------------------- */

function InfoCards({ learnerId, overview }: { learnerId: string; overview: CanonicalFamilyOverview }) {
  const t = useTranslations("familyIep.home");
  const locale = useLocale();
  const meeting = upcomingMeeting(overview.meetings);
  const firstGoal = overview.goals[0] ?? null;
  if (!meeting && !firstGoal) return null;
  return (
    <div className="grid grid-cols-1 gap-3">
      {meeting && (
        <WarmCard className="flex flex-col gap-1.5 !p-4" data-el="meeting-card">
          <Kicker>{t("meetingCardKicker")}</Kicker>
          <div className="text-sm font-bold text-ink">
            {formatFamilyDateTime(meeting.agreedTime, locale)}
          </div>
          <div className="text-xs font-semibold text-muted">
            {meetingTypeLabel(t, meeting.meetingType)}
            {meeting.purpose ? ` · ${meeting.purpose}` : ""}
          </div>
          <Link
            href={`/family/${learnerId}/documents`}
            className="mt-1 inline-flex min-h-[44px] items-center self-start rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool"
          >
            {t("meetingCardCta")}
          </Link>
        </WarmCard>
      )}
      {firstGoal && (
        <WarmCard className="flex flex-col gap-1.5 !p-4" data-el="progress-card">
          <Kicker>{t("progressCardKicker")}</Kicker>
          <div className="font-bold leading-snug text-ink">
            {firstGoal.statement}
          </div>
          <div className="text-xs font-semibold text-muted">
            {t("goalProgressLabel")} <span className="text-emerald-800">{firstGoal.progress}</span>
          </div>
          <Link
            href={`/family/${learnerId}/progress`}
            className="mt-1 inline-flex min-h-[44px] items-center self-start rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool"
          >
            {t("progressCardCta")}
          </Link>
          <Link
            href={`/family/${learnerId}/reports`}
            className="inline-flex min-h-[44px] items-center self-start text-sm font-semibold text-action underline"
          >
            {t("reportsCta")}
          </Link>
        </WarmCard>
      )}
    </div>
  );
}

/* ------------------------------ goals list ------------------------------- */

function GoalsList({ learnerId, overview }: { learnerId: string; overview: CanonicalFamilyOverview }) {
  const t = useTranslations("familyIep.home");
  if (overview.goals.length === 0) return null;
  return (
    <section aria-labelledby="family-home-goals" className="flex flex-col gap-2">
      <h2 id="family-home-goals" className="text-xs font-semibold uppercase !tracking-[0.06em] text-muted">
        {t("goalsLabel")}
      </h2>
      {overview.goals.map((g) => (
        <Link
          key={g.id}
          href={`/family/${learnerId}/goals/${g.id}`}
          className="flex min-h-[56px] items-center gap-3 rounded-md border border-subtle bg-card px-4 py-3 text-left hover:bg-canvas-cool"
        >
          <Target className="size-5 shrink-0 text-action" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold uppercase !tracking-[0.06em] text-muted">
              {g.domain.replace(/_/g, " ")}
            </span>
            <span className="block font-semibold leading-snug text-ink">
              {g.statement}
            </span>
            <span className="block text-sm font-semibold text-muted">
              {t("goalProgressLabel")} {g.progress}
            </span>
          </span>
          <ChevronRight className="size-4 text-muted rtl:-scale-x-100" aria-hidden />
        </Link>
      ))}
    </section>
  );
}

/* ------------------------------ plan nav --------------------------------- */

function PlanNav({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.home");
  const tiles = [
    { icon: BookOpen, label: t("navFullPlan"), sub: t("navFullPlanSub"), href: `/family/${learnerId}/iep` },
    { icon: ChartNoAxesColumn, label: t("navProgress"), sub: t("progressCardKicker"), href: `/family/${learnerId}/progress` },
    { icon: FolderClosed, label: t("navDocuments"), sub: undefined, href: `/family/${learnerId}/documents` },
  ];
  return (
    <nav aria-label={t("planNavLabel")} className="flex flex-col gap-2">
      <div className="text-xs font-semibold uppercase !tracking-[0.06em] text-muted">
        {t("planNavLabel")}
      </div>
      <div className="flex flex-col gap-2">
        {tiles.map((tile) => (
          <Link
            key={tile.href}
            href={tile.href}
            className="flex min-h-[56px] items-center gap-3 rounded-md border border-subtle bg-card px-4 py-3 hover:bg-canvas-cool"
          >
            <tile.icon className="size-5 shrink-0 text-action" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink">{tile.label}</span>
              {tile.sub && (
                <span className="block text-sm font-semibold leading-snug text-muted">
                  {tile.sub}
                </span>
              )}
            </span>
            <ChevronRight className="size-4 text-muted rtl:-scale-x-100" aria-hidden />
          </Link>
        ))}
      </div>
    </nav>
  );
}

/* ---------------------------- download button ---------------------------- */

function DownloadRecordsButton({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.home");
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setFailed(false);
          const ok = await downloadParentPackage(learnerId);
          setBusy(false);
          if (!ok) setFailed(true);
        }}
        className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        <ArrowDownToLine className="size-4" aria-hidden /> {t("downloadRecords")}
      </button>
      <p className="text-xs font-semibold text-muted">
        {t("downloadRecordsNote")}
      </p>
      {failed && (
        <p role="alert" className="text-xs font-bold text-error">
          {t("downloadFailed")}
        </p>
      )}
    </div>
  );
}

/* -------------------------------- home ----------------------------------- */

export function FamilyHome({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.home");
  const locale = useLocale();
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);

  if (overviewResult.status === "loading") return <FamilyLoadingSkeleton />;

  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) {
      // The honest state keeps the page's identity visible.
      return (
        <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
          <FamilyPageHeader title={t("titleNoName")} />
          <NotEnabledState />
        </div>
      );
    }
    if (isNoPlanError(overviewResult.error)) {
      // Real state, not an error: the overview 404s exactly when no
      // canonical plan row exists for this learner (see familyHomeState.ts).
      return (
        <div className="mx-auto w-full max-w-[1080px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
          <OfflineBanner />
          <FamilyPageHeader title={t("titleNoName")} description={t("subtitle")} />
          <div className="grid gap-6 lg:grid-cols-12">
            <main className="space-y-4 lg:col-span-8">
              <JourneyCard phase="noPlan" />
              <WarmCard role="group" aria-label={t("needsMeLabel")}>
                <div className="flex items-start gap-3">
                  <Target className="mt-0.5 size-6 shrink-0 text-action" aria-hidden />
                  <div>
                    <h2 className="font-heading text-lg font-bold text-ink">{t("noPlanTitle")}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted-strong">{t("noPlanBody")}</p>
                  </div>
                </div>
              </WarmCard>
            </main>
            <aside className="lg:col-span-4">
              <PlanNav learnerId={learnerId} />
            </aside>
          </div>
        </div>
      );
    }
    return (
      <div className="mx-auto w-full max-w-[1080px] p-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <ErrorState title={t("errorTitle")} body={t("errorBody")} onRetry={overviewResult.reload} />
        </section>
      </div>
    );
  }

  const overview = overviewResult.data;
  if (!overview) return null;

  const phase = derivePhase(overview);
  const versionDate = formatFamilyDate(overview.version?.effectiveStart ?? null, locale);

  const primaryAction = overview.consentsPending.length > 0 ? (
    <Link
      href={`/family/${learnerId}/iep`}
      className="inline-flex min-h-[44px] items-center justify-center rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      {t("consentNeededCta")}
    </Link>
  ) : undefined;

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <OfflineBanner />
      <FamilyPageHeader
        eyebrow={overview.learnerName}
        title={overview.learnerName ? t("titleNamed", { name: overview.learnerName }) : t("titleNoName")}
        description={t("subtitle")}
        primaryAction={primaryAction}
      />

      {overview.version && (
        <div
          role="status"
          className="rounded-md border border-subtle bg-card px-4 py-2.5 text-sm font-semibold text-muted-strong"
        >
          {versionDate
            ? t("activeVersionLine", { number: overview.version.versionNumber, date: versionDate })
            : t("activeVersionLineNoDate", { number: overview.version.versionNumber })}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <main className="space-y-4 lg:col-span-8">
          <JourneyCard phase={phase} />
          <NeedsMeCard overview={overview} />
          {phase === "active" && <GoalsList learnerId={learnerId} overview={overview} />}
        </main>
        <aside className="space-y-4 lg:col-span-4">
          {phase === "active" && <InfoCards learnerId={learnerId} overview={overview} />}
          <PlanNav learnerId={learnerId} />
          {overview.version && <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version.id} />}
          <DownloadRecordsButton learnerId={learnerId} />
        </aside>
      </div>
    </div>
  );
}
