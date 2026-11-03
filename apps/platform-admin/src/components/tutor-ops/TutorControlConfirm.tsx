"use client";

import { useState } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/primitives";
import { NotInstrumented } from "@/components/tutor-ops/TutorOpsBits";
import {
  CONTROL_REASON_MIN_CHARS,
  actionRequiresStepUp,
  typedPhraseFor,
  tutorSubjectKey,
  type TutorGuardedAction,
  type TutorOpsRow,
} from "@/lib/platform-api/tutor-ops-shared";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";
import { useTranslations } from "next-intl";

/**
 * Guarded-action confirm for the tutor-agent ops surface — switch flips
 * (pause / resume / kill / restore), Spec-5 stage/rollout actions
 * (enable_shadow / start_canary / raise_traffic / lower_traffic /
 * rollback_profile), per-tool kill switches, and the recertification hold.
 * Design: Tutor Agent Operations console (Spec 5) — the full 8-item confirm
 * contract, every item REAL or honestly absent:
 *   1 affected tutor (name + persisted stage/rollout),
 *   2 live active-session count (persisted store; honest "unavailable"),
 *   3 learners aggregate — NOT instrumented → em-dash, never a number,
 *   4 fallback behavior in the learner-experience copy,
 *   5 rollback target named for rollback_profile,
 *   6 required reason ≥ 8 chars (stored on the row + audit event),
 *   7 actor line + HONEST step-up state (which actions tutor-svc guards),
 *   8 post-execution receipt rendered by the caller FROM the API response.
 * Typed-phrase arming for kill / restore / rollback_profile; traffic
 * actions take a target percent; clearing a recert hold demands a second
 * approver (server-enforced too).
 */

const ACTION_TONE: Record<string, "danger" | "warn"> = {
  pause: "warn", resume: "warn", kill: "danger", restore: "danger",
  enable_shadow: "warn", start_canary: "danger", raise_traffic: "danger",
  lower_traffic: "warn", rollback_profile: "danger", disable_tool: "warn",
  enable_tool: "warn", require_recert: "warn", clear_recert: "danger",
};

const PERCENT_ACTIONS: Record<string, string> = {
  start_canary: "percent.startCanary",
  raise_traffic: "percent.raiseTraffic",
  lower_traffic: "percent.lowerTraffic",
};

export interface GuardedConfirmFields {
  reason: string;
  percent?: number;
  secondApprover?: string;
}

export interface TutorControlConfirmProps {
  action: TutorGuardedAction;
  tutor: TutorOpsRow;
  /** Named in the dialog title/copy for tool actions. */
  toolId?: string;
  operatorName: string;
  operatorEmail: string;
  onConfirm: (fields: GuardedConfirmFields) => void | Promise<void>;
  onClose: () => void;
}

export function TutorControlConfirm({
  action,
  tutor,
  toolId,
  operatorName,
  operatorEmail,
  onConfirm,
  onClose,
}: TutorControlConfirmProps) {
  const ops = useTranslations("platformB.tutorOps");
  const subjectKey = tutorSubjectKey(tutor.tutorKey);
  const t = useTranslations("platformB.tutorControlConfirm");
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [percent, setPercent] = useState("");
  const [secondApprover, setSecondApprover] = useState("");
  const [busy, setBusy] = useState(false);

  const actionName = t(`actions.${action}`);
  const title = t("title", { action: actionName, name: tutor.name });
  const confirmLabel = t("confirmAction", { action: actionName });
  const keyword = typedPhraseFor(action, tutor.name);
  const percentKey = PERCENT_ACTIONS[action];
  const percentLabel = percentKey ? t(percentKey) : null;
  const needsApprover = action === "clear_recert";
  const stepUp = actionRequiresStepUp(action);

  const reasonOk = reason.trim().length >= CONTROL_REASON_MIN_CHARS;
  const typedOk = !keyword || typed === keyword;
  const percentValue = percent.trim() === "" ? undefined : Number(percent);
  const percentOk =
    !percentLabel ||
    (action === "start_canary" && percentValue === undefined) ||
    (Number.isInteger(percentValue) && (percentValue as number) >= 0 && (percentValue as number) <= 100);
  const approverOk = !needsApprover || secondApprover.trim().length > 0;
  const danger = ACTION_TONE[action] === "danger";
  const lifecycle = tutor.lifecycle;

  async function confirm() {
    if (!reasonOk || !typedOk || !percentOk || !approverOk || busy) return;
    setBusy(true);
    try {
      await onConfirm({
        reason: reason.trim(),
        ...(percentLabel && percentValue !== undefined ? { percent: percentValue } : {}),
        ...(needsApprover ? { secondApprover: secondApprover.trim() } : {}),
      });
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[calc(100vh-48px)] w-[min(680px,100%)] overflow-y-auto rounded-xl bg-white p-6"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
      >
        <DialogTrap onClose={onClose} />
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
              danger ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-700",
            )}
          >
            {danger ? <ShieldAlert className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold text-ink">{title}</h2>
            {/* 1 — affected tutor: name + the stage the runtime consumes */}
            <p className="mt-1 text-sm font-semibold leading-snug text-slate-500">
              {tutor.name} · {subjectKey ? ops(subjectKey) : tutor.subject} · {t("stage")}{" "}
              <code className="font-mono font-bold">{lifecycle.stage}</code> @{" "}
              <code className="font-mono font-bold">{lifecycle.rolloutPercent}%</code>{" "}
              {lifecycle.persisted ? t("persistedLifecycleRow") : t("registryDefault")}
              {lifecycle.recertRequired ? ` · ${t("recertHold")}` : ""}
              {toolId ? (
                <>
                  {" "}
                  · {t("tool")} <code className="font-mono font-bold">{toolId}</code>
                </>
              ) : null}
            </p>
          </div>
        </div>

        {/* 2/4 — what learners experience + fallback behavior */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <div className="text-xs font-extrabold text-red-700">
              {t("learnerImpact")}
            </div>
            <ul className="mt-2 space-y-1.5 text-xs font-semibold leading-snug text-red-800">
              {[t(`impacts.${action}`, { name: tutor.name, tool: toolId ?? "" })].map((line) => (
                <li key={line} className="flex gap-1.5">
                  <span aria-hidden>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-plane-200 bg-plane-50 p-4">
            <div className="text-xs font-extrabold text-slate-500">
              {t("recoveryHeading")}
            </div>
            <ul className="mt-2 space-y-1.5 text-xs font-semibold leading-snug text-slate-600">
              {[t(`actionRecovery.${action}`, { name: tutor.name, tool: toolId ?? "" })].map((line) => (
                <li key={line} className="flex gap-1.5">
                  <span aria-hidden>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 5 — rollback target, named for the action that has one */}
        {action === "rollback_profile" ? (
          <p className="mt-3 rounded-xl border border-plane-200 bg-plane-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600">
            {t("rollbackTarget")}
          </p>
        ) : null}

        {/* Blast radius — REAL figures or honest absence, never invented */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-xs font-extrabold text-slate-500">{t("tutorsAffected")}</div>
            <div className="font-heading text-lg font-semibold tabular-nums text-ink">{t("oneOfFourteen")}</div>
          </div>
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-xs font-extrabold text-slate-500">{t("turnsWindow", { days: 7 })}</div>
            <div className="font-heading text-lg font-semibold tabular-nums text-ink">
              {tutor.metrics.noTraffic ? t("noTraffic") : String(tutor.metrics.turns)}
            </div>
          </div>
          {/* 3 — LIVE active-session count from the persisted session store */}
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-xs font-extrabold text-slate-500">{t("activeSessions")}</div>
            <div className="font-heading text-lg font-semibold text-ink">
              {tutor.activeSessions.state === "ok" ? (
                <span
                  className="tabular-nums"
                  title={tutor.activeSessions.basis ?? t("persistedOpenSessions")}
                >
                  {tutor.activeSessions.count}
                </span>
              ) : (
                <NotInstrumented label={t("activeSessionsUnavailable")} />
              )}
            </div>
          </div>
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-xs font-extrabold text-slate-500">{t("learnersAffected")}</div>
            <div className="font-heading text-lg font-semibold text-ink">
              <NotInstrumented label={t("learnerCountUnavailable")} />
            </div>
          </div>
        </div>

        {/* Traffic actions: explicit target percent */}
        {percentLabel ? (
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              {percentLabel} — {t("currentRollout", { percent: lifecycle.rolloutPercent })}
            </span>
            <input
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              inputMode="numeric"
              placeholder={action === "start_canary" ? "5" : String(lifecycle.rolloutPercent)}
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-sm font-bold text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
          </label>
        ) : null}

        {/* 6 — required reason (≥ 8 chars, stored on the row + audit event) */}
        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">
            {t("reasonLabel", { min: CONTROL_REASON_MIN_CHARS })}
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder={t("reasonPlaceholder")}
            className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
        </label>

        {/* clear_recert: the second approver the server demands */}
        {needsApprover ? (
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              {t("secondApprover")}
            </span>
            <input
              value={secondApprover}
              onChange={(e) => setSecondApprover(e.target.value)}
              autoComplete="off"
              placeholder={t("approverPlaceholder")}
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-sm font-bold text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
          </label>
        ) : null}

        {/* Typed-phrase arming for the worst actions */}
        {keyword ? (
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              {t("typedPhraseLabel", { phrase: keyword })}
            </span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-sm font-bold text-red-700 outline-none focus:border-red-300 focus:ring-[3px] focus:ring-red-200"
            />
          </label>
        ) : null}

        {/* 7 — honest actor + step-up state; 8 — receipt promise */}
        <p className="mt-3 text-xs font-semibold leading-snug text-slate-500">
          {t("actingAs", { name: operatorName, email: operatorEmail })}{" "}
          {stepUp
            ? t("stepUpRequired")
            : t("stepUpNotRequired")}{" "}
          {t("receiptPromise")}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs font-semibold text-slate-500">
            {t("allowedRoles")}
          </span>
          <div className="flex gap-2.5">
            <Button variant="ghost" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button
              variant={danger ? "danger" : "primary"}
              disabled={!reasonOk || !typedOk || !percentOk || !approverOk || busy}
              onClick={confirm}
            >
              {busy ? t("working") : confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
