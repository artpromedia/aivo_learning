"use client";

/**
 * Station J — the guardian's view of the canonical learning profile
 * (assessment-svc family-view, WS5; four-area Discovery D01).
 *
 * Everything renders from the server projection; nothing is re-derived:
 *   - the header keeps FOUR distinct facts apart — enrolled grade, curriculum
 *     target and Discovery coverage (a count of areas with usable evidence);
 *     the aggregate "assessment band" fact is retired (the server filled it
 *     with the enrolled band — implementation contract §1–2);
 *   - each of the four areas renders through its own card
 *     (`SubjectPlacementOverview`): a band level is a working range and never an
 *     exact grade, a point renders only under a valid calibration artifact, a
 *     missing ELA subdomain is "not yet measured" (never its sibling), and
 *     Speech/SEL show the typed "not yet" state until a governed producer
 *     exists — never simulated data;
 *   - the three governance concepts stay separate (ApprovalKindsExplainer);
 *   - guardian acknowledge / request-changes pin to THIS revision: a 409
 *     revision_superseded refetches and shows the newer-version banner, a 403
 *     renders guardian-seat-denied copy, and a newer pending revision from the
 *     read renders its own banner.
 */
import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { Check, CloudOff, Loader2, MessageSquareWarning, ScrollText } from "lucide-react";
import type { DiscoveryAreaKey } from "@aivo/aivo-intelligence-contracts";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import {
  acknowledgeFailure,
  acknowledgeProfileRevision,
  getFamilyLearningProfile,
  parseDiscoveryCoverage,
  type AcknowledgeDecision,
  type FamilyLearningProfileView as FamilyView,
} from "@/lib/api/family-learning-profile";
import {
  discoveryAreasFor,
  discoveryCoverageCount,
  guardianStatusKey,
  professionalStatusKey,
  sourceChipFor,
} from "@/lib/family/learning-profile-model";
import { ApprovalKindsExplainer } from "./ApprovalKindsExplainer";
import { ProfileRevisionBanner, type ProfileRevisionBannerProps } from "./ProfileRevisionBanner";
import { SubjectPlacementOverview } from "./SubjectPlacementOverview";
import { DiscoveryBundleProgress } from "./DiscoveryBundleProgress";
import { SubjectEvidenceDrawer } from "./SubjectEvidenceDrawer";
import { BookOpen } from "lucide-react";

type AckPanelState =
  | { kind: "idle" }
  | { kind: "busy"; decision: AcknowledgeDecision }
  | { kind: "done"; status: FamilyView["guardianReviewStatus"]; replayed: boolean }
  | { kind: "superseded" }
  | { kind: "seat_denied" }
  | { kind: "error" };

export function FamilyLearningProfileView({
  learnerId,
  learnerName,
}: {
  learnerId: string;
  learnerName: string;
}) {
  const t = useTranslations("parent.learningProfile");
  const tc = useTranslations("common");
  const format = useFormatter();

  const profile = useResult(
    () =>
      learnerId
        ? getFamilyLearningProfile(learnerId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [learnerId],
  );

  const [ack, setAck] = React.useState<AckPanelState>({ kind: "idle" });
  const [note, setNote] = React.useState("");
  const [drawerArea, setDrawerArea] = React.useState<DiscoveryAreaKey | null>(null);

  const acknowledge = async (view: FamilyView, decision: AcknowledgeDecision) => {
    if (ack.kind === "busy") return;
    setAck({ kind: "busy", decision });
    const r = await acknowledgeProfileRevision(
      learnerId,
      view.revisionId,
      decision,
      decision === "changes_requested" ? note : undefined,
    );
    if (r.status === "success" && r.data) {
      setAck({ kind: "done", status: r.data.guardianReviewStatus, replayed: r.data.replayed });
      setNote("");
      profile.reload();
      return;
    }
    const failure = acknowledgeFailure(r);
    if (failure?.kind === "superseded") {
      setAck({ kind: "superseded" });
      profile.reload();
      return;
    }
    if (failure?.kind === "seat_denied") {
      setAck({ kind: "seat_denied" });
      return;
    }
    setAck({ kind: "error" });
  };

  const onResume = () => {
    try {
      window.location.href = `/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(learnerName)}`;
    } catch {
      /* navigation is best-effort from here */
    }
  };

  if (profile.status === "loading") {
    return (
      <div className="grid place-items-center py-16" role="status" aria-live="polite">
        <Loader2 className="size-7 animate-spin text-action" aria-label={tc("states.loading")} />
      </div>
    );
  }

  if (profile.status === "error") {
    return (
      <section className="rounded-lg border border-default bg-card p-5 ">
        <div className="mb-1 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
          <CloudOff className="size-[17px] text-muted-strong" aria-hidden />
          {t("unavailableTitle")}
        </div>
        <p className="text-sm leading-relaxed text-muted">{t("unavailableBody")}</p>
        {profile.error?.ref && (
          <p className="mt-2 font-mono text-xs text-muted-faint">
            {tc("states.errorRef", { ref: profile.error.ref })}
          </p>
        )}
        <button
          type="button"
          onClick={() => profile.reload()}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-subtle bg-card px-4 py-2 text-sm font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          {t("states.retry")}
        </button>
      </section>
    );
  }

  const view = profile.data;
  if (!view) {
    return (
      <section className="rounded-lg border border-default bg-card p-6 text-center ">
        <ScrollText className="mx-auto mb-2 size-8 text-muted" aria-hidden />
        <h2 className="font-heading text-base font-bold text-ink">{t("emptyTitle")}</h2>
        <p className="mx-auto mt-1 max-w-[46ch] text-sm leading-relaxed text-muted">
          {t("emptyBody", { name: learnerName })}
        </p>
      </section>
    );
  }

  const sourceChip = sourceChipFor(view.sourceMode);
  const guardianKey = guardianStatusKey(view.guardianReviewStatus);
  const professionalKey = professionalStatusKey(view.professionalReviewStatus);
  const showActions =
    guardianKey === "pending" &&
    ack.kind !== "done" &&
    ack.kind !== "seat_denied" &&
    ack.kind !== "superseded";

  const areas = discoveryAreasFor(view);
  const coverageCount = discoveryCoverageCount(areas);
  const discovery = parseDiscoveryCoverage(view.discovery);

  const newerPendingVersion =
    view.newerRevisions?.newestPending?.profileVersion ?? view.newerPendingRevision?.profileVersion ?? null;

  let banner: ProfileRevisionBannerProps | null = null;
  if (ack.kind === "superseded") banner = { kind: "superseded" };
  else if (newerPendingVersion !== null) banner = { kind: "newerPending", version: newerPendingVersion };
  else if (guardianKey === "changesRequested") banner = { kind: "changesRequested" };

  return (
    <div className="flex flex-col gap-4">
      {banner && <ProfileRevisionBanner {...banner} />}

      {/* Header facts — enrolled grade, curriculum target and Discovery
          coverage are three different things and stay labeled. The aggregate
          assessment band is retired. */}
      <section className="rounded-lg border border-default bg-card p-5 ">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold text-ink">
            {t("headerTitle", { name: learnerName })}
          </h2>
          <span className="rounded-pill bg-surface px-2.5 py-1 text-xs font-extrabold text-muted-strong">
            {t("revisionChip", { version: view.profileVersion })}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-muted-faint">
          {t("effectiveAt", {
            time: format.dateTime(new Date(view.effectiveAt), { dateStyle: "medium" }),
          })}
        </p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          <HeaderFact
            label={t("enrolledGrade")}
            value={gradeDisplay(view.exactEnrolledGrade, t)}
            hint={t("fourAreas.enrolledHint", { name: learnerName })}
          />
          <HeaderFact
            label={t("targetCurriculumGrade")}
            value={gradeDisplay(view.targetCurriculumGrade, t)}
            hint={t("fourAreas.targetHint")}
          />
          <HeaderFact
            label={t("fourAreas.coverageFact")}
            value={
              coverageCount === null
                ? t("fourAreas.coverageValueUnknown")
                : t("fourAreas.coverageValue", { count: coverageCount })
            }
            hint={t("fourAreas.coverageHint")}
          />
        </dl>
        {/* Source chip ONLY when the wire carries a sourceMode. */}
        {sourceChip && (
          <div className="mt-3">
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-subtle bg-surface px-2.5 py-1 text-xs font-extrabold text-muted-strong">
              <BookOpen className="size-[13px]" aria-hidden />
              {sourceChip.kind === "reviewed_bank"
                ? t("sourceReviewedBank")
                : sourceChip.kind === "ai_personalized"
                  ? t("sourceAiPersonalized")
                  : t("sourceOther", { mode: sourceChip.label })}
            </span>
          </div>
        )}
      </section>

      {/* The one Discovery bundle, when the 2.0 server serves coverage. */}
      {discovery && <DiscoveryBundleProgress coverage={discovery} areas={areas} onResume={onResume} />}

      {/* The four areas. */}
      <SubjectPlacementOverview view={view} learnerName={learnerName} onOpenEvidence={setDrawerArea} />

      <ApprovalKindsExplainer profileVersion={view.profileVersion} />

      {/* Guardian acknowledgement — pinned to THIS revision. */}
      <section
        aria-label={t("ackTitle")}
        className="rounded-lg border border-default bg-card p-5 "
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold text-ink">{t("ackTitle")}</h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusChip
              tone={guardianKey === "acknowledged" ? "good" : guardianKey === "changesRequested" ? "warn" : "muted"}
              label={t(`guardianStatus.${guardianKey}`)}
            />
            <StatusChip
              tone={
                professionalKey === "approved"
                  ? "good"
                  : professionalKey === "pending" || professionalKey === "rejected"
                    ? "warn"
                    : "muted"
              }
              label={t(`professionalStatus.${professionalKey}`)}
            />
          </div>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {t("ackBody", { version: view.profileVersion })}
        </p>

        {view.guardianAcknowledgement && (
          <p className="mt-2 rounded-md bg-surface px-3 py-2 font-mono text-xs text-muted-faint">
            {t("ackReceipt", {
              decision: view.guardianAcknowledgement.decision,
              time: format.dateTime(new Date(view.guardianAcknowledgement.at), {
                dateStyle: "medium",
                timeStyle: "short",
              }),
            })}
          </p>
        )}

        {ack.kind === "done" && (
          <p role="status" className="mt-3 flex items-center gap-1.5 text-sm font-bold text-emerald-700">
            <Check className="size-4" aria-hidden />
            {ack.status === "changes_requested" ? t("ackDoneChanges") : t("ackDoneApproved")}
          </p>
        )}
        {ack.kind === "superseded" && (
          <p role="status" className="mt-3 text-sm font-bold text-amber-700">
            {t("ackSuperseded")}
          </p>
        )}
        {ack.kind === "seat_denied" && (
          <p role="alert" className="mt-3 text-sm font-bold text-red-700">
            {t("ackSeatDenied")}
          </p>
        )}
        {ack.kind === "error" && (
          <p role="alert" className="mt-3 text-sm font-bold text-red-700">
            {t("ackFailed")}
          </p>
        )}

        {showActions && (
          <div className="mt-4">
            <label htmlFor="ack-note" className="mb-1 block text-xs font-extrabold text-ink-2">
              {t("noteLabel")}
            </label>
            <textarea
              id="ack-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={ack.kind === "busy"}
              placeholder={t("noteHint")}
              className="w-full rounded-md border border-subtle bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            />
            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={ack.kind === "busy"}
                onClick={() => void acknowledge(view, "approved")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-action hover:bg-action-hover px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                {ack.kind === "busy" && ack.decision === "approved" ? (
                  <Loader2 className="size-[15px] animate-spin" aria-hidden />
                ) : (
                  <Check className="size-[15px]" strokeWidth={3} aria-hidden />
                )}
                {t("ackApprove")}
              </button>
              <button
                type="button"
                disabled={ack.kind === "busy" || note.trim().length === 0}
                onClick={() => void acknowledge(view, "changes_requested")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-subtle bg-card px-3.5 py-2.5 text-sm font-extrabold text-ink-2 hover:bg-[color-mix(in_srgb,var(--aivo-primary)_6%,transparent)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              >
                {ack.kind === "busy" && ack.decision === "changes_requested" ? (
                  <Loader2 className="size-[15px] animate-spin" aria-hidden />
                ) : (
                  <MessageSquareWarning className="size-[15px]" aria-hidden />
                )}
                {t("ackRequestChanges")}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-muted-faint">{t("requestChangesNeedsNote")}</p>
          </div>
        )}
      </section>

      <SubjectEvidenceDrawer areaKey={drawerArea} view={view} open={drawerArea !== null} onClose={() => setDrawerArea(null)} />
    </div>
  );
}

/** Bare grade codes ("5", "K") read as "Grade 5" — matching the enrolled grade, which arrives already labelled. */
function gradeDisplay(grade: string | null, t: (key: "notSet" | "gradeValue", values?: { grade: string }) => string): string {
  const value = grade?.trim();
  if (!value) return t("notSet");
  return /^(\d{1,2}|k|pk|tk)$/i.test(value) ? t("gradeValue", { grade: value.toUpperCase() }) : value;
}

function HeaderFact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg bg-surface px-3.5 py-2.5">
      <dt className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{label}</dt>
      <dd className="mt-0.5 text-sm font-extrabold text-ink">{value}</dd>
      {hint && <p className="mt-0.5 text-xs leading-snug text-muted-faint">{hint}</p>}
    </div>
  );
}

function StatusChip({ tone, label }: { tone: "good" | "warn" | "muted"; label: string }) {
  return (
    <span
      className={cn(
        "rounded-pill px-2.5 py-1 text-xs font-extrabold",
        tone === "good" && "bg-emerald-50 text-emerald-700",
        tone === "warn" && "bg-amber-50 text-amber-700",
        tone === "muted" && "bg-surface text-muted-strong",
      )}
    >
      {label}
    </span>
  );
}
