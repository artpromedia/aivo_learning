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
import { FamilyLoadingSkeleton, Kicker, OfflineBanner, WarmCard } from "./FamilyChrome";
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
              ? { bg: WARM.purpleTile, border: `2px solid ${WARM.purpleTileBorder}`, color: WARM.purpleTileText }
              : state === "done"
                ? { bg: WARM.greenBg, border: `1px solid ${WARM.greenBorder}`, color: WARM.greenText }
                : { bg: WARM.softBg, border: `1px dashed ${WARM.controlBorder}`, color: WARM.tertiary };
          const dot =
            state === "current"
              ? { bg: WARM.purple, color: "var(--fg-inverse)" }
              : state === "done"
                ? { bg: WARM.greenBorder, color: "#047857" }
                : { bg: WARM.cardBorder, color: WARM.tertiary };
          return (
            <div
              key={step.name}
              data-journey-step={i + 1}
              data-state={state}
              className="flex flex-col gap-1 rounded-2xl p-3"
              style={{ background: tile.bg, border: tile.border, color: tile.color }}
            >
              <span
                aria-hidden
                className="grid size-6 place-items-center rounded-full text-[11px] font-extrabold"
                style={{ background: dot.bg, color: dot.color }}
              >
                {state === "done" ? "✓" : i + 1}
              </span>
              <span className="text-[13px] font-extrabold leading-snug">{step.name}</span>
              <span className="text-[11.5px] font-semibold leading-snug opacity-90">{step.sub}</span>
            </div>
          );
        })}
      </div>
      {phase === "preparing" && (
        <p className="mt-3 text-[12.5px] font-semibold leading-relaxed" style={{ color: WARM.secondary }}>
          {t("journeyPreparingNote")}
        </p>
      )}
    </WarmCard>
  );
}

/* ---------------------------- needs-me card ------------------------------ */

function NeedsMeCard({
  learnerId,
  overview,
}: {
  learnerId: string;
  overview: CanonicalFamilyOverview;
}) {
  const t = useTranslations("familyIep.home");
  const locale = useLocale();
  const pending = overview.consentsPending;

  if (pending.length === 0) {
    return (
      <WarmCard aria-label={t("needsMeLabel")} role="group">
        <div className="flex flex-wrap items-start gap-3">
          <span aria-hidden className="text-[26px]">☕</span>
          <div className="min-w-[200px] flex-1">
            <h2 className="font-heading text-lg font-semibold" style={{ color: WARM.ink }}>
              {t("nothingNeededTitle")}
            </h2>
            <p className="mt-1 text-[14px] font-semibold leading-relaxed" style={{ color: WARM.secondary }}>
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
        <span aria-hidden className="text-[26px]">⭐</span>
        <div className="min-w-[200px] flex-1">
          <h2 className="font-heading text-lg font-semibold" style={{ color: WARM.ink }}>
            {pending.length === 1 ? t("consentNeededTitle") : t("consentNeededTitleMany", { count: pending.length })}
          </h2>
          <p className="mt-1 text-[14px] font-semibold leading-relaxed" style={{ color: WARM.secondary }}>
            {t("consentNeededBody")}
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {pending.map((c) => {
              const date = formatFamilyDate(c.requestedAt, locale);
              return (
                <li key={c.id} className="text-[13px] font-bold" style={{ color: WARM.ink }}>
                  {date
                    ? t("consentKindLine", { kind: consentKindLabel(t, c.kind), date })
                    : consentKindLabel(t, c.kind)}
                </li>
              );
            })}
          </ul>
        </div>
        <Link
          href={`/family/${learnerId}/iep`}
          className="inline-flex min-h-[52px] items-center self-center rounded-full px-6 font-heading text-[16px] font-semibold text-white"
          style={{
            background: `linear-gradient(135deg, ${WARM.purple}, ${WARM.purpleDeep})`,
            boxShadow: "0 8px 20px rgba(91,33,182,0.3)",
          }}
        >
          {t("consentNeededCta")}
        </Link>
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
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {meeting && (
        <WarmCard className="flex flex-col gap-1.5 !p-4" data-el="meeting-card">
          <Kicker>{t("meetingCardKicker")}</Kicker>
          <div className="text-[14px] font-extrabold" style={{ color: WARM.ink }}>
            {formatFamilyDateTime(meeting.agreedTime, locale)}
          </div>
          <div className="text-[12.5px] font-semibold" style={{ color: WARM.tertiary }}>
            {meetingTypeLabel(t, meeting.meetingType)}
            {meeting.purpose ? ` · ${meeting.purpose}` : ""}
          </div>
          <Link
            href={`/family/${learnerId}/documents`}
            className="mt-1 inline-flex min-h-[44px] items-center self-start rounded-full px-4 text-[12.5px] font-extrabold"
            style={{ border: `1.5px solid ${WARM.purpleBorder}`, background: WARM.purpleTint, color: WARM.purpleText }}
          >
            {t("meetingCardCta")}
          </Link>
        </WarmCard>
      )}
      {firstGoal && (
        <WarmCard className="flex flex-col gap-1.5 !p-4" data-el="progress-card">
          <Kicker>{t("progressCardKicker")}</Kicker>
          <div className="line-clamp-2 text-[14px] font-extrabold" style={{ color: WARM.ink }}>
            {firstGoal.statement}
          </div>
          <div className="text-[12.5px] font-semibold" style={{ color: WARM.tertiary }}>
            {t("goalProgressLabel")} <span style={{ color: WARM.greenText }}>{firstGoal.progress}</span>
          </div>
          <Link
            href={`/family/${learnerId}/progress`}
            className="mt-1 inline-flex min-h-[44px] items-center self-start rounded-full px-4 text-[12.5px] font-extrabold"
            style={{ border: `1.5px solid ${WARM.greenBorder}`, background: WARM.greenBg, color: "#047857" }}
          >
            {t("progressCardCta")}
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
      <h2 id="family-home-goals" className="text-[12px] font-extrabold uppercase" style={{ color: WARM.tertiary, letterSpacing: "0.05em" }}>
        {t("goalsLabel")}
      </h2>
      {overview.goals.map((g) => (
        <Link
          key={g.id}
          href={`/family/${learnerId}/goals/${g.id}`}
          className="flex min-h-[56px] items-center gap-3 rounded-2xl bg-white px-3.5 py-2.5"
          style={{ border: `1px solid ${WARM.cardBorder}` }}
        >
          <span aria-hidden className="text-[19px]">🎯</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-extrabold uppercase" style={{ color: WARM.tertiary, letterSpacing: "0.04em" }}>
              {g.domain.replace(/_/g, " ")}
            </span>
            <span className="block text-[13.5px] font-extrabold leading-snug" style={{ color: WARM.ink }}>
              {g.statement}
            </span>
            <span className="block text-[12.5px] font-semibold" style={{ color: WARM.tertiary }}>
              {t("goalProgressLabel")} {g.progress}
            </span>
          </span>
          <span aria-hidden style={{ color: WARM.tertiary }}>›</span>
        </Link>
      ))}
    </section>
  );
}

/* ------------------------------ plan nav --------------------------------- */

function PlanNav({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.home");
  const tiles = [
    { emoji: "📖", label: t("navFullPlan"), sub: t("navFullPlanSub"), href: `/family/${learnerId}/iep` },
    { emoji: "📈", label: t("navProgress"), sub: null, href: `/family/${learnerId}/progress` },
    { emoji: "📁", label: t("navDocuments"), sub: null, href: `/family/${learnerId}/documents` },
  ];
  return (
    <nav aria-label={t("planNavLabel")} className="flex flex-col gap-2">
      <div className="text-[12px] font-extrabold uppercase" style={{ color: WARM.tertiary, letterSpacing: "0.05em" }}>
        {t("planNavLabel")}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {tiles.map((tile) => (
          <Link
            key={tile.href}
            href={tile.href}
            className="flex min-h-[56px] items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5"
            style={{ border: `1px solid ${WARM.cardBorder}` }}
          >
            <span aria-hidden className="text-[19px]">{tile.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-extrabold" style={{ color: WARM.ink }}>{tile.label}</span>
              {tile.sub && (
                <span className="block text-[11.5px] font-semibold leading-snug" style={{ color: WARM.tertiary }}>
                  {tile.sub}
                </span>
              )}
            </span>
            <span aria-hidden style={{ color: WARM.tertiary }}>›</span>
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
        className="inline-flex min-h-[50px] items-center gap-2 self-start rounded-full bg-white text-[14px] font-extrabold disabled:opacity-60"
        style={{ border: `1.5px solid ${WARM.controlBorder}`, color: WARM.secondary, paddingLeft: 18, paddingRight: 18 }}
      >
        <span aria-hidden>⬇️</span> {t("downloadRecords")}
      </button>
      <p className="text-[11.5px] font-semibold" style={{ color: WARM.tertiary }}>
        {t("downloadRecordsNote")}
      </p>
      {failed && (
        <p role="alert" className="text-[12px] font-bold text-error">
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
        <div className="mx-auto w-full max-w-[860px] p-5 sm:p-6">
          <h1 className="font-heading text-[26px] font-semibold leading-tight" style={{ color: WARM.ink }}>
            {t("titleNoName")}
          </h1>
          <NotEnabledState />
        </div>
      );
    }
    if (isNoPlanError(overviewResult.error)) {
      // Real state, not an error: the overview 404s exactly when no
      // canonical plan row exists for this learner (see familyHomeState.ts).
      return (
        <div className="mx-auto flex w-full max-w-[860px] flex-col gap-4 p-5 sm:p-6">
          <OfflineBanner />
          <div>
            <h1 className="font-heading text-[26px] font-semibold leading-tight" style={{ color: WARM.ink }}>
              {t("titleNoName")}
            </h1>
            <p className="mt-1 text-[14px] font-semibold" style={{ color: WARM.tertiary }}>
              {t("subtitle")}
            </p>
          </div>
          <JourneyCard phase="noPlan" />
          <WarmCard role="group" aria-label={t("needsMeLabel")}>
            <div className="flex flex-wrap items-start gap-3">
              <span aria-hidden className="text-[26px]">🌱</span>
              <div className="min-w-[200px] flex-1">
                <h2 className="font-heading text-lg font-semibold" style={{ color: WARM.ink }}>
                  {t("noPlanTitle")}
                </h2>
                <p className="mt-1 text-[14px] font-semibold leading-relaxed" style={{ color: WARM.secondary }}>
                  {t("noPlanBody")}
                </p>
              </div>
            </div>
          </WarmCard>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-[860px] p-5 sm:p-6">
        <ErrorState title={t("errorTitle")} body={t("errorBody")} onRetry={overviewResult.reload} />
      </div>
    );
  }

  const overview = overviewResult.data;
  if (!overview) return null;

  const phase = derivePhase(overview);
  const versionDate = formatFamilyDate(overview.version?.effectiveStart ?? null, locale);

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-4 p-5 sm:p-6">
      <OfflineBanner />

      <div>
        <h1 className="font-heading text-[26px] font-semibold leading-tight" style={{ color: WARM.ink }}>
          {overview.learnerName ? t("titleNamed", { name: overview.learnerName }) : t("titleNoName")}
        </h1>
        <p className="mt-1 text-[14px] font-semibold" style={{ color: WARM.tertiary }}>
          {t("subtitle")}
        </p>
      </div>

      {overview.version && (
        <div
          role="status"
          className="rounded-[14px] bg-white px-4 py-2.5 text-[13px] font-bold"
          style={{ border: `1px solid ${WARM.cardBorder}`, color: WARM.secondary }}
        >
          {versionDate
            ? t("activeVersionLine", { number: overview.version.versionNumber, date: versionDate })
            : t("activeVersionLineNoDate", { number: overview.version.versionNumber })}
        </div>
      )}

      <JourneyCard phase={phase} />
      <NeedsMeCard learnerId={learnerId} overview={overview} />
      {phase === "active" && <InfoCards learnerId={learnerId} overview={overview} />}
      {phase === "active" && <GoalsList learnerId={learnerId} overview={overview} />}
      <PlanNav learnerId={learnerId} />

      <div className="mt-1 flex flex-wrap items-start gap-3">
        {/* The agent needs an active version to answer from — the entry point
            only renders when that is truthfully available. */}
        {overview.version && <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version.id} />}
        <DownloadRecordsButton learnerId={learnerId} />
      </div>
    </div>
  );
}
