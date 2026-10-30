import * as React from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import type { AgentTurnResponse, EvidenceRef, ProvenanceLabel } from "@aivo/iep-contracts";
import { ProvenancePill } from "./ProvenancePill";
import { Pill } from "./Pill";
import { AGENT_STATE_META, CONFLICTING_META, MISSING_META } from "./tokens";
import { Skeleton } from "@/components/states/Skeleton";

export type AgentPendingPhase = "preparing" | "retrieving_evidence";

export type ArtifactActionKind = "draft" | "task" | "recommendation";

/**
 * Local save lifecycle for one typed artifact action (RT D2 screen 2).
 * "pending" is purely client-side — the server has no pending state and a
 * stable entity id exists ONLY after the transactional commit, so an entity
 * link renders exclusively in the "committed" phase.
 */
export type ArtifactSavePhase =
  | { phase: "pending" }
  | { phase: "committed"; entityId: string; href: string; created: boolean }
  | { phase: "conflict"; activeVersionId: string | null }
  | { phase: "error"; message: string; retryable: boolean };

export type ArtifactSaveStates = Partial<Record<ArtifactActionKind, ArtifactSavePhase>>;

const SAVE_NOUN: Record<ArtifactActionKind, string> = {
  draft: "draft",
  task: "task",
  recommendation: "recommendation",
};

/**
 * Mandatory verbatim citation caveat (IMPLEMENTATION-MAP fidelity check 2):
 * a valid citation icon never implies the assertion is correct.
 */
export const CITATION_CAVEAT =
  "A citation shows where a statement came from — open the source to confirm it supports the claim. A valid link is not proof the assertion is correct.";

export interface AgentResponseCardProps {
  audienceLabel: string;
  baseVersionLabel: string;
  dataAsOf: string | null;
  agentAvailable: boolean;
  /** Set while the turn request is in flight; the response below is the PREVIOUS turn, if any. */
  pendingPhase?: AgentPendingPhase | null;
  response: AgentTurnResponse | null;
  /** True when the active version changed since this response's base — blocks actions regardless of response.state. */
  staleBase?: boolean;
  onOpenCitation?: (cite: EvidenceRef, label: ProvenanceLabel) => void;
  onSaveDraft?: () => void;
  onCreateTask?: () => void;
  onSubmitRecommendation?: () => void;
  busyAction?: "save_draft" | "create_task" | "submit_recommendation" | null;
  /** Per-kind typed-save lifecycle — pending / committed(+link) / conflict / error. */
  saveStates?: ArtifactSaveStates;
  /** Safe refresh after a `stale_base_version` conflict — preserves edits, never overwrites silently. */
  onRefreshConflict?: () => void;
  /**
   * False on family/learner surfaces: hides the internal evidence-retrieval
   * receipt checklist (internal provenance stays staff/admin-facing; the
   * only family-facing product identity is "Aivo Adaptive Learning Engine").
   */
  internalProvenance?: boolean;
  className?: string;
}

/** e.g. "case_manager" -> "Case Manager" — used to fill audienceLabel once a turn's envelope names it. */
export function humanizeAudience(audience: string): string {
  return audience.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function saveAnnouncement(states: ArtifactSaveStates | undefined): string {
  if (!states) return "";
  const parts: string[] = [];
  for (const kind of ["draft", "task", "recommendation"] as const) {
    const s = states[kind];
    if (!s) continue;
    if (s.phase === "pending") parts.push(`Saving ${SAVE_NOUN[kind]}…`);
    else if (s.phase === "committed") parts.push(`${SAVE_NOUN[kind]} saved.`);
    else if (s.phase === "conflict") parts.push(`The plan changed while you worked — the ${SAVE_NOUN[kind]} was not saved. Your edits are kept.`);
    else parts.push(`Could not save the ${SAVE_NOUN[kind]}: ${s.message}`);
  }
  return parts.join(" ");
}

/**
 * Renders one AgentTurnResponse (03-agent-spec.md response contract) plus
 * the surrounding response header every turn carries: audience, base
 * version, data-as-of, agent availability. Live-region announcements fire
 * once per state change (no token-by-token narration); skeletons are
 * `aria-hidden`.
 */
export function AgentResponseCard({
  audienceLabel,
  baseVersionLabel,
  dataAsOf,
  agentAvailable,
  pendingPhase,
  response,
  staleBase,
  onOpenCitation,
  onSaveDraft,
  onCreateTask,
  onSubmitRecommendation,
  busyAction,
  saveStates,
  onRefreshConflict,
  internalProvenance = true,
  className,
}: AgentResponseCardProps) {
  const stale = !!staleBase || response?.state === "stale_base_version";
  const liveText = pendingPhase
    ? pendingPhase === "preparing"
      ? "Preparing your request."
      : "Retrieving evidence."
    : response
      ? `Response ready: ${AGENT_STATE_META[response.state]?.label ?? response.state}.`
      : "";
  const saveLive = saveAnnouncement(saveStates);

  return (
    <section className={cn("flex flex-col gap-3", className)} aria-label="Agent response">
      {/* Response header — mandatory on every turn (03-agent-spec.md). */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-input border border-default bg-surface px-3.5 py-2.5 text-[12px] font-bold text-muted">
        <span>
          Audience: <span className="text-ink-2">{audienceLabel}</span>
        </span>
        <span>
          Base version: <span className="text-ink-2">{baseVersionLabel}</span>
        </span>
        <span>
          Data as of: <span className="text-ink-2">{dataAsOf ?? "unavailable"}</span>
        </span>
        <span className="ml-auto">
          <Pill visual={agentAvailable ? { glyph: "●", label: "Agent available", text: "#047857", bg: "#ECFDF5" } : { glyph: "▤", label: "Agent unavailable — deterministic mode", text: "#475569", bg: "#F1F5F9" }} />
        </span>
      </div>

      {/* Live region: announced once per state change, never token-by-token. */}
      <div aria-live="polite" className="sr-only">
        {liveText}
      </div>
      {/* Save lifecycle announcements — role=status, polite. */}
      <div role="status" aria-live="polite" className="sr-only">
        {saveLive}
      </div>

      {stale && (
        <div role="alert" className="rounded-input border border-[#B45309]/40 bg-[#FEF7E6] px-3.5 py-3 text-[13px] font-bold text-[#B45309]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            The active IEP version changed since this response was drafted. Actions are disabled until
            this thread is rebased against the current version.
          </div>
        </div>
      )}

      {pendingPhase && (
        <div role="status" aria-hidden className="rounded-input border border-default bg-card p-4">
          <Skeleton className="mb-2.5 w-[70%]" />
          <Skeleton className="mb-2.5 w-[92%]" />
          <Skeleton className="w-[55%]" />
          <p className="mt-3 text-[12.5px] font-bold text-muted">
            {pendingPhase === "preparing" ? "Preparing your request…" : "Retrieving evidence…"}
          </p>
        </div>
      )}

      {!pendingPhase && response && (
        <ResolvedResponse
          response={response}
          stale={stale}
          onOpenCitation={onOpenCitation}
          onSaveDraft={onSaveDraft}
          onCreateTask={onCreateTask}
          onSubmitRecommendation={onSubmitRecommendation}
          busyAction={busyAction}
          saveStates={saveStates}
          onRefreshConflict={onRefreshConflict}
          internalProvenance={internalProvenance}
        />
      )}
    </section>
  );
}

function ToolReceiptChecklist({ response }: { response: AgentTurnResponse }) {
  if (response.toolReceipts.length === 0) return null;
  return (
    <div className="rounded-input border border-default bg-slate-900 p-3.5">
      <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-white/70">Evidence retrieval</h3>
      <ul className="mt-1.5 space-y-1">
        {response.toolReceipts.map((r, i) => (
          <li key={`${r.tool}-${i}`} className="flex items-center justify-between gap-3 text-[12.5px] font-semibold" style={{ color: "rgba(255,255,255,.82)" }}>
            <span className="font-mono text-violet-300">{r.tool}</span>
            <span>
              {r.status === "ok" ? "✓ ok" : r.status === "empty" ? "◌ empty" : `⚠ ${r.status}${r.statusCode ? ` (${r.statusCode})` : ""}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RefusalPanel({ refusal }: { refusal: NonNullable<AgentTurnResponse["refusal"]> }) {
  return (
    <div role="alert" className="rounded-input border border-[#B91C1C]/40 bg-[#FEECEB] p-3.5 text-[#B91C1C]">
      <div className="flex items-center gap-2 text-[13px] font-extrabold">
        <ShieldAlert className="size-4 shrink-0" aria-hidden />
        Policy refusal — {refusal.code}
      </div>
      <p className="mt-1.5 text-[13px] font-semibold">{refusal.message}</p>
      <p className="mt-1.5 text-[12.5px] font-bold">Decided by: {refusal.decidingBody}</p>
      <p className="mt-1 text-[12.5px] font-bold">Legitimate path: {refusal.legitimatePath}</p>
    </div>
  );
}

function ProposalPanel({ proposal }: { proposal: NonNullable<AgentTurnResponse["proposal"]> }) {
  return (
    <div className="rounded-input border border-violet-200 bg-brand-wash p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13.5px] font-extrabold text-violet-600">{proposal.title}</h3>
        <Pill visual={{ glyph: "✦", label: proposal.materiality === "material" ? "Material" : "Minor", text: "#7C3AED", bg: "#FFFFFF" }} />
      </div>
      <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted">Current</dt>
          <dd className="text-[13px] font-semibold text-ink line-through decoration-2">{proposal.current}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted">Proposed</dt>
          <dd className="text-[13px] font-bold text-ink">{proposal.proposed}</dd>
        </div>
      </dl>
      <p className="mt-2 text-[12.5px] text-ink-2">{proposal.impact}</p>
      {proposal.reasonCodes.length > 0 && (
        <p className="mt-1.5 text-[11.5px] font-mono text-muted">{proposal.reasonCodes.join(" · ")}</p>
      )}
      <p className="mt-1.5 text-[11.5px] font-bold text-violet-600">Nothing is applied — this is a proposal for the team to decide.</p>
    </div>
  );
}

/**
 * One typed-save lifecycle panel. The entity link renders ONLY in the
 * committed phase — `SaveResult.committed` is the only shape that carries
 * `entityId` + `href` (hard-fail fidelity check 3).
 */
function SaveResultPanel({
  kind,
  state,
  onRefreshConflict,
}: {
  kind: ArtifactActionKind;
  state: ArtifactSavePhase;
  onRefreshConflict?: () => void;
}) {
  const noun = SAVE_NOUN[kind];
  if (state.phase === "pending") {
    return (
      <div className="rounded-input border border-default bg-surface px-3.5 py-2.5 text-[12.5px] font-bold text-ink-2">
        Saving {noun}… No entity link yet — nothing has committed, so nothing is claimed.
      </div>
    );
  }
  if (state.phase === "committed") {
    return (
      <div role="status" className="rounded-input border border-[#047857]/30 bg-[#ECFDF5] px-3.5 py-2.5">
        <p className="text-[13px] font-extrabold text-[#065F46]">
          <span aria-hidden>✓</span> {noun[0]!.toUpperCase() + noun.slice(1)} saved.
        </p>
        <a href={state.href} className="mt-0.5 inline-flex min-h-[44px] items-center text-[13px] font-extrabold text-[#047857] underline underline-offset-2">
          View saved {noun} →
        </a>
        {!state.created && (
          <p className="mt-0.5 text-[12px] font-semibold text-[#065F46]">
            Already saved — this retry returned the same committed {noun}, not a duplicate.
          </p>
        )}
      </div>
    );
  }
  if (state.phase === "conflict") {
    return (
      <div role="alert" className="rounded-input border border-[#F5D48E] bg-[#FFFBF2] px-3.5 py-3">
        <p className="text-[13px] font-extrabold text-[#92600A]">
          <span aria-hidden>⚡</span> The plan changed while you worked
        </p>
        <p className="mt-1 text-[12.5px] font-semibold text-[#92600A]">
          {state.activeVersionId
            ? `A newer version (${state.activeVersionId.slice(0, 8)}…) became active after this response was drafted.`
            : "A newer version became active after this response was drafted."}{" "}
          Your edits are kept — nothing will be overwritten silently.
        </p>
        {onRefreshConflict && (
          <button
            type="button"
            className="mt-2 min-h-[44px] rounded-input px-4 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
            style={{ backgroundColor: "#B45309" }}
            onClick={onRefreshConflict}
          >
            Refresh with the current version
          </button>
        )}
      </div>
    );
  }
  return (
    <div role="alert" className="rounded-input border border-[#B91C1C]/40 bg-[#FEECEB] px-3.5 py-2.5 text-[12.5px] font-bold text-[#B91C1C]">
      Could not save the {noun}: {state.message}
      {state.retryable && " Nothing was committed — retrying reuses the same request key, so no duplicate can be created."}
    </div>
  );
}

function ResolvedResponse({
  response,
  stale,
  onOpenCitation,
  onSaveDraft,
  onCreateTask,
  onSubmitRecommendation,
  busyAction,
  saveStates,
  onRefreshConflict,
  internalProvenance,
}: {
  response: AgentTurnResponse;
  stale: boolean;
  onOpenCitation?: (cite: EvidenceRef, label: ProvenanceLabel) => void;
  onSaveDraft?: () => void;
  onCreateTask?: () => void;
  onSubmitRecommendation?: () => void;
  busyAction?: "save_draft" | "create_task" | "submit_recommendation" | null;
  saveStates?: ArtifactSaveStates;
  onRefreshConflict?: () => void;
  internalProvenance: boolean;
}) {
  const stateMeta = AGENT_STATE_META[response.state] ?? AGENT_STATE_META.done;
  const showSaveDraft = response.state === "done" || response.state === "deterministic_fallback" || response.state === "model_unavailable";
  const showCreateTask = showSaveDraft || response.state === "insufficient_evidence";
  const showSubmitRecommendation = (response.state === "done") && !!response.proposal;
  const anyPending = !!saveStates && Object.values(saveStates).some((s) => s?.phase === "pending");
  const actionsDisabled = stale || anyPending;
  const anyCites = response.answer.some((seg) => seg.cites.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <Pill visual={stateMeta} />

      {response.deterministicFallback && (
        <div role="note" className="rounded-input border border-default bg-surface px-3.5 py-2.5 text-[12.5px] font-extrabold text-ink-2">
          ▤ Template from structured data — no AI generation for this response. Records summary only.
        </div>
      )}

      {internalProvenance && <ToolReceiptChecklist response={response} />}

      {response.refusal && <RefusalPanel refusal={response.refusal} />}

      {response.answer.length > 0 && (
        <div className="rounded-input border border-default bg-card p-3.5">
          <ul className="space-y-3">
            {response.answer.map((seg, i) => (
              <li key={i}>
                <p className="text-[13.5px] leading-relaxed text-ink">{seg.text}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <ProvenancePill label={seg.label} citeCount={seg.cites.length} material={seg.material} />
                  {seg.cites.map((c, ci) => (
                    <button
                      key={ci}
                      type="button"
                      className="min-h-[32px] rounded-pill border border-default px-2.5 py-0.5 text-[11px] font-extrabold text-muted hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
                      aria-label={`Open citation ${c.evidenceId}: ${c.kind}`}
                      onClick={() => onOpenCitation?.(c, seg.label)}
                    >
                      {c.kind.replace(/_/g, " ")}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {anyCites && (
            <p className="mt-3 border-t border-default pt-2.5 text-[12px] leading-relaxed text-muted">
              {CITATION_CAVEAT}
            </p>
          )}
        </div>
      )}

      {response.sufficiency && (
        <p className="text-[12.5px] font-semibold text-muted">{response.sufficiency}</p>
      )}

      {response.missing.length > 0 && (
        <div role="note" className="rounded-input border p-3" style={{ borderColor: `${MISSING_META.text}40`, backgroundColor: MISSING_META.bg }}>
          <h3 className="flex items-center gap-1.5 text-[12.5px] font-extrabold" style={{ color: MISSING_META.text }}>
            <span aria-hidden>{MISSING_META.glyph}</span> Missing evidence
          </h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] font-semibold" style={{ color: MISSING_META.text }}>
            {response.missing.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {response.conflicts.length > 0 && (
        <div role="note" className="rounded-input border p-3" style={{ borderColor: `${CONFLICTING_META.text}40`, backgroundColor: CONFLICTING_META.bg }}>
          <h3 className="flex items-center gap-1.5 text-[12.5px] font-extrabold" style={{ color: CONFLICTING_META.text }}>
            <span aria-hidden>{CONFLICTING_META.glyph}</span> Conflicting evidence — the team resolves this, never averaged automatically
          </h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] font-semibold" style={{ color: CONFLICTING_META.text }}>
            {response.conflicts.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {response.proposal && <ProposalPanel proposal={response.proposal} />}

      {response.state === "recommendation_submitted" && response.createdArtifacts.length > 0 && (
        <div role="status" className="rounded-input border border-default bg-surface px-3.5 py-2.5 text-[12.5px] font-bold text-ink-2">
          Submitted for team review. Nothing has been applied to the record — the IEP team decides.
        </div>
      )}

      {saveStates &&
        (Object.entries(saveStates) as [ArtifactActionKind, ArtifactSavePhase][]).map(([kind, state]) =>
          state ? <SaveResultPanel key={kind} kind={kind} state={state} onRefreshConflict={onRefreshConflict} /> : null,
        )}

      {(showSaveDraft || showCreateTask || showSubmitRecommendation) && (
        <div className="flex flex-wrap gap-2 pt-1">
          {showSaveDraft && (
            <button
              type="button"
              className="min-h-[44px] rounded-input border border-default px-3.5 py-2 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
              disabled={actionsDisabled || busyAction === "save_draft"}
              onClick={onSaveDraft}
            >
              {saveStates?.draft?.phase === "pending" ? "Saving draft…" : "Save draft"}
            </button>
          )}
          {showCreateTask && (
            <button
              type="button"
              className="min-h-[44px] rounded-input border border-default px-3.5 py-2 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
              disabled={actionsDisabled || busyAction === "create_task"}
              onClick={onCreateTask}
            >
              {saveStates?.task?.phase === "pending"
                ? "Creating task…"
                : response.state === "insufficient_evidence"
                  ? "Request evidence (creates a task)"
                  : "Create task"}
            </button>
          )}
          {showSubmitRecommendation && (
            <button
              type="button"
              className="min-h-[44px] rounded-input px-3.5 py-2 text-[12.5px] font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
              style={{ backgroundColor: "var(--brand-600)" }}
              disabled={actionsDisabled || busyAction === "submit_recommendation"}
              onClick={onSubmitRecommendation}
            >
              {saveStates?.recommendation?.phase === "pending" ? "Submitting…" : "Submit recommendation"}
            </button>
          )}
          <p className="w-full text-[12px] text-muted">
            Drafts and recommendations never change the active IEP by themselves.
          </p>
        </div>
      )}
    </div>
  );
}
