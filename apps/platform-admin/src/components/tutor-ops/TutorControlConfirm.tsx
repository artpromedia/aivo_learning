"use client";

import { useState } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/primitives";
import { NotInstrumented } from "@/components/tutor-ops/TutorOpsBits";
import {
  CONTROL_REASON_MIN_CHARS,
  typedPhraseFor,
  type TutorControlAction,
  type TutorOpsRow,
} from "@/lib/platform-api/tutor-ops-shared";
import { cn } from "@/lib/cn";

/**
 * Guarded-action confirm for the four REAL tutor-agent controls
 * (pause / resume / kill / restore — tutor-svc agentOps.ts CONTROL_ACTIONS).
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP)
 * — implements the 8-item confirm contract as far as it is REAL:
 *   affected tutor (name + emoji + stage), what learners experience, fallback
 *   behavior, required reason (≥ 8 chars, sent as the API's audited `reason`
 *   body field), typed-phrase arming for kill/restore, actor line WITHOUT a
 *   fake "step-up verified" claim (no step-up plumbing guards these calls
 *   today — tutor-svc authorizes by platform role), and the post-execution
 *   receipt rendered by the caller from the API response. Blast-radius counts
 *   the backend does not expose (active sessions/learners) render an em-dash
 *   with "not yet instrumented" — never an invented number.
 * Adapted from components/intel/IntelConfirmDialog (blast-radius-before-
 * commitment pattern); the reason floor here is the design's 8 characters.
 */

const ACTION_COPY: Record<
  TutorControlAction,
  {
    title: (name: string) => string;
    tone: "danger" | "warn";
    confirmLabel: string;
    impact: (name: string) => string[];
    recovery: (name: string) => string[];
  }
> = {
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
};

export interface TutorControlConfirmProps {
  action: TutorControlAction;
  tutor: TutorOpsRow;
  operatorName: string;
  operatorEmail: string;
  onConfirm: (reason: string) => void | Promise<void>;
  onClose: () => void;
}

export function TutorControlConfirm({
  action,
  tutor,
  operatorName,
  operatorEmail,
  onConfirm,
  onClose,
}: TutorControlConfirmProps) {
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);

  const copy = ACTION_COPY[action];
  const keyword = typedPhraseFor(action, tutor.name);
  const reasonOk = reason.trim().length >= CONTROL_REASON_MIN_CHARS;
  const typedOk = !keyword || typed === keyword;
  const danger = copy.tone === "danger";

  async function confirm() {
    if (!reasonOk || !typedOk || busy) return;
    setBusy(true);
    try {
      await onConfirm(reason.trim());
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
            {/* 1 — affected tutor: name + emoji + stage */}
            <p className="mt-1 text-[13px] font-semibold leading-snug text-slate-500">
              <span aria-hidden>{tutor.emoji}</span> {tutor.name} · {tutor.subject} · stage{" "}
              <code className="font-mono font-bold">{tutor.deploymentStage}</code> · readiness{" "}
              <code className="font-mono font-bold">{tutor.readinessState}</code>
            </p>
          </div>
        </div>

        {/* 2/3 — what learners experience + fallback behavior */}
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

        {/* Blast radius — only REAL figures; the rest say so */}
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
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Active sessions</div>
            <div className="font-heading text-[17px] font-semibold text-ink">
              <NotInstrumented label="Live session counts are not yet instrumented in tutor-svc's ops API" />
            </div>
          </div>
          <div className="rounded-xl border border-plane-100 bg-white px-3 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Learners affected</div>
            <div className="font-heading text-[17px] font-semibold text-ink">
              <NotInstrumented label="Per-tutor learner counts are not yet instrumented in tutor-svc's ops API" />
            </div>
          </div>
        </div>

        {/* 4 — required reason (≥ 8 chars, stored on the control row + audit event) */}
        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">
            Reason (required, at least {CONTROL_REASON_MIN_CHARS} characters — stored on the control row and the audit event)
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="e.g. INC-0000 — quality regression in fractions unit"
            className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>

        {/* 5 — typed-phrase arming for the two worst actions */}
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

        {/* 6 — honest actor line: no fake step-up claim */}
        <p className="mt-3 text-[11.5px] font-semibold leading-snug text-slate-400">
          Acting as {operatorName} ({operatorEmail}) — recorded as the control row&apos;s updated-by and on
          the audit event. No step-up verification guards this call yet; tutor-svc authorizes by platform role.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-[11.5px] font-semibold text-slate-400">
            Roles that may perform this: Platform Super Admin, Security &amp; Trust
          </span>
          <div className="flex gap-2.5">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant={danger ? "danger" : "primary"} disabled={!reasonOk || !typedOk || busy} onClick={confirm}>
              {busy ? "Working…" : copy.confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
