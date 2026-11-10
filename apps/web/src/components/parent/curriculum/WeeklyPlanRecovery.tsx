"use client";

/**
 * A weekly plan that cannot be used yet (SW-01 / SC04 / SC05): the file
 * could not be read, or the week or goals are missing. The plan is kept
 * and the adult gets every way forward here — answer the missing detail,
 * have the file read again, or swap in a clearer copy — each bound to the
 * revision on screen. An unreadable file never shows goals: nothing was
 * read from it, so there is nothing to show.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { uploadCurriculumDocument } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { correctWeeklyPlan, retryWeeklyPlanRead, type WeeklyPlan } from "@/lib/api/weekly-plans";
import { planIsUnreadable, usePlanMutation, type PlanMutationSink } from "./weeklyPlanMutation";

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function WeeklyPlanRecovery({
  plan,
  canMutate,
  learnerName,
  subjectName,
  onPlan,
  onReload,
}: {
  plan: WeeklyPlan;
  canMutate: boolean;
  learnerName: string;
  subjectName: string;
} & PlanMutationSink) {
  const t = useTranslations("parent.curriculum.weeklyPlans");
  const tPanel = useTranslations("parent.curriculum.sourcesPanel");
  const { state, run, reset } = usePlanMutation({ onPlan, onReload });
  const [weekOf, setWeekOf] = React.useState("");
  const [goalsText, setGoalsText] = React.useState("");
  const [fileError, setFileError] = React.useState<"tooLarge" | null>(null);
  const [lastAction, setLastAction] = React.useState<"answer" | "read">("answer");
  const fileRef = React.useRef<HTMLInputElement>(null);
  const weekId = React.useId();
  const goalsId = React.useId();

  const missing = Array.isArray(plan.needsCorrection?.missing) ? plan.needsCorrection.missing : [];
  const unreadable = planIsUnreadable(plan);
  const needsWeek = missing.includes("weekOf") || plan.needsCorrection?.reason === "missing_week";
  const needsGoals = missing.includes("objectives") || unreadable;
  const goals = goalsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const saving = state === "saving";
  const canSave = !saving && (!needsWeek || weekOf.length > 0) && (!needsGoals || goals.length > 0);

  const save = () => {
    if (!canSave) return;
    setFileError(null);
    setLastAction("answer");
    void run(() =>
      correctWeeklyPlan(plan.id, {
        ...(needsWeek ? { weekOf } : {}),
        ...(needsGoals ? { objectives: goals } : {}),
        expectedRevision: plan.revision,
      }),
    );
  };

  const readAgain = () => {
    setFileError(null);
    setLastAction("read");
    void run(() => retryWeeklyPlanRead(plan.id, { expectedRevision: plan.revision }));
  };

  const replaceFile = (file: File | null) => {
    if (!file) return;
    setFileError(null);
    reset();
    if (file.size > MAX_UPLOAD_BYTES) {
      setFileError("tooLarge");
      return;
    }
    setLastAction("read");
    void run(async (): Promise<Result<WeeklyPlan | null>> => {
      const uploaded = await uploadCurriculumDocument({
        filename: file.name,
        contentBase64: await fileToBase64(file),
        contentType: file.type || "application/octet-stream",
        subject: plan.subject,
      });
      if (uploaded.status !== "success" || !uploaded.data) {
        return { status: "error", error: { code: "UPLOAD_FAILED", message: "The file was not uploaded" } };
      }
      return retryWeeklyPlanRead(plan.id, {
        expectedRevision: plan.revision,
        documentId: uploaded.data.document.id,
      });
    });
  };

  const title = unreadable ? tPanel("cantReadTitle") : needsWeek ? t("needsWeekTitle") : t("needsDetailTitle");
  const body = unreadable
    ? tPanel("cantReadBody", { name: learnerName, subject: subjectName })
    : needsWeek
      ? t("needsWeekBody")
      : needsGoals
        ? t("needsGoalsBody")
        : t("needsDetailBody");

  return (
    <div
      role="status"
      data-testid={unreadable ? "sources-cant-read" : "weekly-plan-needs-detail"}
      className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3"
    >
      <p className="text-sm font-extrabold text-amber-900">{title}</p>
      <p className="mt-0.5 text-sm leading-relaxed text-amber-900">{body}</p>

      {canMutate && (needsWeek || needsGoals) && (
        <div className="mt-2 space-y-2">
          {needsWeek && (
            <div>
              <label htmlFor={weekId} className="block text-xs font-bold text-amber-900">
                {t("weekLabel")}
              </label>
              <input
                id={weekId}
                type="date"
                value={weekOf}
                onChange={(event) => {
                  setWeekOf(event.target.value);
                  if (state === "badDate") reset();
                }}
                className="mt-1 min-h-[44px] rounded-lg border border-default bg-surface px-3 text-sm text-ink"
              />
            </div>
          )}
          {needsGoals && (
            <div>
              <label htmlFor={goalsId} className="block text-xs font-bold text-amber-900">
                {t("goalsLabel")}
              </label>
              <textarea
                id={goalsId}
                value={goalsText}
                onChange={(event) => setGoalsText(event.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border border-default bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
          )}
          <button
            type="button"
            disabled={!canSave}
            onClick={save}
            data-testid="weekly-plan-correction-save"
            className="min-h-[44px] rounded-lg bg-primary px-4 text-sm font-extrabold text-white disabled:opacity-50"
          >
            {saving ? t("saving") : t("save")}
          </button>
        </div>
      )}

      {canMutate && unreadable && plan.documentId && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={readAgain}
            data-testid="weekly-plan-retry"
            className="min-h-[44px] rounded-lg border border-default bg-surface px-4 text-sm font-extrabold text-action hover:bg-surface-hover disabled:opacity-60"
          >
            {t("readAgain")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.doc,.docx,image/*"
            className="sr-only"
            aria-label={t("replaceFile")}
            data-testid="weekly-plan-replace-input"
            onChange={(event) => {
              replaceFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => fileRef.current?.click()}
            className="min-h-[44px] rounded-lg border border-default bg-surface px-4 text-sm font-extrabold text-action hover:bg-surface-hover disabled:opacity-60"
          >
            {t("replaceFile")}
          </button>
        </div>
      )}

      {fileError === "tooLarge" && (
        <p role="alert" className="mt-2 text-sm font-bold text-rose-700">
          {t("tooLarge")}
        </p>
      )}
      {state === "badDate" && (
        <p role="alert" className="mt-2 text-sm font-bold text-rose-700">
          {t("badDate")}
        </p>
      )}
      {state === "stale" && (
        <p role="alert" className="mt-2 text-sm font-bold text-amber-900">
          {t("stale")}
        </p>
      )}
      {state === "unavailable" && lastAction === "read" && (
        <p role="alert" className="mt-2 text-sm font-bold text-amber-900">
          {t("readAgainUnavailable")}
        </p>
      )}
      {(state === "failed" || (state === "unavailable" && lastAction === "answer")) && (
        <p role="alert" className="mt-2 text-sm font-bold text-rose-700">
          {t("failed")}
        </p>
      )}
    </div>
  );
}
