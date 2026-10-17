"use client";

/**
 * D08 — bridge-work naming, in the right words for the audience looking at
 * it. The variant comes from the SERVER's `lessonGoal.bridgeKind`
 * (warmup | foundation | modified_curriculum), never inferred client-side;
 * the objective role stays `bridge` and wording never changes scoring. When
 * the server sends no bridgeKind there is no bridge copy — the honest state
 * is the plain lesson goal.
 */
import { useTranslations } from "next-intl";

export type BridgeKind = "warmup" | "foundation" | "modified_curriculum";
export type BridgeAudience = "learner" | "parent" | "staff";

export function BridgeCopy({
  kind,
  audience,
  plannedSessions = null,
  target = null,
  authorisedBy = null,
  date = null,
  reviewAt = null,
}: {
  kind: BridgeKind | null | undefined;
  audience: BridgeAudience;
  plannedSessions?: { low: number; high: number } | null;
  target?: string | null;
  authorisedBy?: string | null;
  date?: string | null;
  reviewAt?: string | null;
}) {
  const t = useTranslations("bridge");
  if (!kind) return null;

  if (audience === "learner") {
    const tone = "rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-900";
    if (kind === "foundation") {
      return (
        <div className={tone} data-testid="bridge-copy-learner-foundation">
          <p>{t("learner.foundation.title")}</p>
          <p className="mt-0.5 font-normal text-amber-800">
            {plannedSessions ? t("learner.foundation.body", { low: plannedSessions.low, high: plannedSessions.high }) : t("learner.foundationNoCount")}
          </p>
        </div>
      );
    }
    if (kind === "warmup") {
      return (
        <div className={tone} data-testid="bridge-copy-learner-warmup">
          <p>{t("learner.warmup.title")}</p>
          <p className="mt-0.5 font-normal text-amber-800">{t("learner.warmup.body")}</p>
        </div>
      );
    }
    return null; // modified_curriculum has no learner-facing frame
  }

  if (audience === "parent") {
    if (kind === "modified_curriculum") {
      if (!authorisedBy) return null; // never claim an authorization we don't hold
      return (
        <div className="rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-[13px] text-violet-900" data-testid="bridge-copy-parent-modified">
          {t("curriculum.modified.parent.body", { authorisedBy, date: date ?? "—", reviewAt: reviewAt ?? "—" })}
        </div>
      );
    }
    if (kind === "foundation") {
      return (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900" data-testid="bridge-copy-parent-foundation">
          {plannedSessions ? t("parent.foundation.body", { low: plannedSessions.low, high: plannedSessions.high, target: target ?? "" }) : t("parent.foundation.bodyNoCount")}
        </div>
      );
    }
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900" data-testid="bridge-copy-parent-warmup">
        {t("parent.warmup.body")}
      </div>
    );
  }

  // staff: prerequisite label, never more
  if (kind === "modified_curriculum" && !authorisedBy) return null;
  return (
    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800" data-testid="bridge-copy-staff-label">
      {t("staff.label")}
      {kind === "foundation" && plannedSessions ? ` · ${plannedSessions.low}–${plannedSessions.high}` : ""}
    </span>
  );
}
