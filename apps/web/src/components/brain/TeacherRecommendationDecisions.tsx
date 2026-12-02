"use client";

/**
 * Teacher lens "Recommendations · you decide" (Adult & Admin Console).
 *
 * The SAME recommendation-svc store the parent approval card writes to
 * (lib/api/recommendation-approvals) — recommendation-svc already accepts a
 * teacher as a deciding role when the teacher actually holds the roster
 * relationship, so this surface adds a teacher-facing decision UI, not a
 * second store.
 *
 * Copy contract (design):
 *   Accept   → "queued for the next lesson plan."
 *   Not now  → "AIVO will not re-suggest for 2 weeks."
 *
 * Two honesty adjustments to the prototype copy, both deliberate:
 *   - The prototype's "You can undo in Curriculum" is not offered: no undo /
 *     revert path exists for an applied recommendation in this codebase, so
 *     the confirmation links to the curriculum workspace to REVIEW the plan
 *     instead of promising a control that isn't there.
 *   - The two-week line renders only when the decided row comes back with a
 *     live suppression window; otherwise the confirmation says exactly what
 *     is true — the decision is recorded and the suggestion is closed.
 *
 * Quiet surface, refined: with recommendation-svc UNCONFIGURED (the PGlite
 * topology) the BFF answers 503 SERVICE_UNCONFIGURED and this renders
 * NOTHING — the surface doesn't exist. An OUTAGE of a configured service
 * (RECOMMENDATIONS_UNAVAILABLE from the API layer) renders an honest
 * "can't be reached" card with the reference code instead — never silence
 * that reads as "no suggestions". Loading and a genuinely empty list stay
 * null (the teacher surface is embedded).
 */
import * as React from "react";
import { DifficultyDecisionForm } from "./DifficultyDecisionForm";
import { ParentPlacementConsent } from "./ParentPlacementConsent";
import { useTranslations } from "next-intl";
import { Check, CloudOff, Lightbulb, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import { useToast } from "@/components/primitives/Toast";
import { ConfidencePhrase } from "@/components/brain/state-kit";
import {
  decideProfileRecommendation,
  decisionConflict,
  dismissProfileRecommendationForNow,
  listPendingProfileRecommendations,
  requiresPlacementConsent,
  suppressionActive,
  type DecisionConflict,
  type ProfileRecommendation,
} from "@/lib/api/recommendation-approvals";

type Outcome =
  | { kind: "accepted" }
  | { kind: "dismissed"; suppressed: boolean }
  | { kind: "conflict"; conflict: DecisionConflict };

/** Teacher projection when the server sent one; the shared summary otherwise. */
export function decisionSummary(rec: ProfileRecommendation): string {
  const teacher = rec.teacherSummary?.trim();
  return teacher && teacher.length > 0 ? teacher : rec.parentSummary;
}

export function TeacherRecommendationDecisions({
  learnerId,
  curriculumHref = "/teacher/syllabus",
  canInvitePlacementParent = false,
}: {
  learnerId: string;
  curriculumHref?: string;
  canInvitePlacementParent?: boolean;
}) {
  const t = useTranslations("brain.teacher.recommendations");
  const td = useTranslations("difficultyReview");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const recs = useResult<ProfileRecommendation[]>(
    () => listPendingProfileRecommendations(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );

  const [decided, setDecided] = React.useState<Record<string, Outcome>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);

  /** Typed 409s become an inline state; anything else keeps the toast. */
  const settleFailure = (rec: ProfileRecommendation, r: Parameters<typeof decisionConflict>[0]) => {
    const conflict = decisionConflict(r);
    if (conflict) {
      setDecided((prev) => ({ ...prev, [rec.id]: { kind: "conflict", conflict } }));
      return;
    }
    toast(tc("states.errorToast"), { tone: "error" });
  };

  const accept = async (rec: ProfileRecommendation) => {
    setBusyId(rec.id);
    const r = await decideProfileRecommendation(rec.id, "accept");
    setBusyId(null);
    if (r.status !== "success") {
      settleFailure(rec, r);
      return;
    }
    setDecided((prev) => ({ ...prev, [rec.id]: { kind: "accepted" } }));
  };

  const dismiss = async (rec: ProfileRecommendation) => {
    setBusyId(rec.id);
    const r = await dismissProfileRecommendationForNow(rec.id);
    setBusyId(null);
    if (r.status !== "success") {
      settleFailure(rec, r);
      return;
    }
    // The two-week promise is only made when the server's own row carries the
    // window — a client-side timer is not a suppression.
    setDecided((prev) => ({
      ...prev,
      [rec.id]: { kind: "dismissed", suppressed: suppressionActive(r.data) },
    }));
  };

  if (recs.status === "loading") return null;
  if (recs.status === "error") {
    // Unconfigured (PGlite topology) stays quiet; an outage is said out loud.
    if (recs.error?.code !== "RECOMMENDATIONS_UNAVAILABLE") return null;
    return (
      <section className="rounded-lg border border-default bg-card p-5 shadow-card">
        <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.11em] text-muted-strong">
          <CloudOff className="h-4 w-4" aria-hidden />
          {t("unavailableTitle")}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">{t("unavailableBody")}</p>
        {recs.error?.ref && (
          <p className="mt-2 font-mono text-xs text-muted-faint">
            {tc("states.errorRef", { ref: recs.error.ref })}
          </p>
        )}
      </section>
    );
  }
  const items = (recs.data ?? []).filter((rec) => rec.learnerId === learnerId);
  if (items.length === 0) return null;
  const canRespond = items.some((rec) => !requiresPlacementConsent(rec));

  return (
    <section className="rounded-lg border border-default bg-card p-5 shadow-card">
      <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.11em] text-primary">
        <Lightbulb className="h-4 w-4" aria-hidden />
        {canRespond ? t("title") : td("placementTitle")}
      </h2>
      {canRespond ? <p className="mt-1 text-xs text-muted-faint">{t("note")}</p> : null}
      <ul className="mt-3 flex flex-col gap-2.5">
        {items.map((rec) => {
          const outcome = decided[rec.id];
          const busy = busyId === rec.id;
          const placementConsent = requiresPlacementConsent(rec);
          return (
            <li key={rec.id} className="rounded-lg border border-subtle bg-surface p-4">
              <div data-testid="recommendation-title" className="text-sm font-extrabold text-ink">{rec.title}</div>
              <p className="mt-0.5 text-xs font-semibold leading-relaxed text-muted">
                {decisionSummary(rec)}
              </p>
              <div className="mt-1">
                <ConfidencePhrase confidence={rec.confidence} />
              </div>

              {placementConsent ? <ParentPlacementConsent learnerId={learnerId} canInvite={canInvitePlacementParent} /> : null}
              {!placementConsent && rec.difficultyDecision && <DifficultyDecisionForm recommendation={rec} reload={recs.reload} />}
              {!placementConsent && !rec.difficultyDecision && !outcome && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void accept(rec)}
                    disabled={busy}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-pill bg-primary px-4 py-2 text-xs font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                    {t("accept")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void dismiss(rec)}
                    disabled={busy}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-pill border border-default bg-card px-4 py-2 text-xs font-extrabold text-muted-strong disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <X className="h-4 w-4" aria-hidden />
                    {t("notNow")}
                  </button>
                </div>
              )}

              {outcome && (
                <p
                  className={cn(
                    "mt-3 text-xs font-extrabold",
                    outcome.kind === "accepted" ? "text-emerald-700" : "text-muted-strong",
                  )}
                >
                  {outcome.kind === "accepted" ? (
                    <>
                      {t("acceptedConfirmation")}{" "}
                      <a
                        href={curriculumHref}
                        className="underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {t("reviewInCurriculum")}
                      </a>
                    </>
                  ) : outcome.kind === "conflict" ? (
                    outcome.conflict === "already_decided" ? (
                      t("conflictAlreadyDecided")
                    ) : (
                      t("conflictStale")
                    )
                  ) : outcome.suppressed ? (
                    t("dismissedSuppressed")
                  ) : (
                    t("dismissedRecorded")
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {canRespond ? <p className="mt-3 text-xs font-bold leading-relaxed text-muted-faint">{t("footer")}</p> : null}
    </section>
  );
}
