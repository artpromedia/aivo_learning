"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/primitives";
import { MonoCode } from "@/components/intel/IntelChrome";
import {
  MODEL_OPS_REASON_MIN_CHARS,
  confirmArmed,
  confirmBlockers,
  type ModelOpsConfirmGate,
} from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

/**
 * Model-ops guarded-action confirm (spec 04 — the IntelConfirmDialog contract
 * raised to the model-ops floor):
 *   · reason is REQUIRED at ≥ MODEL_OPS_REASON_MIN_CHARS (8) characters and
 *     the label says where it is stored;
 *   · the worst actions arm with a typed phrase (mono, red — e.g.
 *     `REVOKE cand-…`);
 *   · approve-base demands a DISTINCT second human approver (two-person
 *     rule) — naming the acting operator does not arm;
 *   · pins render verbatim; the actor + step-up honesty line and the
 *     receipt-from-response promise are always present;
 *   · the footer names the roles that may perform the action. Role gating
 *     happened before this dialog opened (dim-never-hide GatedButton), and
 *     the server re-checks regardless.
 * Arming is the PURE `confirmArmed`/`confirmBlockers` logic from
 * model-ops-shared — unit-tested without a DOM.
 */
export interface ModelOpsConfirmConfig {
  title: string;
  body?: string;
  tone: "danger" | "neutral";
  /** "What this does" bullets (red panel). */
  impact: string[];
  /** "How to undo it" bullets (slate panel). */
  recovery: string[];
  /** Pinned identities (suite/corpus/digests/…) rendered verbatim, mono. */
  pins?: { label: string; value: string }[];
  /** Aggregate blast-radius counts — never learner identities. */
  affected?: { label: string; value: string }[];
  /** Typed-phrase arming for the worst actions (`REVOKE <ID>`). */
  typedPhrase?: string;
  /** Two-person rule: require a distinct second human approver. */
  requireSecondApprover?: boolean;
  /**
   * Unmet-gates block (spec 08 promotion modal) — rendered FIRST, before the
   * impact/recovery cards and every form field. The caller builds it from a
   * LIVE gates read (or the honest gates-unavailable line); it is never
   * hidden to make room for a button.
   */
  gatesBlock?: ReactNode;
  /**
   * While gates are unmet the client blocks too: arming requires a recorded
   * Release-Approver exception reference (EX-…, lands on the receipt). The
   * server re-evaluates and refuses independently regardless.
   */
  gateExceptionRequired?: boolean;
  /** Traffic actions: integer target percent, 0–100 (mono input). A fixed
   *  value (promote-to-production = 100) renders read-only. */
  percentField?: { label: string; initial: string; fixed?: boolean };
  /** Where the reason is stored, e.g. "the candidate row". */
  reasonStoredOn: string;
  reasonPlaceholder?: string;
  /** Step-up / role-gating honesty line (COPY.modelOps.*Line). */
  authorityLine: string;
  /** Roles that may perform this (footer caption) — from requiresCaption. */
  rolesCaption: string;
  confirmLabel: string | ((fields: { percent?: number }) => string);
  onConfirm: (fields: {
    reason: string;
    secondApprover?: string;
    percent?: number;
    exceptionRef?: string;
  }) => void | Promise<void>;
}

export function ModelOpsConfirmDialog({
  config,
  operatorName,
  operatorEmail,
  onClose,
}: {
  config: ModelOpsConfirmConfig | null;
  operatorName: string;
  operatorEmail: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [second, setSecond] = useState("");
  const [percentInput, setPercentInput] = useState<string | null>(null);
  const [exceptionRef, setExceptionRef] = useState("");
  const [busy, setBusy] = useState(false);
  if (!config) return null;

  const percent = percentInput ?? config.percentField?.initial ?? "";
  const gate: ModelOpsConfirmGate = {
    reason,
    typedPhrase: config.typedPhrase ?? null,
    typedInput: typed,
    requireSecondApprover: config.requireSecondApprover === true,
    secondApprover: second,
    operatorName,
    operatorEmail,
    percentRequired: config.percentField != null,
    percentInput: percent,
    gateExceptionRequired: config.gateExceptionRequired === true,
    exceptionRefInput: exceptionRef,
  };
  const armed = confirmArmed(gate);
  const blockers = confirmBlockers(gate);
  const danger = config.tone === "danger";
  const percentValue =
    config.percentField != null && !blockers.includes("percent_missing") && !blockers.includes("percent_invalid")
      ? Number(percent.trim())
      : undefined;
  const confirmLabel =
    typeof config.confirmLabel === "function"
      ? config.confirmLabel({ percent: percentValue })
      : config.confirmLabel;

  async function confirm() {
    if (!armed || busy) return;
    setBusy(true);
    try {
      await config!.onConfirm({
        reason: reason.trim(),
        secondApprover: config!.requireSecondApprover ? second.trim() : undefined,
        percent: percentValue,
        exceptionRef: config!.gateExceptionRequired ? exceptionRef.trim() : undefined,
      });
      onClose();
      setReason("");
      setTyped("");
      setSecond("");
      setPercentInput(null);
      setExceptionRef("");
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
        aria-label={config.title}
      >
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
              danger
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-plane-200 bg-plane-50 text-slate-600",
            )}
          >
            {danger ? <ShieldAlert className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold text-ink">{config.title}</h2>
            {config.body ? (
              <p className="mt-1 text-[13px] leading-snug text-slate-500">{config.body}</p>
            ) : null}
          </div>
        </div>

        {config.pins && config.pins.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-2xl border border-plane-100 bg-plane-50/60 px-4 py-2.5">
            {config.pins.map((p) => (
              <span key={p.label} className="text-[11.5px] font-semibold text-slate-500">
                {p.label} <MonoCode>{p.value}</MonoCode>
              </span>
            ))}
          </div>
        ) : null}

        {/* Unmet gates render ABOVE the form (spec 04/08) — never hidden. */}
        {config.gatesBlock ?? null}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-red-700">
              {COPY.destructive.impactHeading}
            </div>
            <ul className="mt-2 space-y-1.5 text-[12.5px] font-semibold leading-snug text-red-800">
              {config.impact.map((line) => (
                <li key={line} className="flex gap-1.5">
                  <span aria-hidden>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-plane-200 bg-plane-50 p-4">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500">
              {COPY.destructive.recoveryHeading}
            </div>
            <ul className="mt-2 space-y-1.5 text-[12.5px] font-semibold leading-snug text-slate-600">
              {config.recovery.map((line) => (
                <li key={line} className="flex gap-1.5">
                  <span aria-hidden>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {config.affected && config.affected.length > 0 ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {config.affected.map((a) => (
              <div key={a.label} className="rounded-xl border border-plane-100 bg-white px-3 py-2">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  {a.label}
                </div>
                <div className="font-heading text-[17px] font-semibold tabular-nums text-ink">
                  {a.value}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {config.percentField ? (
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              {config.percentField.label}
            </span>
            <input
              value={percent}
              onChange={(e) => setPercentInput(e.target.value)}
              inputMode="numeric"
              autoComplete="off"
              readOnly={config.percentField.fixed === true}
              aria-label={config.percentField.label}
              className={cn(
                "w-32 rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[13.5px] font-bold tabular-nums text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20",
                config.percentField.fixed && "bg-plane-50 text-slate-500",
              )}
            />
            {percent.length > 0 && blockers.includes("percent_invalid") ? (
              <span className="mt-1 block text-[11.5px] font-bold text-red-700">
                Whole number between 0 and 100.
              </span>
            ) : null}
          </label>
        ) : null}

        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">
            {COPY.modelOps.reasonLabel(MODEL_OPS_REASON_MIN_CHARS, config.reasonStoredOn)}
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder={
              config.reasonPlaceholder ?? "e.g. INC-341 resolved · post-incident review PIR-341 approved"
            }
            className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>

        {config.requireSecondApprover ? (
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              {COPY.modelOps.secondApproverLabel}
            </span>
            <input
              value={second}
              onChange={(e) => setSecond(e.target.value)}
              autoComplete="off"
              placeholder="operator id or email — not you"
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
            />
            {blockers.includes("second_approver_not_distinct") ? (
              <span className="mt-1 block text-[11.5px] font-bold text-red-700">
                The second approver must be a different operator — the server refuses self-approval.
              </span>
            ) : null}
          </label>
        ) : null}

        {config.gateExceptionRequired ? (
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-bold text-red-700">
              {COPY.modelOps.gateExceptionLabel}
            </span>
            <input
              value={exceptionRef}
              onChange={(e) => setExceptionRef(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder="EX-…"
              className="w-full rounded-xl border border-red-200 px-3.5 py-2.5 font-mono text-[13px] font-bold text-red-700 outline-none focus:border-red-300 focus:ring-[3px] focus:ring-red-200"
            />
            {exceptionRef.length > 0 && blockers.includes("gate_exception_malformed") ? (
              <span className="mt-1 block text-[11.5px] font-bold text-red-700">
                {COPY.modelOps.gateExceptionMalformed}
              </span>
            ) : null}
          </label>
        ) : null}

        {config.typedPhrase ? (
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              Type{" "}
              <code className="font-mono font-extrabold text-red-700">{config.typedPhrase}</code>{" "}
              to arm
            </span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[13.5px] font-bold text-red-700 outline-none focus:border-red-300 focus:ring-[3px] focus:ring-red-200"
            />
            {typed.length > 0 && blockers.includes("typed_phrase_mismatch") ? (
              <span className="mt-1 block text-[11.5px] font-bold text-red-700">
                {COPY.destructive.typedNameMismatch}
              </span>
            ) : null}
          </label>
        ) : null}

        <p className="mt-4 rounded-2xl border border-plane-100 bg-plane-50/60 px-4 py-3 text-[11.5px] font-semibold leading-relaxed text-slate-500">
          {COPY.modelOps.actingAs(operatorName)} {config.authorityLine}{" "}
          {COPY.modelOps.receiptPromise}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-[11.5px] font-semibold text-slate-400">
            {COPY.modelOps.rolesFooter(config.rolesCaption)}
          </span>
          <div className="flex gap-2.5">
            <Button variant="ghost" onClick={onClose}>
              {COPY.destructive.cancel}
            </Button>
            <Button
              variant={danger ? "danger" : "primary"}
              disabled={!armed || busy}
              onClick={confirm}
            >
              {busy ? "Working…" : confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
