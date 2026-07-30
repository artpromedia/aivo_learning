"use client";

/**
 * TwoSwitchesPanel (design doc 05, boards G-01/G-07) — the two SEPARATE
 * controls that must never merge into one toggle:
 *
 *   • ACCESS — what the member can see/do. Lives on the member and is
 *     managed by the existing grant controls; shown here read-only so the
 *     pairing is visible in one place.
 *   • BASELINE REQUIREMENT — whether AIVO waits for their input. A policy
 *     write (PATCH baseline-contributors/:requirementId) with a LIVE
 *     consequence preview computed from the CURRENT canonical readiness:
 *     "AIVO would wait for N instead of M required inputs."
 *
 * Toggles keep a leading label (RTL-safe); the save is one policy write and
 * only the refreshed canonical readiness updates the row (no optimistic
 * success). Org-sourced rows render the policy note instead of a toggle.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck, Scale } from "lucide-react";
import * as api from "@/lib/api";
import type { BaselineReadiness, BaselineReadinessEntry } from "@/lib/api";
import { consequencePreviewFor, isOrgSource } from "@/lib/readiness/model";
import { orgLabelFor } from "./RequirementChip";
import { cn } from "@/lib/cn";

export function TwoSwitchesPanel({
  learnerId,
  learnerName,
  entry,
  required,
  readiness,
  accessSummary,
  onReadinessChanged,
}: {
  learnerId: string;
  learnerName: string;
  entry: BaselineReadinessEntry;
  required: boolean;
  readiness: BaselineReadiness;
  /** Human description of the member's CURRENT access state (existing grant truth). */
  accessSummary: string;
  onReadinessChanged: () => void | Promise<void>;
}) {
  const t = useTranslations("parent.careTeam.twoSwitches");
  const tr = useTranslations("parent.readiness");
  const [nextRequired, setNextRequired] = React.useState(required);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<{ kind: "ok" | "err"; text: string } | null>(null);

  React.useEffect(() => setNextRequired(required), [required]);

  const requirementId = entry.requirementId;
  const orgManaged = isOrgSource(entry.source);
  const dirty = nextRequired !== required;
  const preview = requirementId ? consequencePreviewFor(readiness, requirementId, nextRequired) : null;

  const save = async () => {
    if (!requirementId || !dirty || saving) return;
    setSaving(true);
    setNotice(null);
    const res = await api.updateBaselineContributorRequirement(learnerId, requirementId, {
      required: nextRequired,
    });
    setSaving(false);
    if (res.status !== "success" || res.data?.partial) {
      setNotice({ kind: "err", text: t("failed") });
      return;
    }
    setNotice({ kind: "ok", text: t("saved") });
    await onReadinessChanged();
  };

  return (
    <div className="rounded-[14px] border border-default bg-surface/60 p-4">
      <div className="text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">{t("title")}</div>

      {/* Switch 1 — access (read-only mirror of the grant truth) */}
      <div className="mt-3 flex flex-wrap items-start gap-2.5">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-extrabold text-ink">{t("accessLabel")}</div>
          <div className="text-[12px] text-muted">{t("accessDesc", { learner: learnerName })}</div>
          <div className="mt-1 text-[12.5px] font-bold text-muted-strong">{accessSummary}</div>
        </div>
      </div>

      {/* Switch 2 — baseline requirement (policy write) */}
      <div className="mt-3.5 flex flex-wrap items-start gap-2.5 border-t border-default pt-3.5">
        <Scale className="mt-0.5 size-4 shrink-0 text-violet-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-extrabold text-ink">{t("requirementLabel")}</div>
          <div className="text-[12px] text-muted">{t("requirementDesc", { learner: learnerName })}</div>

          {orgManaged || !requirementId ? (
            <p className="mt-2 text-[12.5px] font-bold text-rose-700">
              {t("orgManaged", { org: orgLabelFor(tr as unknown as (k: string, v?: Record<string, string | number | Date>) => string, entry.source) })}
            </p>
          ) : (
            <>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-2.5">
                <span className="text-[13px] font-bold text-ink">{t("requirementLabel")}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={nextRequired}
                  disabled={saving}
                  onClick={() => {
                    setNotice(null);
                    setNextRequired((v) => !v);
                  }}
                  className={cn(
                    "relative h-6 w-11 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                    nextRequired ? "bg-primary" : "bg-slate-300",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "absolute top-0.5 size-5 rounded-full bg-white shadow transition-all",
                      nextRequired ? "start-[22px]" : "start-0.5",
                    )}
                  />
                </button>
              </label>

              {/* Live consequence preview from CURRENT canonical readiness */}
              <p aria-live="polite" className={cn("mt-2 text-[12.5px] font-bold", dirty ? "text-amber-800" : "text-muted")}>
                {preview && dirty && !preview.noop
                  ? t("previewChange", { next: preview.nextWaiting, current: preview.currentWaiting })
                  : t("previewNoChange")}
              </p>

              <div className="mt-2.5 flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={!dirty || saving}
                  onClick={() => void save()}
                  className="rounded-[10px] bg-gradient-primary px-3.5 py-2 font-heading text-[12.5px] font-semibold text-white shadow-purple disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  {saving ? t("saving") : t("save")}
                </button>
                {notice && (
                  <span
                    role={notice.kind === "err" ? "alert" : "status"}
                    className={cn("text-[12.5px] font-bold", notice.kind === "err" ? "text-red-700" : "text-emerald-700")}
                  >
                    {notice.text}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
