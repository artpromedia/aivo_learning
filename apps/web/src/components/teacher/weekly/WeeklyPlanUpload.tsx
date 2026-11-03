"use client";

/**
 * D07 — add this week's plan for the selected context: typed objectives
 * and/or an uploaded file, the week it covers, and the subject. Ordinary
 * save activates the plan — there is no approval step. A missing week is
 * a needs-correction state that asks ONLY for the week; "connect your
 * LMS" is never offered as error recovery. The `key`ed remount upstream
 * guarantees a context switch drops every draft field.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { uploadCurriculumDocument } from "@/lib/api";
import { createWeeklyPlan, type LearningContext, type WeeklyPlan } from "@/lib/api/weekly-plans";

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "failed" }
  | { kind: "tooLarge" };

export function WeeklyPlanUpload({
  context,
  onSaved,
}: {
  context: LearningContext;
  onSaved: (plan: WeeklyPlan) => void;
}) {
  const t = useTranslations("teacher.weekly.compose");
  const [subject, setSubject] = React.useState(context.subject ?? "");
  const [weekOf, setWeekOf] = React.useState("");
  const [objectivesText, setObjectivesText] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [state, setState] = React.useState<SaveState>({ kind: "idle" });
  const fileRef = React.useRef<HTMLInputElement>(null);
  const fileInputId = React.useId();

  const objectives = objectivesText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const canSave = subject.trim().length > 0 && (objectives.length > 0 || file !== null);

  async function save() {
    if (!canSave || state.kind === "saving") return;
    setState({ kind: "saving" });
    let documentId: string | undefined;
    if (file) {
      if (file.size > MAX_UPLOAD_BYTES) {
        setState({ kind: "tooLarge" });
        return;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      const uploaded = await uploadCurriculumDocument({
        filename: file.name,
        contentBase64: btoa(binary),
        contentType: file.type || "application/octet-stream",
        subject: subject.trim(),
      });
      if (uploaded.status !== "success" || !uploaded.data) {
        setState({ kind: "failed" });
        return;
      }
      documentId = uploaded.data.document.id;
    }
    const result = await createWeeklyPlan({
      contextType: context.kind === "learner" ? "LEARNER" : "CLASSROOM",
      contextId: context.id,
      subject: subject.trim(),
      ...(weekOf ? { weekOf } : {}),
      ...(documentId ? { documentId } : {}),
      ...(objectives.length > 0 ? { objectives } : {}),
    });
    if (result.status === "success" && result.data) {
      setState({ kind: "idle" });
      setObjectivesText("");
      setFile(null);
      setWeekOf("");
      onSaved(result.data.plan);
      return;
    }
    setState({ kind: "failed" });
  }

  return (
    <section aria-labelledby="weekly-compose-title" className="rounded-card border border-default bg-card p-4">
      <h2 id="weekly-compose-title" className="text-base font-bold text-ink">
        {t("title", { name: context.name })}
      </h2>
      <p className="mt-0.5 text-xs leading-5 text-muted-strong">{t("lead")}</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-bold text-muted-strong">{t("subject")}</span>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-input border border-default bg-card px-3 text-sm text-ink"
          />
        </label>
        <label className="block">
          <span className="text-xs font-bold text-muted-strong">{t("weekOf")}</span>
          <input
            type="date"
            value={weekOf}
            onChange={(e) => setWeekOf(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-input border border-default bg-card px-3 text-sm text-ink"
          />
          <span className="mt-0.5 block text-xs text-muted-faint">{t("weekOfHint")}</span>
        </label>
      </div>

      <label className="mt-3 block">
        <span className="text-xs font-bold text-muted-strong">{t("objectives")}</span>
        <textarea
          value={objectivesText}
          onChange={(e) => setObjectivesText(e.target.value)}
          rows={4}
          placeholder={t("objectivesPlaceholder")}
          className="mt-1 w-full rounded-input border border-default bg-card px-3 py-2 text-sm text-ink"
        />
      </label>

      <label htmlFor={fileInputId} className="mt-3 block text-xs font-bold text-muted-strong">
        {t("attachFile")}
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input
          id={fileInputId}
          ref={fileRef}
          type="file"
          accept=".pdf,.doc,.docx,image/*"
          className="sr-only"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="min-h-[44px] rounded-input border border-default bg-card px-4 text-sm font-bold text-ink hover:bg-slate-50"
        >
          {file ? file.name : t("attachFile")}
        </button>
        <button
          type="button"
          disabled={!canSave || state.kind === "saving"}
          onClick={() => void save()}
          className="min-h-[44px] rounded-input bg-primary px-5 text-sm font-extrabold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {state.kind === "saving" ? t("saving") : t("save")}
        </button>
      </div>
      <p className="mt-2 text-xs leading-4 text-muted-faint">{t("noApproval")}</p>
      {state.kind === "failed" && (
        <p role="alert" className="mt-2 text-xs font-bold text-rose-700">
          {t("failed")}
        </p>
      )}
      {state.kind === "tooLarge" && (
        <p role="alert" className="mt-2 text-xs font-bold text-rose-700">
          {t("tooLarge")}
        </p>
      )}
    </section>
  );
}
