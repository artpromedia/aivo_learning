"use client";

/**
 * Care-team recommendation list for roles WITHOUT decision power
 * (caregiver, therapist) — the same recommendation-svc store the parent and
 * teacher decision surfaces read, projected read-only.
 *
 * Role binding follows the SERVICE's policy, not a client guess
 * (services/recommendation-svc routes/recommendations.ts):
 *   - DECISION_ROLES is {parent, teacher, caregiver} and the tenant approval
 *     policy further gates teacher/caregiver; a therapist can NEVER decide.
 *   - This surface renders NO accept/decline controls for either audience —
 *     even where district delegation could let a caregiver decide, the
 *     decision affordance lives on the decision surfaces, and the server
 *     re-checks authority on every decide anyway.
 *   - What both audiences CAN do is record non-decision engagement receipts
 *     (POST /:id/engagements): "seen" → the idempotent `acknowledged` kind,
 *     "discussed" → a `comment` receipt. Engagements never change status.
 *
 * Summary copy is the audience projection the server actually sent
 * (caregiverSummary / therapistSummary — nulled for other relationships),
 * falling back to the shared parentSummary. decisionScope==="school_governed"
 * rows render the "decided by your school" state.
 *
 * Quiet-surface contract (same as the parent/teacher cards): loading and a
 * genuinely empty list render nothing; SERVICE_UNCONFIGURED stays silent; an
 * outage (RECOMMENDATIONS_UNAVAILABLE) renders the honest card.
 */
import * as React from "react";
import { DifficultyDecisionForm } from "./DifficultyDecisionForm";
import { useTranslations } from "next-intl";
import { Check, CloudOff, Eye, Landmark, Lightbulb, MessageCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import { useToast } from "@/components/primitives/Toast";
import {
  listPendingProfileRecommendations,
  recordRecommendationEngagement,
  type ProfileRecommendation,
} from "@/lib/api/recommendation-approvals";

export type CareTeamAudience = "caregiver" | "therapist";

/** The audience projection when the server sent one; the shared summary otherwise. */
export function careTeamSummary(
  rec: Pick<ProfileRecommendation, "parentSummary" | "caregiverSummary" | "therapistSummary">,
  audience: CareTeamAudience,
): string {
  const projected =
    audience === "caregiver" ? rec.caregiverSummary?.trim() : rec.therapistSummary?.trim();
  return projected && projected.length > 0 ? projected : rec.parentSummary;
}

/** True when the school, not the family, decides this row. */
export function isSchoolGoverned(
  rec: Pick<ProfileRecommendation, "decisionScope">,
): boolean {
  return rec.decisionScope === "school_governed";
}

type ReceiptState = { seen: boolean; discussed: boolean; busy: "seen" | "discussed" | null };

export function CareTeamRecommendationList({
  learnerId,
  audience,
}: {
  learnerId: string;
  audience: CareTeamAudience;
}) {
  const t = useTranslations("brain.careTeamRecommendations");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const recs = useResult<ProfileRecommendation[]>(
    () => listPendingProfileRecommendations(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );

  const [receipts, setReceipts] = React.useState<Record<string, ReceiptState>>({});
  const receiptFor = (id: string): ReceiptState =>
    receipts[id] ?? { seen: false, discussed: false, busy: null };

  const record = async (rec: ProfileRecommendation, which: "seen" | "discussed") => {
    const current = receiptFor(rec.id);
    if (current.busy || (which === "seen" ? current.seen : current.discussed)) return;
    setReceipts((prev) => ({ ...prev, [rec.id]: { ...current, busy: which } }));
    const r =
      which === "seen"
        ? await recordRecommendationEngagement(rec.id, "acknowledged")
        : await recordRecommendationEngagement(rec.id, "comment", t("discussedReceiptBody"));
    setReceipts((prev) => {
      const cur = prev[rec.id] ?? current;
      if (r.status !== "success") return { ...prev, [rec.id]: { ...cur, busy: null } };
      return {
        ...prev,
        [rec.id]: {
          seen: cur.seen || which === "seen",
          discussed: cur.discussed || which === "discussed",
          busy: null,
        },
      };
    });
    if (r.status !== "success") toast(tc("states.errorToast"), { tone: "error" });
  };

  if (recs.status === "loading") return null;
  if (recs.status === "error") {
    // Unconfigured (PGlite topology) stays quiet; an outage is said out loud.
    if (recs.error?.code !== "RECOMMENDATIONS_UNAVAILABLE") return null;
    return (
      <section className="rounded-lg border border-default bg-card p-5 ">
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

  const items = recs.data ?? [];
  if (items.length === 0) return null;

  return (
    <section className="rounded-lg border border-default bg-card p-5 ">
      <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.11em] text-action">
        <Lightbulb className="h-4 w-4" aria-hidden />
        {t("title")}
      </h2>
      {(!items.some(row => row.difficultyDecision?.canDecide) || audience === "therapist") && <p className="mt-1 text-xs text-muted-faint">
        {audience === "caregiver" ? t("noteCaregiver") : t("noteTherapist")}
      </p>}
      <ul className="mt-3 flex flex-col gap-2.5">
        {items.map((rec) => {
          const receipt = receiptFor(rec.id);
          const schoolGoverned = isSchoolGoverned(rec);
          return (
            <li key={rec.id} className="rounded-lg border border-subtle bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span data-testid="recommendation-title" className="text-sm font-extrabold text-ink">{rec.title}</span>
                {schoolGoverned && (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-slate-100 px-2 py-0.5 text-xs font-extrabold text-slate-600">
                    <Landmark className="size-3" aria-hidden />
                    {t("schoolGovernedChip")}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs font-semibold leading-relaxed text-muted">
                {careTeamSummary(rec, audience)}
              </p>
              {schoolGoverned && (
                <p className="mt-1.5 text-xs font-bold text-slate-600">{t("schoolGovernedBody")}</p>
              )}

              {audience === "caregiver" && rec.difficultyDecision && <DifficultyDecisionForm recommendation={rec} reload={recs.reload} />}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ReceiptButton
                  done={receipt.seen}
                  busy={receipt.busy === "seen"}
                  disabled={receipt.busy !== null}
                  icon={receipt.seen ? Check : Eye}
                  label={receipt.seen ? t("seenDone") : t("markSeen")}
                  onPress={() => void record(rec, "seen")}
                />
                <ReceiptButton
                  done={receipt.discussed}
                  busy={receipt.busy === "discussed"}
                  disabled={receipt.busy !== null}
                  icon={receipt.discussed ? Check : MessageCircle}
                  label={receipt.discussed ? t("discussedDone") : t("markDiscussed")}
                  onPress={() => void record(rec, "discussed")}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs font-bold leading-relaxed text-muted-faint">{t("footer")}</p>
    </section>
  );
}

function ReceiptButton({
  done,
  busy,
  disabled,
  icon: Icon,
  label,
  onPress,
}: {
  done: boolean;
  busy: boolean;
  disabled: boolean;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      onClick={done ? undefined : onPress}
      disabled={disabled || done}
      aria-pressed={done}
      className={cn(
        "inline-flex min-h-[38px] items-center gap-1.5 rounded-sm border px-4 py-2 text-xs font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
        done
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-default bg-card text-muted-strong hover:bg-surface",
        busy && "opacity-60",
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}
