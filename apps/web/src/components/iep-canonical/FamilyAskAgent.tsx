"use client";

import * as React from "react";
import { MessageCircleQuestion } from "lucide-react";
import type { AgentTurnResponse } from "@aivo/iep-contracts";
import { createAgentSession, createAgentTurn } from "@/lib/api/iepCanonical";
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

  async function ensureSession(): Promise<string | null> {
    if (sessionId) return sessionId;
    const created = await createAgentSession(learnerId, { mode: "parent_explanation" });
    if (created.status !== "success" || !created.data) {
      setError(created.error?.message ?? "Could not start a conversation with the agent.");
      return null;
    }
    setSessionId(created.data.id);
    return created.data.id;
  }

  async function send() {
    const input = text.trim();
    if (!input || pendingPhase) return;
    if (!baseVersionId) {
      setError("The agent needs an active plan version to answer from, and this plan doesn't have one yet.");
      return;
    }
    setError(null);
    setText("");
    setPendingPhase("preparing");
    const sid = await ensureSession();
    if (!sid) {
      setPendingPhase(null);
      return;
    }
    setPendingPhase("retrieving_evidence");
    const result = await createAgentTurn(sid, {
      input,
      requestKey: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}`,
      baseVersionId,
      mode: "parent_explanation",
    });
    setPendingPhase(null);
    if (result.status === "success" && result.data) {
      setResponse(result.data);
    } else {
      setError(result.error?.message ?? "The agent could not answer that right now.");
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
        className="inline-flex items-center gap-1.5 rounded-input px-3.5 py-2 text-[12.5px] font-extrabold text-white"
        style={{ backgroundColor: "var(--brand-600)" }}
        onClick={() => setOpen(true)}
      >
        <MessageCircleQuestion className="size-4" aria-hidden /> Ask about this plan
      </button>
    );
  }

  return (
    <div className="rounded-input border border-default bg-card p-3.5">
      <h2 className="text-[13.5px] font-extrabold text-ink">Ask about this plan</h2>
      <p className="mt-1 text-[12px] text-muted">
        The agent explains what&apos;s in the plan in plain language. It never decides anything on its own
        — the IEP team decides, and it will never pressure you toward a consent decision.
      </p>
      <textarea
        aria-label="Your question"
        className="mt-2 w-full rounded-input border border-default bg-surface p-2 text-[13px]"
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={!!pendingPhase}
        placeholder="e.g. What does 'supported' mean for the reading goal?"
      />
      {error && (
        <p role="alert" className="mt-1.5 text-[12px] font-bold text-error">
          {error}
        </p>
      )}
      <button
        type="button"
        className="mt-1.5 rounded-input px-3 py-1.5 text-[12px] font-extrabold text-white disabled:opacity-60"
        style={{ backgroundColor: "var(--brand-600)" }}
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
          <p className="mt-2 text-[11.5px] text-muted">Powered by the Aivo Adaptive Learning Engine</p>
        </div>
      )}
    </div>
  );
}
