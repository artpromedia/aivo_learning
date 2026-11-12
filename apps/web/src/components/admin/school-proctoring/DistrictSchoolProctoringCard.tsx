"use client";

/**
 * District control & campus read-only posture card for Discovery school
 * proctoring (BD-2 §1.1):
 *
 *   • GET / PUT /api/assessments/baseline/:learnerId/requirements
 *
 * Covers all 6 District Control states:
 *   1. off (default)
 *   2. on (permitted)
 *   3. saving (in-flight PUT preserving existing `source === "district"` rows)
 *   4. save failed (truthful rollback to server-confirmed state + Retry)
 *   5. read-only for a school admin / SPED lead without edit rights
 *   6. refused when the learner is not enrolled at a campus in this district
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AlertCircle, Check, Loader2, Lock, RotateCw } from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import { cn } from "@/lib/cn";
import {
  getBaselineRequirements,
  updateDistrictSchoolProctoring,
  type BaselineRequirementsResponse,
  type SchoolProctoringValue,
} from "@/lib/api/school-proctoring";

const FOCUS_OUTLINE =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

export interface DistrictSchoolProctoringCardProps {
  learnerId: string;
  learnerName: string;
  /** `"editable"` on `/admin/district/learners/[id]`; `"readonly"` on `/admin/school/learners/[learnerId]`. */
  mode?: "editable" | "readonly";
  className?: string;
}

type LoadState =
  | { kind: "loading" }
  | { kind: "refused" }
  | { kind: "unavailable"; reference?: string }
  | { kind: "ready"; data: BaselineRequirementsResponse };

type MutationState =
  | { kind: "idle" }
  | { kind: "saving"; target: SchoolProctoringValue }
  | { kind: "saved" }
  | { kind: "failed"; target: SchoolProctoringValue };

export function DistrictSchoolProctoringCard({
  learnerId,
  learnerName,
  mode = "editable",
  className,
}: DistrictSchoolProctoringCardProps) {
  const t = useTranslations("admin.district.schoolProctoring");
  const tEditor = useTranslations("admin.baselinePolicies.editor");
  const tPanels = useTranslations("admin.statePanels");
  const tc = useTranslations("common");

  const headingId = React.useId();
  const disclosureId = React.useId();
  const switchLabelId = React.useId();

  const [loadState, setLoadState] = React.useState<LoadState>({ kind: "loading" });
  const [mutState, setMutState] = React.useState<MutationState>({ kind: "idle" });

  const load = React.useCallback(async () => {
    if (!learnerId) return;
    setLoadState({ kind: "loading" });
    setMutState({ kind: "idle" });
    const res = await getBaselineRequirements(learnerId);
    if (res.status === "success" && res.data) {
      setLoadState({ kind: "ready", data: res.data });
      return;
    }
    const code = res.error?.code;
    if (code === "SVC_403" || code === "SVC_404") {
      setLoadState({ kind: "refused" });
      return;
    }
    setLoadState({ kind: "unavailable", reference: res.error?.ref });
  }, [learnerId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (targetOverride?: SchoolProctoringValue) => {
    if (mode !== "editable" || loadState.kind !== "ready" || mutState.kind === "saving") return;
    const current = loadState.data.requirementSet.schoolProctoring;
    const nextValue: SchoolProctoringValue =
      targetOverride ?? (current === "permitted" ? "not_permitted" : "permitted");
    setMutState({ kind: "saving", target: nextValue });

    const res = await updateDistrictSchoolProctoring(
      learnerId,
      loadState.data.requirements,
      nextValue,
    );
    if (res.status === "success" && res.data) {
      setLoadState({ kind: "ready", data: res.data });
      setMutState({ kind: "saved" });
      return;
    }
    if (res.error?.code === "SVC_403" || res.error?.code === "SVC_404") {
      setLoadState({ kind: "refused" });
      setMutState({ kind: "idle" });
      return;
    }
    // Truthful rollback: keep `loadState.data` at the server-confirmed value.
    setMutState({ kind: "failed", target: nextValue });
  };

  if (loadState.kind === "loading") {
    return (
      <section
        aria-labelledby={headingId}
        aria-busy="true"
        data-proctoring-state="loading"
        className={cn("rounded-lg border border-default bg-card p-5", className)}
      >
        <h2 id={headingId} className="font-heading text-base font-bold text-ink">
          {t("title")}
        </h2>
        <p className="mt-2 text-sm text-muted" role="status">
          {tc("states.loading")}
        </p>
      </section>
    );
  }

  if (loadState.kind === "unavailable") {
    return (
      <section
        aria-labelledby={headingId}
        data-state-id={"data.unavailable" satisfies AdminStateId}
        data-proctoring-state="unavailable"
        className={cn("rounded-lg border border-default bg-card p-5", className)}
      >
        <h2 id={headingId} className="font-heading text-base font-bold text-ink">
          {t("title")}
        </h2>
        <p className="mt-1.5 text-sm text-ink-2">{tPanels("unavailableBody")}</p>
        {loadState.reference ? (
          <p className="mt-1 font-mono text-xs text-muted">
            {tPanels("reference", { reference: loadState.reference })}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => void load()}
          className={cn(
            "mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-default bg-card px-3.5 text-sm font-bold text-ink hover:bg-surface-hover",
            FOCUS_OUTLINE,
          )}
        >
          <RotateCw className="size-4" aria-hidden />
          {tPanels("retry")}
        </button>
      </section>
    );
  }

  if (loadState.kind === "refused") {
    return (
      <section
        aria-labelledby={headingId}
        data-state-id={"perm.narrowed" satisfies AdminStateId}
        data-proctoring-state="refused"
        className={cn("rounded-lg border border-default bg-card p-5", className)}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={headingId} className="font-heading text-base font-bold text-ink">
            {t("title")}
          </h2>
          <span className="inline-flex min-h-[26px] items-center gap-1.5 rounded-sm border border-default bg-surface px-2.5 text-xs font-extrabold text-ink-2">
            <Lock className="size-3.5" aria-hidden />
            {t("refusedBadge")}
          </span>
        </div>
        <div className="mt-3 rounded-md border border-subtle bg-surface p-4">
          <p className="text-sm font-bold text-ink">{t("refusedTitle")}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">{t("refusedBody")}</p>
        </div>
      </section>
    );
  }

  const { requirementSet, requirements } = loadState.data;
  const isPermitted = requirementSet.schoolProctoring === "permitted";
  const isDefaultOff = !isPermitted && requirementSet.version <= 1;
  const districtRowCount = requirements.filter((r) => r.source === "district").length;
  const isSaving = mutState.kind === "saving";

  if (mode === "readonly") {
    return (
      <section
        aria-labelledby={headingId}
        data-proctoring-state="readonly"
        className={cn("rounded-lg border border-default bg-card p-5", className)}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className="font-heading text-base font-bold text-ink">
              {t("title")}
            </h2>
            {isPermitted ? (
              <span className="inline-flex min-h-[26px] items-center gap-1 rounded-sm border border-emerald-200 bg-[#ECFDF5] px-2.5 text-xs font-extrabold text-[#047857]">
                <Check className="size-3.5" aria-hidden />
                {t("statusPermitted")}
              </span>
            ) : (
              <span className="inline-flex min-h-[26px] items-center rounded-sm border border-default bg-surface px-2.5 text-xs font-extrabold text-ink-2">
                {t("statusNotPermitted")}
              </span>
            )}
          </div>
          <span className="inline-flex min-h-[26px] items-center gap-1.5 rounded-sm border border-amber-200 bg-[#FEF7E6] px-2.5 text-xs font-extrabold text-[#92400E]">
            <Lock className="size-3.5" aria-hidden />
            {t("readOnlyBadge")}
          </span>
        </div>

        <p id={disclosureId} className="mt-3 text-sm leading-relaxed text-ink-2">
          {t("disclosure")}
        </p>

        <p className="mt-3 border-t border-subtle pt-3 text-xs font-semibold text-muted">
          {t("readOnlyNote")}
        </p>
      </section>
    );
  }

  const stateMarker =
    mutState.kind === "saving"
      ? "saving"
      : mutState.kind === "failed"
        ? "failed"
        : isPermitted
          ? "on"
          : "off";

  return (
    <section
      aria-labelledby={headingId}
      data-proctoring-state={stateMarker}
      className={cn("rounded-lg border border-default bg-card p-5", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={headingId} className="font-heading text-base font-bold text-ink">
            {t("title")}
          </h2>
          {isPermitted ? (
            <span className="inline-flex min-h-[26px] items-center gap-1 rounded-sm border border-emerald-200 bg-[#ECFDF5] px-2.5 text-xs font-extrabold text-[#047857]">
              <Check className="size-3.5" aria-hidden />
              {t("statusPermitted")}
            </span>
          ) : (
            <>
              <span className="inline-flex min-h-[26px] items-center rounded-sm border border-default bg-surface px-2.5 text-xs font-extrabold text-ink-2">
                {t("statusNotPermitted")}
              </span>
              {isDefaultOff ? (
                <span className="inline-flex min-h-[26px] items-center rounded-sm border border-subtle bg-surface px-2 text-xs font-bold text-muted">
                  {t("defaultBadge")}
                </span>
              ) : null}
            </>
          )}
        </div>

        {isSaving ? (
          <span
            role="status"
            className="inline-flex min-h-[26px] items-center gap-1.5 rounded-sm border border-amber-200 bg-[#FEF7E6] px-2.5 text-xs font-extrabold text-[#92400E]"
          >
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            {tEditor("saving")}
          </span>
        ) : null}
      </div>

      {/* Mandatory 3-sentence pre-permission disclosure (Decision 2) — always visible */}
      <p id={disclosureId} className="mt-3 text-sm leading-relaxed text-ink-2">
        {t("disclosure")}
      </p>

      {/* Switch row — stacks cleanly on 834px tablet so expanded strings never clip */}
      <div className="mt-4 flex flex-col gap-3 rounded-md border border-subtle bg-surface p-3.5 min-[960px]:flex-row min-[960px]:items-center min-[960px]:justify-between">
        <div className="min-w-0">
          <div id={switchLabelId} className="text-sm font-bold text-ink">
            {t("switchLabel", { name: learnerName })}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {t("setSummary", { version: requirementSet.version, count: districtRowCount })}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={isPermitted}
            aria-busy={isSaving || undefined}
            aria-labelledby={switchLabelId}
            aria-describedby={disclosureId}
            disabled={isSaving}
            onClick={() => void toggle()}
            className={cn(
              "inline-flex min-h-[44px] min-w-[88px] items-center justify-between gap-2 rounded-full border px-2.5 text-xs font-extrabold transition-colors disabled:cursor-not-allowed disabled:opacity-65",
              FOCUS_OUTLINE,
              isPermitted
                ? "border-action bg-action text-action-fg"
                : "border-default bg-card text-ink-2 hover:bg-surface-hover",
            )}
          >
            {isPermitted ? (
              <>
                <span className="ps-1">{t("switchOn")}</span>
                <span
                  aria-hidden
                  className="size-5 shrink-0 rounded-full bg-white"
                />
              </>
            ) : (
              <>
                <span
                  aria-hidden
                  className="size-5 shrink-0 rounded-full border border-default bg-surface"
                />
                <span className="pe-1">{t("switchOff")}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {mutState.kind === "saved" ? (
        <p role="status" className="mt-3 text-xs font-bold text-[#047857]">
          {t("savedStatus")}
        </p>
      ) : null}

      {mutState.kind === "failed" ? (
        <div
          role="alert"
          className="mt-3 flex flex-col gap-3 rounded-md border border-red-200 bg-[#FEF2F2] p-3.5 text-[#B91C1C] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-bold">{t("saveFailedTitle")}</p>
              <p className="mt-0.5 text-xs font-semibold">
                {isPermitted ? t("saveFailedBodyPermitted") : t("saveFailedBodyNotPermitted")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void toggle(mutState.target)}
            className={cn(
              "inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-sm border border-red-300 bg-card px-3.5 text-sm font-bold text-ink hover:bg-surface-hover",
              FOCUS_OUTLINE,
            )}
          >
            <RotateCw className="size-4" aria-hidden />
            {tPanels("retry")}
          </button>
        </div>
      ) : null}
    </section>
  );
}
