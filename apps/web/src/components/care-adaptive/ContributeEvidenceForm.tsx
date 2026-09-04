"use client";

/**
 * CARE-EVIDENCE-02 — structured care contribution form
 * (CareTeamEvidenceCard spec, doc 16: setting / observation / support /
 * outcome / confidence, with attribution; informs supports and access
 * context, NEVER academic mastery).
 *
 * Honesty contract (doc 03 workflow rules): no optimistic success. The
 * mutation is typed; until a durable care-evidence store exists the server
 * answers a typed unavailable and this form renders the DESIGNED state —
 * "recording care observations isn't available yet" — keeping the entered
 * text on screen so nothing the adult wrote is lost. A real receipt renders
 * only when the server mints one.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { NotebookPen } from "lucide-react";
import type { MutationResult } from "@aivo/adaptive-states";
import { submitCareEvidence } from "./api";
import {
  CARE_EVIDENCE_CONFIDENCE,
  CARE_EVIDENCE_OUTCOMES,
  CARE_EVIDENCE_SETTINGS,
  type CareEvidenceConfidence,
  type CareEvidenceOutcome,
  type CareEvidenceSetting,
} from "./contract";

const FIELD_CLS =
  "w-full rounded-xl border border-default bg-card px-3 py-2 text-[13.5px] text-ink focus:outline-none focus:ring-2 focus:ring-violet-300";
const LABEL_CLS = "mb-1 block text-[12.5px] font-bold text-ink";

type SubmitState = { kind: "idle" } | { kind: "submitting" } | { kind: "result"; result: MutationResult };

export function ContributeEvidenceForm({ learnerId }: { learnerId: string | null }) {
  const t = useTranslations("careAdaptive.evidence");
  const [setting, setSetting] = React.useState<CareEvidenceSetting>("home");
  const [observed, setObserved] = React.useState("");
  const [supportUsed, setSupportUsed] = React.useState("");
  const [outcome, setOutcome] = React.useState<CareEvidenceOutcome>("not-sure");
  const [confidence, setConfidence] = React.useState<CareEvidenceConfidence>("medium");
  const [submit, setSubmit] = React.useState<SubmitState>({ kind: "idle" });

  if (!learnerId) return null;
  const canSubmit = observed.trim().length > 0 && submit.kind !== "submitting";

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmit({ kind: "submitting" });
    try {
      const result = await submitCareEvidence(learnerId, {
        setting,
        observed: observed.trim(),
        supportUsed: supportUsed.trim(),
        outcome,
        confidence,
      });
      setSubmit({ kind: "result", result });
    } catch {
      // submitCareEvidence resolves typed results for every wire failure it
      // anticipates; anything that still throws must land in the visible
      // error state — never a form stuck on "submitting" with input lost.
      setSubmit({ kind: "result", result: { ok: false, state: "degraded", reason: "unexpected-error" } });
    }
  };

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-[18px] border border-default bg-card p-5 shadow-card"
      aria-label={t("title")}
    >
      <div className="mb-1 flex items-center gap-2 font-heading text-[15px] font-bold text-ink">
        <NotebookPen className="size-[16px] text-teal-600" aria-hidden />
        {t("title")}
      </div>
      {/* The standing guarantee — adult evidence informs supports and access
          context; it never writes academic mastery (data contract, care team). */}
      <p className="mb-4 text-[12.5px] text-muted">{t("masteryGuarantee")}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={LABEL_CLS} htmlFor="care-ev-setting">
            {t("settingLabel")}
          </label>
          <select
            id="care-ev-setting"
            className={FIELD_CLS}
            value={setting}
            onChange={(e) => setSetting(e.target.value as CareEvidenceSetting)}
          >
            {CARE_EVIDENCE_SETTINGS.map((s) => (
              <option key={s} value={s}>
                {t(`setting.${s}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLS} htmlFor="care-ev-outcome">
            {t("outcomeLabel")}
          </label>
          <select
            id="care-ev-outcome"
            className={FIELD_CLS}
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as CareEvidenceOutcome)}
          >
            {CARE_EVIDENCE_OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {t(`outcome.${o}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL_CLS} htmlFor="care-ev-observed">
            {t("observedLabel")}
          </label>
          <textarea
            id="care-ev-observed"
            className={FIELD_CLS}
            rows={3}
            value={observed}
            onChange={(e) => setObserved(e.target.value)}
            placeholder={t("observedPlaceholder")}
          />
        </div>
        <div>
          <label className={LABEL_CLS} htmlFor="care-ev-support">
            {t("supportLabel")}
          </label>
          <input
            id="care-ev-support"
            className={FIELD_CLS}
            value={supportUsed}
            onChange={(e) => setSupportUsed(e.target.value)}
            placeholder={t("supportPlaceholder")}
          />
        </div>
        <div>
          <label className={LABEL_CLS} htmlFor="care-ev-confidence">
            {t("confidenceLabel")}
          </label>
          <select
            id="care-ev-confidence"
            className={FIELD_CLS}
            value={confidence}
            onChange={(e) => setConfidence(e.target.value as CareEvidenceConfidence)}
          >
            {CARE_EVIDENCE_CONFIDENCE.map((c) => (
              <option key={c} value={c}>
                {t(`confidence.${c}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded-xl bg-violet-600 px-4 py-2 text-[13.5px] font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submit.kind === "submitting" ? t("submitting") : t("submit")}
        </button>
        <span className="text-[12px] text-muted">{t("attributionNote")}</span>
      </div>

      {submit.kind === "result" && !submit.result.ok && submit.result.state === "unavailable" && (
        // The DESIGNED unavailable state — calm, truthful, nothing lost.
        <div
          role="status"
          className="mt-4 rounded-xl border border-dashed border-default bg-page px-4 py-3"
        >
          <p className="font-heading text-[13.5px] font-bold text-ink">{t("unavailableTitle")}</p>
          <p className="mt-0.5 text-[12.5px] text-muted">{t("unavailableBody")}</p>
        </div>
      )}
      {submit.kind === "result" && !submit.result.ok && submit.result.state !== "unavailable" && (
        <div role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-[12.5px] font-bold text-amber-800">{t("errorBody")}</p>
        </div>
      )}
      {submit.kind === "result" && submit.result.ok && (
        <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <p className="text-[12.5px] font-bold text-emerald-800">
            {t("receipt", { id: submit.result.receipt.id })}
          </p>
        </div>
      )}
    </form>
  );
}
