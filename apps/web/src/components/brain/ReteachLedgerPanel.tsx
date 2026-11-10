"use client";

/**
 * Teacher re-teach ledger drill-in (Adult & Admin Console — teacher lens).
 *
 * When a learner needed solve-together on a check, the lesson shell does NOT
 * march past it: it diagnoses why, re-teaches through another representation,
 * and re-checks the SAME objective. That branch is recorded in the durable
 * shell state (`LessonShellState.reteach.entries`). This panel is the adult
 * read of it — the diagnosis in plain language, and how the re-check landed.
 *
 * Honest-serve rules this panel keeps:
 *   - It renders ONLY recorded branches. No branch this week ⇒ no panel
 *     (never "no concerns", never an invented row).
 *   - The diagnosis is the runtime's own enum, spelled out as a teacher
 *     sentence — no clinical label, no severity, no percentage.
 *   - A pending re-check says pending. Mastery credit for the re-checked
 *     skill only follows an independent pass — the invariant line is on
 *     screen precisely because the ledger can show a branch that has not
 *     earned it yet.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { RefreshCcwDot } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import { listLessonShellLedger, type ShellLedgerReteachEntry } from "@/lib/api/lesson-shell";

const DIAGNOSIS_KEY: Record<ShellLedgerReteachEntry["diagnosis"], string> = {
  concept_gap: "diagnosisConceptGap",
  hint_dependent: "diagnosisHintDependent",
  modality_mismatch: "diagnosisModalityMismatch",
  misconception: "diagnosisMisconception",
};

interface LedgerRow extends ShellLedgerReteachEntry {
  sessionId: string;
  tutorName: string;
  lessonTitle: string;
}

/** Flatten every recorded branch across the learner's sessions, newest first. */
export function flattenReteachRows(
  sessions: Array<{
    sessionId: string;
    tutorName: string;
    lessonTitle: string;
    reteach: ShellLedgerReteachEntry[];
  }>,
): LedgerRow[] {
  return sessions
    .flatMap((session) =>
      session.reteach.map((entry) => ({
        ...entry,
        sessionId: session.sessionId,
        tutorName: session.tutorName,
        lessonTitle: session.lessonTitle,
      })),
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export function ReteachLedgerPanel({ learnerId }: { learnerId: string }) {
  const t = useTranslations("brain.teacher.reteach");
  const ledger = useResult(
    () => listLessonShellLedger(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );

  // Quiet surface: the page has its own primary content, and an empty or
  // unavailable ledger is not evidence of anything — render nothing.
  if (ledger.status !== "success") return null;
  const rows = flattenReteachRows(ledger.data?.sessions ?? []);
  if (rows.length === 0) return null;

  return (
    <section className="rounded-lg border border-amber-200 bg-amber-50/60 p-5">
      <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.11em] text-amber-700">
        <RefreshCcwDot className="h-4 w-4" aria-hidden />
        {t("title")}
      </h2>
      <ul className="mt-3 flex flex-col gap-2.5">
        {rows.map((row) => (
          <li
            key={`${row.sessionId}:${row.skillCode}:${row.at}`}
            className="rounded-lg border border-amber-200 bg-white p-4"
          >
            <div className="text-sm font-extrabold text-ink">
              {t(DIAGNOSIS_KEY[row.diagnosis])}
            </div>
            <p className="mt-1 text-xs font-semibold leading-relaxed text-muted">
              {t("plan", {
                tutor: row.tutorName,
                lesson: row.lessonTitle,
                skill: row.skillCode,
              })}
            </p>
            <p className="mt-1.5 text-xs font-extrabold text-amber-800">
              {row.passed === true
                ? t("recheckPassed")
                : row.passed === false
                  ? t("recheckSupported")
                  : t("recheckPending")}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs font-bold leading-relaxed text-amber-800/80">
        {t("invariant")}
      </p>
    </section>
  );
}
