"use client";

import * as React from "react";
import { MessageCircleQuestion } from "lucide-react";
import type { AgentTurnResponse } from "@aivo/iep-contracts";
import { createAgentSession, createAgentTurn, onCanonicalAccessDenied } from "@/lib/api/iepCanonical";
import {
  isAccessRevokedError,
  isServiceUnavailableError,
  isSessionExpiredError,
} from "@/components/family-iep/home/familyHomeState";
import { AgentResponseCard, type AgentPendingPhase } from "./AgentResponseCard";

/**
 * "Ask about this plan" — the family entry point into the governed Agent
 * (03-agent-spec.md family-agent rules: plain language, proposals marked
 * not-decided, never legal advice, never pressures toward consent). This
 * embeds the SAME turn contract the staff workspace uses; the audience is
 * resolved server-side from the caller's verified guardian relationship
 * (deriveAgentAudience), never chosen by this component.
 */
export function FamilyAskAgent({ learnerId, baseVersionId }: { learnerId: string; baseVersionId: string | null }) {
  const [open, setOpen] = React.useState(false);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [pendingPhase, setPendingPhase] = React.useState<AgentPendingPhase | null>(null);
  const [response, setResponse] = React.useState<AgentTurnResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const learnerRef = React.useRef(learnerId);
  const inFlightRef = React.useRef(false);

  // Immediately clear all conversation state on learner switch so another
  // child's session, question, or response can never bleed across learners.
  React.useEffect(() => {
    learnerRef.current = learnerId;
    inFlightRef.current = false;
    setSessionId(null);
    setResponse(null);
    setText("");
    setError(null);
    setPendingPhase(null);
  }, [learnerId]);

  React.useEffect(() => {
    if (typeof onCanonicalAccessDenied !== "function") return;
    return onCanonicalAccessDenied((ev) => {
      if (ev.status === 403) {
        inFlightRef.current = false;
        setSessionId(null);
        setResponse(null);
        setText("");
        setPendingPhase(null);
        setError("You no longer have permission to ask about this learner's IEP.");
      }
    });
  }, []);

  async function ensureSession(activeLearnerId: string): Promise<string | null> {
    if (sessionId) return sessionId;
    const created = await createAgentSession(activeLearnerId, { mode: "parent_explanation" });
    if (learnerRef.current !== activeLearnerId) return null;
    if (created.status !== "success" || !created.data) {
      if (isAccessRevokedError(created.error)) {
        setSessionId(null);
        setResponse(null);
        setText("");
        setError("You do not have permission to ask about this learner's IEP.");
      } else if (isSessionExpiredError(created.error)) {
        setError("Your session has expired. Please sign in again to continue.");
      } else if (isServiceUnavailableError(created.error)) {
        setError("The IEP service is temporarily unavailable. Your question was kept — please try again.");
      } else {
        setError(created.error?.message ?? "Could not start a conversation with the agent.");
      }
      return null;
    }
    setSessionId(created.data.id);
    return created.data.id;
  }

  async function send() {
    const input = text.trim();
    if (!input || pendingPhase || inFlightRef.current) return;
    if (!baseVersionId) {
      setError("The agent needs an active plan version to answer from, and this plan doesn't have one yet.");
      return;
    }
    const activeLearnerId = learnerId;
    inFlightRef.current = true;
    setError(null);
    setPendingPhase("preparing");
    try {
      const sid = await ensureSession(activeLearnerId);
      if (!sid || learnerRef.current !== activeLearnerId) {
        return;
      }
      setPendingPhase("retrieving_evidence");
      const result = await createAgentTurn(sid, {
        input,
        requestKey: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}`,
        baseVersionId,
        mode: "parent_explanation",
      });
      if (learnerRef.current !== activeLearnerId) return;
      if (result.status === "success" && result.data) {
        setResponse(result.data);
        // Clear the draft question ONLY after the turn succeeds so a failed turn never discards input.
        setText("");
      } else if (isAccessRevokedError(result.error)) {
        setSessionId(null);
        setResponse(null);
        setText("");
        setError("You do not have permission to ask about this learner's IEP.");
      } else if (isSessionExpiredError(result.error)) {
        setError("Your session has expired. Please sign in again to continue.");
      } else if (isServiceUnavailableError(result.error)) {
        setError("The IEP service is temporarily unavailable. Your question was kept — please try again.");
      } else {
        setError(result.error?.message ?? "The agent could not answer that right now.");
      }
    } finally {
      inFlightRef.current = false;
      if (learnerRef.current === activeLearnerId) {
        setPendingPhase(null);
      }
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        onClick={() => setOpen(true)}
      >
        <MessageCircleQuestion className="size-4" aria-hidden /> Ask about this plan
      </button>
    );
  }

  return (
    <div className="rounded-md border border-subtle bg-card p-5">
      <h2 className="text-lg font-bold text-ink">Ask about this plan</h2>
      <p className="mt-1 text-xs text-muted">
        The agent explains what&apos;s in the plan in plain language. It never decides anything on its own
        — the IEP team decides, and it will never pressure you toward a consent decision.
      </p>
      <textarea
        aria-label="Your question"
        className="mt-2 w-full rounded-md border border-default bg-surface p-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={!!pendingPhase}
        placeholder="e.g. What does 'supported' mean for the reading goal?"
      />
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-bold text-error">
          {error}
        </p>
      )}
      <button
        type="button"
        className="mt-2 inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        onClick={() => void send()}
        disabled={!text.trim() || !!pendingPhase}
      >
        Send
      </button>

      {(pendingPhase || response) && (
        <div className="mt-3">
          <AgentResponseCard
            audienceLabel="Parent / guardian"
            baseVersionLabel={baseVersionId ? "current active version" : "unavailable"}
            dataAsOf={response?.envelope.dataFreshAsOf ?? null}
            agentAvailable={!response?.deterministicFallback}
            pendingPhase={pendingPhase}
            response={response}
            // Family-facing: internal retrieval receipts stay in staff/admin
            // diagnostics — the only product identity shown to families is
            // the public name below (fidelity check 9).
            internalProvenance={false}
          />
          <p className="mt-2 text-xs text-muted">Powered by the Aivo Adaptive Learning Engine</p>
        </div>
      )}
    </div>
  );
}
