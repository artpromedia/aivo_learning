"use client";

/**
 * D03 — focused correction, not item-by-item approval. The plan names
 * EXACTLY what is missing (`needsCorrection.missing`) and this form asks
 * for those fields only: the week, and/or typed objectives when the
 * document had no credible ones. A parser failure says so plainly
 * (`reason: "extraction_failed"`), and impossible dates come back from the
 * server as an inline message ("February 30 isn't a date"), never
 * silently normalized into March (B07).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { correctWeeklyPlan, type WeeklyPlan } from "@/lib/api/weekly-plans";

type SaveState = "idle" | "saving" | "failed" | "badDate" | "conflictRetry";

export function MissingFieldsForm({ plan, onChanged }: { plan: WeeklyPlan; onChanged: () => void }) {
  const t = useTranslations("teacher.weekly.corrections");
  const missing = plan.needsCorrection.missing ?? [];
  const needsWeek = missing.includes("weekOf");
  const needsObjectives = missing.includes("objectives");
  const extractionFailed = plan.needsCorrection.reason === "extraction_failed";

  const [weekOf, setWeekOf] = React.useState("");
  const [objectivesText, setObjectivesText] = React.useState("");
  const [state, setState] = React.useState<SaveState>("idle");

  const objectives = objectivesText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const canSave =
    state !== "saving" && (!needsWeek || weekOf.length > 0) && (!needsObjectives || objectives.length > 0);

  async function save() {
    if (!canSave) return;
    setState("saving");
    const result = await correctWeeklyPlan(plan.id, {
      ...(needsWeek && weekOf ? { weekOf } : {}),
      ...(needsObjectives && objectives.length > 0 ? { objectives } : {}),
    });
    if (result.status === "success" && result.data) {
      setState("idle");
      onChanged();
      return;
    }
    const message = result.status === "error" ? String(result.error?.message ?? "") : "";
    if (/calendar date/i.test(message)) setState("badDate");
    else if (/concurrently/i.test(message)) setState("conflictRetry");
    else setState("failed");
  }

  return (
    <div className="mt-2 rounded-input border border-amber-200 bg-amber-50 p-3">
      <p className="text-[12px] font-bold text-amber-900">
        {extractionFailed ? t("extractionFailedTitle") : t("title")}
      </p>
      <p className="mt-0.5 text-[12px] leading-4 text-amber-800">
        {extractionFailed ? t("extractionFailedBody") : t("body")}
      </p>

      {needsWeek && (
        <label className="mt-2 block">
          <span className="text-[12px] font-bold text-amber-900">{t("weekQuestion")}</span>
          <input
            type="date"
            value={weekOf}
            onChange={(event) => {
              setWeekOf(event.target.value);
              if (state === "badDate") setState("idle");
            }}
            className="mt-1 min-h-[44px] rounded-input border border-default bg-card px-3 text-[13px] text-ink"
          />
          <span className="mt-0.5 block text-[11px] text-amber-800">
            {t("timezoneNote", { timezone: plan.timezone })}
          </span>
        </label>
      )}

      {needsObjectives && (
        <label className="mt-2 block">
          <span className="text-[12px] font-bold text-amber-900">{t("objectivesQuestion")}</span>
          <textarea
            value={objectivesText}
            onChange={(event) => setObjectivesText(event.target.value)}
            rows={3}
            placeholder={t("objectivesPlaceholder")}
            className="mt-1 w-full rounded-input border border-default bg-card px-3 py-2 text-[13px] text-ink"
          />
        </label>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!canSave}
          onClick={() => void save()}
          className="min-h-[44px] rounded-input bg-primary px-4 text-[13px] font-extrabold text-white disabled:opacity-50"
        >
          {state === "saving" ? t("saving") : t("save")}
        </button>
        <span className="text-[11px] text-amber-800">{t("activatesAlone")}</span>
      </div>

      {state === "badDate" && (
        <p role="alert" className="mt-1 text-[12px] font-bold text-rose-700">
          {t("badDate")}
        </p>
      )}
      {state === "conflictRetry" && (
        <p role="alert" className="mt-1 text-[12px] font-bold text-rose-700">
          {t("conflictRetry")}
        </p>
      )}
      {state === "failed" && (
        <p role="alert" className="mt-1 text-[12px] font-bold text-rose-700">
          {t("failed")}
        </p>
      )}
    </div>
  );
}
