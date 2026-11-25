"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { discoveryFailure } from "@/lib/discovery-hold";
import type {
  HomeworkSolutionRevealBlock,
  HomeworkSolutionRevealItem,
  HomeworkSolutionRevealReply,
} from "@/lib/contracts/types";

export function HomeworkSolutionReveal({
  sessionId,
  locale,
  itemNumber,
  questionRevision,
  questionId,
  initialBlock,
  reply,
  onDiscoveryGate,
  onReadAloud,
}: {
  sessionId: string;
  locale: string;
  itemNumber: string;
  questionRevision?: number;
  questionId?: string;
  initialBlock?: HomeworkSolutionRevealBlock;
  reply?: HomeworkSolutionRevealReply | null;
  onDiscoveryGate: (gate: "hold" | "unavailable", retry: () => void) => void;
  onReadAloud?: (text: string) => void;
}) {
  const t = useTranslations("homeworkSolutionReveal");
  const [items, setItems] = React.useState<Record<string, HomeworkSolutionRevealItem>>(
    () => Object.fromEntries(
      Object.values(initialBlock?.items ?? {}).map((item) => [`${item.itemNumber}:${item.questionRevision}`, item]),
    ),
  );
  const [confirming, setConfirming] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [retryAvailable, setRetryAvailable] = React.useState(true);
  const [error, setError] = React.useState<{ code: string; message?: string } | null>(null);
  React.useEffect(() => setRetryAvailable(true), [itemNumber, questionRevision]);

  React.useEffect(() => {
    if (!initialBlock) return;
    setItems((current) => {
      const merged = { ...current };
      for (const item of Object.values(initialBlock.items)) {
        const key = `${item.itemNumber}:${item.questionRevision}`;
        if (merged[key]?.state === "revealed" && item.state !== "revealed") continue;
        merged[key] = item;
      }
      return merged;
    });
  }, [initialBlock]);
  React.useEffect(() => {
    if (!reply) return;
    setItems((current) => {
      const key = `${reply.itemNumber}:${reply.questionRevision}`;
      if (current[key] === reply) return current;
      if (current[key]?.state === "revealed" && reply.state !== "revealed") return current;
      return { ...current, [key]: reply };
    });
  }, [reply]);

  const current = questionRevision === undefined ? undefined : items[`${itemNumber}:${questionRevision}`];
  const stale = error?.code === "stale_question_revision" || Object.values(items).some(
    (entry) => questionRevision !== undefined &&
      entry.itemNumber === itemNumber &&
      entry.questionRevision !== questionRevision &&
      entry.state === "revealed",
  );

  const reveal = React.useCallback(async () => {
    if (!current || current.state !== "available" || !current.available || busy) return;
    setBusy(true);
    setError(null);
    const result = await api.revealHomeworkSolution(sessionId, {
      itemNumber,
      questionRevision: current.questionRevision,
      ...(questionId ?? current.itemId ? { questionId: questionId ?? current.itemId } : {}),
      locale,
    });
    setBusy(false);
    if (result.status === "success" && result.data?.solutionReveal) {
      const next = result.data.solutionReveal;
      setItems((value) => ({ ...value, [`${next.itemNumber}:${next.questionRevision}`]: next }));
      setCollapsed(next.replayed !== false);
      return;
    }
    const gate = result.status === "error" ? discoveryFailure(result.error) : null;
    if (gate) {
      onDiscoveryGate(gate, () => void reveal());
      return;
    }
    if (result.status === "error") {
      const apiError = result.error;
      if (!apiError) return;
      const code = apiError.code ?? "";
      if (code === "stale_question_revision") {
        setError({ code: "stale_question_revision" });
      } else if (
        code === "solution_reveal_not_eligible" ||
        code === "unconfirmed_question" ||
        code === "session_already_completed" ||
        code === "assignment_cancelled"
      ) {
        setItems((value) => ({
          ...value,
          [`${itemNumber}:${current.questionRevision}`]: {
            ...current,
            state: "keep_going",
            available: false,
          },
        }));
      } else if (code === "solution_reveal_in_progress") {
        setError({ code });
      } else if (code === "solution_reveal_verification_required") {
        setError({ code });
      } else if (code === "solution_reveal_blocked") {
        const details = apiError.details && typeof apiError.details === "object"
          ? apiError.details as { body?: { error?: unknown }; error?: unknown }
          : {};
        const bodyError = details.body?.error ?? details.error;
        setError({ code, message: typeof bodyError === "string" ? bodyError : apiError.message });
      } else if (/^SVC_503$/.test(code) || code === "solution_reveal_unavailable" || apiError.ref === "AIVO-TUTOR-503") {
        setError({ code: "solution_reveal_unavailable" });
      }
    }
  }, [current, busy, sessionId, itemNumber, questionId, locale, onDiscoveryGate, questionRevision]);

  const shown = current?.state === "revealed" ? current.revealed : undefined;
  const checkLabel = shown
    ? shown.statement.code === "checked_against_answer_key" ? t("checkedAgainstAnswerKey")
      : shown.statement.code === "checked_by_solver" ? t("checkedByCalculator")
        : shown.statement.code === "cross_checked" ? t("crossChecked")
          : shown.statement.code === "not_checked" ? t("notChecked")
            : shown.statement.code === "example_approach" ? t("exampleApproach")
              : shown.statement.text
    : "";
  const spokenText = shown
    ? [
        ...shown.steps.map((step) => [step.say, step.work].filter(Boolean).join(" ")),
        shown.finalAnswer !== null ? `${t("answer")}: ${shown.finalAnswer}` : null,
        checkLabel,
      ].filter(Boolean).join(". ")
    : "";
  if (!(current?.state === "available" && current.available) && !shown && !stale) return null;

  return (
    <section className="mt-4 rounded-xl border border-subtle bg-white p-4" data-testid="homework-solution-reveal">
      {shown ? (
        <>
          <button type="button" className="min-h-11 font-bold" onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? t("resumeCollapsed") : t("collapse")}
          </button>
          {!collapsed ? (
            <div data-testid="homework-revealed-solution" aria-live="polite">
              {shown.steps.map((step, index) => (
                <p key={index} className="mt-2">
                  {step.say}{step.work ? ` ${step.work}` : ""}
                </p>
              ))}
              {shown.finalAnswer !== null ? <p className="mt-3 font-bold">{t("answer")}: {shown.finalAnswer}</p> : null}
              <p className="mt-3 text-sm text-muted">{checkLabel}</p>
              {onReadAloud ? (
                <button
                  type="button"
                  className="mt-3 min-h-11 rounded-pill border border-subtle px-4 font-bold"
                  aria-label={t("readAloud")}
                  onClick={() => onReadAloud(spokenText)}
                >
                  {t("readAloud")}
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : stale ? (
        <p role="status">{t("staleRevision")}</p>
      ) : (
        <>
          {error ? (
            <div role="status">
              {error.code === "solution_reveal_in_progress" ? t("inProgress")
                : error.code === "solution_reveal_verification_required" ? t("verificationRequired")
                  : error.code === "solution_reveal_unavailable" ? t("unavailable")
                    : error.message ?? ""}
              {(error.code === "solution_reveal_in_progress" || error.code === "solution_reveal_unavailable") && retryAvailable ? (
                <button type="button" className="ml-2 underline" onClick={() => { setRetryAvailable(false); void reveal(); }}>{t("retry")}</button>
              ) : null}
            </div>
          ) : (
            <button type="button" className="mt-2 min-h-11 font-bold" onClick={() => setConfirming(true)}>
              {t("showFullSolution")}
            </button>
          )}
          {confirming ? (
            <div role="dialog" aria-modal="true" aria-labelledby="solution-reveal-title" className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-xl bg-white p-5">
                <h2 id="solution-reveal-title" className="font-heading text-lg font-bold">{t("confirmTitle", { n: itemNumber })}</h2>
                <p className="mt-2">{t("confirmBody", { n: itemNumber })}</p>
                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" className="min-h-11 rounded-pill px-4" onClick={() => setConfirming(false)}>{t("keepWorking")}</button>
                  <button type="button" className="min-h-11 rounded-pill bg-teal-700 px-4 font-bold text-white" disabled={busy} onClick={() => { setConfirming(false); void reveal(); }}>{t("showSolution")}</button>
                </div>
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
