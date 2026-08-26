"use client";

import { useState } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/primitives";
import { NotInstrumented } from "@/components/tutor-ops/TutorOpsBits";
import {
  CONTROL_REASON_MIN_CHARS,
  actionRequiresStepUp,
  typedPhraseFor,
  type TutorGuardedAction,
  type TutorOpsRow,
} from "@/lib/platform-api/tutor-ops-shared";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";

/**
 * Guarded-action confirm for the tutor-agent ops surface — switch flips
 * (pause / resume / kill / restore), Spec-5 stage/rollout actions
 * (enable_shadow / start_canary / raise_traffic / lower_traffic /
 * rollback_profile), per-tool kill switches, and the recertification hold.
 * Design: Tutor Agent Operations console (Spec 5) — the full 8-item confirm
 * contract, every item REAL or honestly absent:
 *   1 affected tutor (name + emoji + persisted stage/rollout),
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

export interface GuardedActionCopy {
  title: (name: string) => string;
  tone: "danger" | "warn";
  confirmLabel: string;
  impact: (name: string) => string[];
  recovery: (name: string) => string[];
}

const ACTION_COPY: Record<string, GuardedActionCopy> = {
  pause: {
    title: (n) => `Pause ${n}?`,
    tone: "warn",
    confirmLabel: "Pause tutor agent",
    impact: (n) => [
      `New agent sessions for ${n} are refused at open (gate reason tutor_paused) within ~15 s on every replica.`,
      "Sessions already running finish their lesson — nothing is cut off mid-step.",
      "Learners keep tutoring: the lesson continues with the deterministic tutor. No error screen, no fabricated agent.",
    ],
    recovery: (n) => [
      "Resume from this console — the same audited switch, lifted.",
      `Pause never touches the kill switch or the other 13 tutors — only ${n}.`,
    ],
  },
  resume: {
    title: (n) => `Resume ${n}?`,
    tone: "warn",
    confirmLabel: "Resume tutor agent",
    impact: (n) => [
      `Lifts the pause switch; ${n}'s per-tutor gate re-opens within ~15 s.`,
      "If the kill switch is still engaged the tutor STAYS withheld — restore is a separate, typed action.",
    ],
    recovery: () => ["Pause again at any time; every flip is a fresh audited control write."],
  },
  kill: {
    title: (n) => `Disable ${n} (kill switch)?`,
    tone: "danger",
    confirmLabel: "Engage kill switch",
    impact: (n) => [
      `Hard per-tutor withdrawal: new agent sessions are refused (gate reason tutor_kill_switch) within ~15 s.`,
      "Live lessons fall back to the deterministic tutor at the next step boundary — the learner sees a continued lesson, never an error.",
      `Only ${n} is withdrawn; the other 13 tutors are untouched.`,
    ],
    recovery: (n) => [
      `Restore requires its own typed confirmation (RESTORE ${n.toUpperCase()}) and reason.`,
      "A pause engaged earlier stays standing after restore — the tutor returns only after an explicit resume.",
    ],
  },
  restore: {
    title: (n) => `Restore ${n} (lift kill switch)?`,
    tone: "danger",
    confirmLabel: "Lift kill switch",
    impact: (n) => [
      `Lifts the hard kill switch for ${n}; new agent sessions may be admitted again within ~15 s.`,
      "If a pause is engaged the tutor remains withheld (gate reason tutor_paused) until an explicit resume.",
    ],
    recovery: () => ["Kill again immediately if the incident is not resolved — the switch stays one action away."],
  },
  enable_shadow: {
    title: (n) => `Enable shadow for ${n}?`,
    tone: "warn",
    confirmLabel: "Enable shadow",
    impact: () => [
      "Persists stage shadow at 0% rollout. Shadow serves NO learner-facing traffic — every lesson keeps the deterministic tutor.",
      "The per-tutor gate reports tutor_stage_withheld until a canary starts.",
    ],
    recovery: () => ["rollback_profile returns the tutor to the registry state (trained @ 0%)."],
  },
  start_canary: {
    title: (n) => `Start canary for ${n}?`,
    tone: "danger",
    confirmLabel: "Start canary",
    impact: () => [
      "The FIRST learner-facing agentic traffic: learners inside the rollout percent (stable learner-hash admission) get the agent; everyone else keeps the deterministic tutor.",
      "Cohort exclusions (e.g. IEP-based) are future policy — nothing enforces them yet, and nothing here claims to.",
    ],
    recovery: () => [
      "lower_traffic shrinks the cohort; rollback_profile withdraws agentic serving entirely.",
    ],
  },
  raise_traffic: {
    title: (n) => `Raise ${n}'s rollout?`,
    tone: "danger",
    confirmLabel: "Raise traffic",
    impact: () => [
      "Admits MORE learners (deterministic learner-hash: raising only ever adds; nobody flaps out).",
      "Raising a canary to 100% IS the production promotion — there is no separate promote action.",
    ],
    recovery: () => ["lower_traffic or rollback_profile at any time; both are audited."],
  },
  lower_traffic: {
    title: (n) => `Lower ${n}'s rollout?`,
    tone: "warn",
    confirmLabel: "Lower traffic",
    impact: () => [
      "Learners above the new percent lose agentic admission at their NEXT session open — running sessions finish; the deterministic tutor serves after.",
    ],
    recovery: () => ["raise_traffic re-admits the same learners (stable hash) once the issue clears."],
  },
  rollback_profile: {
    title: (n) => `Roll back ${n} to the registry state?`,
    tone: "danger",
    confirmLabel: "Roll back profile",
    impact: (n) => [
      `All agentic serving for ${n} stops at the next session open; every learner gets the deterministic tutor.`,
      "Running sessions finish their lesson — nothing is cut off mid-step.",
    ],
    recovery: () => [
      "Re-advance through the full ladder (shadow → canary → production) — a rollback never silently restores traffic.",
    ],
  },
  disable_tool: {
    title: (n) => `Disable this tool for ${n}?`,
    tone: "warn",
    confirmLabel: "Disable tool",
    impact: () => [
      "The orchestrator skips the tool exactly as if it had errored: the model sees the refusal and continues with the deterministic alternate activity — no fabricated tool result, no error screen.",
      "Lessons continue; only decisions that would have used this tool change.",
    ],
    recovery: () => ["Re-enable from the Tools tab — a fresh audited write, same reason floor."],
  },
  enable_tool: {
    title: (n) => `Re-enable this tool for ${n}?`,
    tone: "warn",
    confirmLabel: "Enable tool",
    impact: () => [
      "The tool becomes executable again on the next turn that requests it (within the ~15 s control cache).",
    ],
    recovery: () => ["Disable again at any time; every flip is audited."],
  },
  require_recert: {
    title: (n) => `Require recertification for ${n}?`,
    tone: "warn",
    confirmLabel: "Set recert hold",
    impact: () => [
      "Stage-ADVANCE actions (enable_shadow, start_canary, raise_traffic) are blocked server-side until the hold clears.",
      "Serving is NOT changed by the hold itself — use lower_traffic / rollback / kill for that.",
    ],
    recovery: () => ["Clearing requires a SECOND approver distinct from the acting operator."],
  },
  clear_recert: {
    title: (n) => `Clear ${n}'s recertification hold?`,
    tone: "danger",
    confirmLabel: "Clear recert hold",
    impact: () => [
      "Stage-advance actions unlock immediately. The clearance, both approvers, and the reason land on the audit chain.",
    ],
    recovery: () => ["require_recert re-arms the hold at any time."],
  },
};

/** Which actions take a target percent, and their input label. */
const PERCENT_ACTIONS: Record<string, string> = {
  start_canary: "Initial canary percent (1–100, default 5)",
  raise_traffic: "Target rollout percent (must exceed the current value)",
  lower_traffic: "Target rollout percent (must be below the current value)",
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
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [percent, setPercent] = useState("");
  const [secondApprover, setSecondApprover] = useState("");
  const [busy, setBusy] = useState(false);

  const copy = ACTION_COPY[action];
  const keyword = typedPhraseFor(action, tutor.name);
  const percentLabel = PERCENT_ACTIONS[action];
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
  const danger = copy.tone === "danger";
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
        className="max-h-[calc(100vh-48px)] w-[min(680px,100%)] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-label={copy.title(tutor.name)}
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
            <h2 className="font-heading text-lg font-semibold text-ink">{copy.title(tutor.name)}</h2>
            {/* 1 — affected tutor: name + emoji + the stage the runtime consumes */}
            <p className="mt-1 text-[13px] font-semibold leading-snug text-slate-500">
              <span aria-hidden>{tutor.emoji}</span> {tutor.name} · {tutor.subject} · stage{" "}
              <code className="font-mono font-bold">{lifecycle.stage}</code> @{" "}
              <code className="font-mono font-bold">{lifecycle.rolloutPercent}%</code>{" "}
              {lifecycle.persisted ? "(persisted lifecycle row)" : "(registry default — no persisted row)"}
              {lifecycle.recertRequired ? " · RECERT HOLD SET" : ""}
              {toolId ? (
                <>
                  {" "}
                  · tool <code className="font-mono font-bold">{toolId}</code>
                </>
              ) : null}
            </p>
          </div>
        </div>

        {/* 2/4 — what learners experience + fallback behavior */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-red-700">
              What learners experience
            </div>
            <ul className="mt-2 space-y-1.5 text-[12.5px] font-semibold leading-snug text-red-800">
              {copy.impact(tutor.name).map((line) => (
                <li key={line} className="flex gap-1.5">
                  <span aria-hidden>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-plane-200 bg-plane-50 p-4">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500">
              How to undo it
            </div>
            <ul className="mt-2 space-y-1.5 text-[12.5px] font-semibold leading-snug text-slate-600">
              {copy.recovery(tutor.name).map((line) => (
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
          <p className="mt-3 rounded-xl border border-plane-200 bg-plane-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-600">
            Rollback target: the profile registry state — <code className="font-mono font-bold">trained</code> @ 0%
            rollout. No served model artifact changes (none is deployed per-tutor yet); this withdraws agentic
            serving only.
          </p>
        ) : null}

        {/* Blast radius — REAL figures or honest absence, never invented */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Tutors affected</div>
            <div className="font-heading text-[17px] font-semibold tabular-nums text-ink">1 of 14</div>
          </div>
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Turns (7d)</div>
            <div className="font-heading text-[17px] font-semibold tabular-nums text-ink">
              {tutor.metrics.noTraffic ? "0 (no traffic)" : String(tutor.metrics.turns)}
            </div>
          </div>
          {/* 3 — LIVE active-session count from the persisted session store */}
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Active sessions</div>
            <div className="font-heading text-[17px] font-semibold text-ink">
              {tutor.activeSessions.state === "ok" ? (
                <span
                  className="tabular-nums"
                  title={tutor.activeSessions.basis ?? "persisted open agent sessions"}
                >
                  {tutor.activeSessions.count}
                </span>
              ) : (
                <NotInstrumented label="The active-session read failed or is not served by this backend — not a zero" />
              )}
            </div>
          </div>
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Learners affected</div>
            <div className="font-heading text-[17px] font-semibold text-ink">
              <NotInstrumented label="Per-tutor learner counts are not yet instrumented in tutor-svc's ops API" />
            </div>
          </div>
        </div>

        {/* Traffic actions: explicit target percent */}
        {percentLabel ? (
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              {percentLabel} — current: {lifecycle.rolloutPercent}%
            </span>
            <input
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              inputMode="numeric"
              placeholder={action === "start_canary" ? "5" : String(lifecycle.rolloutPercent)}
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[13.5px] font-bold text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
            />
          </label>
        ) : null}

        {/* 6 — required reason (≥ 8 chars, stored on the row + audit event) */}
        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">
            Reason (required, at least {CONTROL_REASON_MIN_CHARS} characters — stored on the row and the audit event)
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="e.g. INC-0000 — quality regression in fractions unit"
            className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>

        {/* clear_recert: the second approver the server demands */}
        {needsApprover ? (
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              Second approver (required, must be a DIFFERENT operator — tutor-svc refuses self-approval)
            </span>
            <input
              value={secondApprover}
              onChange={(e) => setSecondApprover(e.target.value)}
              autoComplete="off"
              placeholder="approver user id or email"
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[13.5px] font-bold text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
            />
          </label>
        ) : null}

        {/* Typed-phrase arming for the worst actions */}
        {keyword ? (
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              Type <code className="font-mono font-extrabold text-red-700">{keyword}</code> to arm this action
            </span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[13.5px] font-bold text-red-700 outline-none focus:border-red-300 focus:ring-[3px] focus:ring-red-200"
            />
          </label>
        ) : null}

        {/* 7 — honest actor + step-up state; 8 — receipt promise */}
        <p className="mt-3 text-[11.5px] font-semibold leading-snug text-slate-400">
          Acting as {operatorName} ({operatorEmail}) — recorded as the row&apos;s updated-by and on the audit event.{" "}
          {stepUp
            ? "This action is step-up guarded: tutor-svc demands a fresh single-use step-up token (scope config:update) and refuses without one. If your session has no active grant you will be prompted to elevate, then the action retries."
            : "No step-up is required for this action — tutor-svc authorizes by platform role and records the actor."}{" "}
          After execution a receipt (event · actor · timestamp) renders from tutor-svc&apos;s response — never from an
          assumption.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-[11.5px] font-semibold text-slate-400">
            Roles that may perform this: Platform Super Admin, Security &amp; Trust
          </span>
          <div className="flex gap-2.5">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant={danger ? "danger" : "primary"}
              disabled={!reasonOk || !typedOk || !percentOk || !approverOk || busy}
              onClick={confirm}
            >
              {busy ? "Working…" : copy.confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
