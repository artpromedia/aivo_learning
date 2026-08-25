"use client";

/**
 * Station J — the guardian's view of the canonical learning profile
 * (assessment-svc family-view, WS5).
 *
 * Everything renders from the server projection; nothing is re-derived:
 *   - per-subject placement tiles keep TARGET GRADE and CURRENT INDEPENDENT
 *     LEVEL as distinct concepts, and the level honors calibration — a
 *     band-calibrated subject shows its band label as a range and NEVER an
 *     exact grade (lib/family/learning-profile-model, unit-tested);
 *   - the assessment source chip renders ONLY when the wire carries a
 *     sourceMode (family-view serves none today ⇒ no chip), with
 *     "reviewed_bank" as neutral copy and AI-personalized copy reserved for
 *     an explicit llm_personalized mode;
 *   - the three governance concepts stay separate (ApprovalKindsExplainer);
 *   - guardian acknowledge / request-changes pin to THIS revision: a 409
 *     revision_superseded refetches and shows the newer-version state, a 403
 *     renders guardian-seat-denied copy, and a newerPendingRevision from the
 *     read renders its own banner.
 */
import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CloudOff,
  Loader2,
  MessageSquareWarning,
  ScrollText,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import {
  acknowledgeFailure,
  acknowledgeProfileRevision,
  getFamilyLearningProfile,
  type AcknowledgeDecision,
  type FamilyAcademicPlacement,
  type FamilyLearningProfileView as FamilyView,
} from "@/lib/api/family-learning-profile";
import {
  guardianStatusKey,
  placementLevelDisplay,
  professionalStatusKey,
  sourceChipFor,
  subjectLeaf,
} from "@/lib/family/learning-profile-model";
import { ApprovalKindsExplainer } from "./ApprovalKindsExplainer";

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
      // The revision on screen no longer governs — refetch and say so.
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

  if (profile.status === "loading") {
    return (
      <div className="grid place-items-center py-16" role="status" aria-live="polite">
        <Loader2 className="size-7 animate-spin text-primary" aria-label={tc("states.loading")} />
      </div>
    );
  }

  if (profile.status === "error") {
    return (
      <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-1 flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
          <CloudOff className="size-[17px] text-muted-strong" aria-hidden />
          {t("unavailableTitle")}
        </div>
        <p className="text-[13px] leading-relaxed text-muted">{t("unavailableBody")}</p>
        {profile.error?.ref && (
          <p className="mt-2 font-mono text-[11px] text-muted-faint">
            {tc("states.errorRef", { ref: profile.error.ref })}
          </p>
        )}
      </section>
    );
  }

  const view = profile.data;
  if (!view) {
    return (
      <section className="rounded-[18px] border border-default bg-card p-6 text-center shadow-card">
        <ScrollText className="mx-auto mb-2 size-8 text-primary/50" aria-hidden />
        <h2 className="font-heading text-[16px] font-bold text-ink">{t("emptyTitle")}</h2>
        <p className="mx-auto mt-1 max-w-[46ch] text-[13px] leading-relaxed text-muted">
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

  return (
    <div className="flex flex-col gap-4">
      {/* Newer pending revision: reported beside the governing one, loudly. */}
      {view.newerPendingRevision && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3"
        >
          <AlertTriangle className="mt-0.5 size-[17px] shrink-0 text-amber-600" aria-hidden />
          <p className="text-[13px] leading-relaxed text-amber-900">
            {t("newerPendingBanner", { version: view.newerPendingRevision.profileVersion })}
          </p>
        </div>
      )}

      {/* Header facts — exact enrolled grade, normalized band and target
          curriculum grade are three different things and stay labeled. */}
      <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-[16px] font-bold text-ink">
            {t("headerTitle", { name: learnerName })}
          </h2>
          <span className="rounded-pill bg-surface px-2.5 py-1 text-[11.5px] font-extrabold text-muted-strong">
            {t("revisionChip", { version: view.profileVersion })}
          </span>
        </div>
        <p className="mt-0.5 text-[12px] text-muted-faint">
          {t("effectiveAt", {
            time: format.dateTime(new Date(view.effectiveAt), { dateStyle: "medium" }),
          })}
        </p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          <HeaderFact label={t("enrolledGrade")} value={view.exactEnrolledGrade ?? t("notSet")} />
          <HeaderFact
            label={t("assessmentBand")}
            value={view.normalizedAssessmentBand ?? t("notSet")}
          />
          <HeaderFact
            label={t("targetCurriculumGrade")}
            value={view.targetCurriculumGrade ?? t("notSet")}
          />
        </dl>
        {/* Source chip ONLY when the wire carries a sourceMode. */}
        {sourceChip && (
          <div className="mt-3">
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-subtle bg-surface px-2.5 py-1 text-[11.5px] font-extrabold text-muted-strong">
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

      {/* Per-subject placement tiles. */}
      <section aria-label={t("placementsTitle")}>
        <h2 className="mb-2 font-heading text-[15px] font-bold text-ink">{t("placementsTitle")}</h2>
        {view.academicPlacements.length === 0 ? (
          <p className="rounded-[14px] border border-default bg-card px-4 py-3 text-[13px] text-muted">
            {t("noPlacements")}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {view.academicPlacements.map((p) => (
              <PlacementTile key={p.subjectKey} placement={p} />
            ))}
          </div>
        )}
      </section>

      <ApprovalKindsExplainer profileVersion={view.profileVersion} />

      {/* Guardian acknowledgement — pinned to THIS revision. */}
      <section
        aria-label={t("ackTitle")}
        className="rounded-[18px] border border-default bg-card p-5 shadow-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-[15px] font-bold text-ink">{t("ackTitle")}</h2>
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
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
          {t("ackBody", { version: view.profileVersion })}
        </p>

        {view.guardianAcknowledgement && (
          <p className="mt-2 rounded-[10px] bg-surface px-3 py-2 font-mono text-[11px] text-muted-faint">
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
          <p role="status" className="mt-3 flex items-center gap-1.5 text-[13px] font-bold text-emerald-700">
            <Check className="size-4" aria-hidden />
            {ack.status === "changes_requested" ? t("ackDoneChanges") : t("ackDoneApproved")}
          </p>
        )}
        {ack.kind === "superseded" && (
          <p role="status" className="mt-3 text-[13px] font-bold text-amber-700">
            {t("ackSuperseded")}
          </p>
        )}
        {ack.kind === "seat_denied" && (
          <p role="alert" className="mt-3 text-[13px] font-bold text-red-700">
            {t("ackSeatDenied")}
          </p>
        )}
        {ack.kind === "error" && (
          <p role="alert" className="mt-3 text-[13px] font-bold text-red-700">
            {t("ackFailed")}
          </p>
        )}

        {showActions && (
          <div className="mt-4">
            <label htmlFor="ack-note" className="mb-1 block text-[12.5px] font-extrabold text-ink-2">
              {t("noteLabel")}
            </label>
            <textarea
              id="ack-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={ack.kind === "busy"}
              placeholder={t("noteHint")}
              className="w-full rounded-[11px] border border-subtle bg-card px-3.5 py-2.5 text-[13.5px] text-ink placeholder:text-muted-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={ack.kind === "busy"}
                onClick={() => void acknowledge(view, "approved")}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-[11px] bg-gradient-primary px-5 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
                className="inline-flex min-h-11 items-center gap-1.5 rounded-[11px] border border-subtle bg-card px-3.5 py-2.5 text-[13px] font-extrabold text-ink-2 hover:bg-primary/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {ack.kind === "busy" && ack.decision === "changes_requested" ? (
                  <Loader2 className="size-[15px] animate-spin" aria-hidden />
                ) : (
                  <MessageSquareWarning className="size-[15px]" aria-hidden />
                )}
                {t("ackRequestChanges")}
              </button>
            </div>
            <p className="mt-1.5 text-[11.5px] text-muted-faint">{t("requestChangesNeedsNote")}</p>
          </div>
        )}
      </section>
    </div>
  );
}

function HeaderFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[12px] bg-surface px-3.5 py-2.5">
      <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{label}</dt>
      <dd className="mt-0.5 text-[14.5px] font-extrabold text-ink">{value}</dd>
    </div>
  );
}

function StatusChip({ tone, label }: { tone: "good" | "warn" | "muted"; label: string }) {
  return (
    <span
      className={cn(
        "rounded-pill px-2.5 py-1 text-[11px] font-extrabold",
        tone === "good" && "bg-emerald-50 text-emerald-700",
        tone === "warn" && "bg-amber-50 text-amber-700",
        tone === "muted" && "bg-slate-100 text-slate-600",
      )}
    >
      {label}
    </span>
  );
}

/**
 * One subject tile. Target grade and current independent level render as two
 * DISTINCT labeled facts; the level display is calibration-honest (band label
 * marked as a working range, exact grade only for point calibration).
 */
function PlacementTile({ placement }: { placement: FamilyAcademicPlacement }) {
  const t = useTranslations("parent.learningProfile");
  const level = placementLevelDisplay(placement);
  const leaf = subjectLeaf(placement.subjectKey);
  const subject = leaf ? t(`subjects.${leaf}`) : placement.subjectKey.replaceAll("_", " ");
  return (
    <div className="rounded-[16px] border border-default bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[14px] font-extrabold capitalize text-ink">{subject}</div>
        {level.kind === "band" && (
          <span className="rounded-pill bg-primary/10 px-2 py-0.5 text-[10.5px] font-extrabold text-primary-dark">
            {t("bandChip")}
          </span>
        )}
      </div>
      <dl className="mt-2.5 flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[12px] font-bold text-muted">{t("targetGrade")}</dt>
          <dd className="text-[13.5px] font-extrabold text-ink">
            {placement.targetGrade ?? t("notSet")}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[12px] font-bold text-muted">{t("currentIndependentLevel")}</dt>
          <dd className="text-[13.5px] font-extrabold text-ink">
            {level.kind === "band" && t("bandLevel", { band: level.label })}
            {level.kind === "point" && level.label}
            {level.kind === "unknown" && t("levelUnknown")}
          </dd>
        </div>
      </dl>
      {level.kind === "band" && (
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted-faint">{t("bandExplainer")}</p>
      )}
    </div>
  );
}
