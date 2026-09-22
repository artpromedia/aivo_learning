/**
 * Wave E (S11) — the agent's WRITE tools. Bounded effects only:
 *
 *   file_evidence          → append to the tutor_session_evidence ledger.
 *                            An optional mastery signal from the model is
 *                            recorded on that row as a PROPOSAL
 *                            (`proposedMasteryDelta`, status `proposed`,
 *                            hard-clamped to ±0.05) and NOTHING ELSE: it
 *                            never touches the gradebook or any other
 *                            official mastery state. Official movement
 *                            comes only from deterministic grading
 *                            (learning-svc / mastery-svc server-verified
 *                            evidence) or a human decision.
 *   propose_recommendation → file ONE candidate with recommendation-svc
 *                            for parent/teacher approval (type policy,
 *                            PENDING dedupe, and the 14-day cooldown are
 *                            enforced SERVER-side there — this adapter
 *                            also pre-checks the type so a disallowed ask
 *                            never leaves the process).
 *
 * Neither tool mutates live session state, lesson content, the learner
 * profile, or official mastery. Per-session call caps live in the
 * orchestrator.
 *
 * CC-07 follow-up (NEW-TUTOR-AGENT-MODEL-WRITES-GRADEBOOK): the former
 * `applySupplementalMastery` dep — which let the model's delta land in
 * gradebook_entries.mastery_score — is deleted from this tool's write path
 * and from `WriteToolDeps`, so the type system itself guarantees the tool
 * cannot reach the gradebook.
 */
import type { LessonObservation } from "./orchestrator.js";

/** Hard bound for a single model-proposed mastery signal (a PROPOSAL bound;
 *  no writer applies it). Kept under its historical name so the property
 *  test and the tool schema stay in one place. */
export const MAX_SUPPLEMENTAL_MASTERY_DELTA = 0.05;
export const MAX_PROPOSED_MASTERY_DELTA = MAX_SUPPLEMENTAL_MASTERY_DELTA;

/** The only status a model-filed mastery signal can carry: it is a proposal
 *  awaiting deterministic grading or human review — never "applied". */
export const EVIDENCE_PROPOSAL_STATUS = "proposed" as const;
export type EvidenceProposalStatus = typeof EVIDENCE_PROPOSAL_STATUS;

/** Per-session write caps (enforced by the orchestrator via agent_state). */
export const MAX_EVIDENCE_WRITES_PER_SESSION = 5;
export const MAX_PROPOSALS_PER_SESSION = 1;

export const EVIDENCE_KINDS = [
  "observation",
  "strategy_worked",
  "misconception",
  "mastery_signal",
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** Types a tutor may propose — mirror of recommendation-svc
 *  TUTOR_PROPOSABLE_TYPES (enforced again server-side). */
export const TUTOR_PROPOSABLE_TYPES = [
  "tutor_strategy_change",
  "preferred_surface_change",
  "self_regulation_support_add",
] as const;

export function clampMasteryDelta(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-MAX_SUPPLEMENTAL_MASTERY_DELTA, Math.min(MAX_SUPPLEMENTAL_MASTERY_DELTA, n));
}

export interface EvidenceRowInput {
  tenantId: string;
  sessionId: string;
  learnerId: string;
  skillId: string | null;
  kind: EvidenceKind;
  note: string;
  /** The model's PROPOSED mastery delta (clamped to ±0.05). Evidence only:
   *  recorded for the care team / deterministic grading; never applied. */
  proposedMasteryDelta: number;
  /** Always `proposed` — there is no path from this tool to "applied". */
  status: EvidenceProposalStatus;
  /** C05: the server-issued identity of the filing call. The writer inserts
   *  ON CONFLICT (effect_key) DO NOTHING, so a re-run of the same identity
   *  (crash + retry, duplicate delivery) never files a second row. */
  effectKey: string;
  /** C05 (fix round 3): the effect transaction handle (a drizzle `tx`).
   *  The writer MUST insert through it: the row then commits together with
   *  the fenced ledger completion and rolls back when the decision claim
   *  was lost — a refused turn leaves no durable row. `null` in harnesses. */
  effectTx: unknown;
}

export interface ProposeRecommendationInput {
  tenantId: string;
  learnerId: string;
  tutorKey: string;
  sessionId: string;
  type: string;
  title: string;
  parentSummary: string;
  proposedValue: unknown;
  confidence?: number;
  evidenceSummary?: string;
  /** C05: the call's effect identity; the adapter sends it as the
   *  recommendation-svc idempotency key so a re-run proposes once. */
  effectKey: string;
}

export interface WriteToolDeps {
  /** Append the evidence ledger row (the proposal rides on it). This is the
   *  ONLY persistence the file_evidence tool can reach. */
  insertEvidence(row: EvidenceRowInput): Promise<void>;
  /** POST recommendation-svc /api/recommendations/propose. Should THROW
   *  on transport trouble (an Error carrying `status` when the service
   *  answered with a non-policy status, so a definitive refusal is not
   *  mistaken for an unknown outcome); policy refusals (403/409/429)
   *  should resolve with { rejected } so the model learns the rule. */
  proposeRecommendation(
    input: ProposeRecommendationInput,
  ): Promise<{
    id?: string;
    rejected?: string;
    detail?: string;
    /** 409 duplicate_pending: the PENDING record the service named. */
    existingId?: string;
    /** The service answered a repeated idempotency key with the record it
     *  already holds (no second proposal was created). */
    idempotentReplay?: boolean;
  }>;
}

export interface WriteToolContext {
  tenantId: string;
  sessionId: string;
  learnerId: string;
  tutorKey: string;
  observation: LessonObservation;
  /** C05: the server-issued identity of THIS call (orchestrator.runEffect):
   *  bound to tenant, learner, authorized attempt, receipt, call position
   *  and tool. Rides onto the evidence row / the proposal request. */
  effectKey: string;
  /** C05 (fix round 3): the effect transaction handle for the evidence
   *  row (see EvidenceRowInput.effectTx); `null` for the proposal. */
  effectTx: unknown;
}

export const WRITE_TOOL_SCHEMAS: Record<
  string,
  { description: string; parameters: Record<string, unknown> }
> = {
  file_evidence: {
    description:
      "Record a noteworthy observation in the learner's evidence ledger (visible to the care team). Optionally attach a SMALL mastery-signal PROPOSAL (clamped to ±0.05); it is recorded as evidence for deterministic grading / human review and never changes the learner's mastery by itself.",
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: [...EVIDENCE_KINDS] },
        note: { type: "string", description: "3–400 chars, plain language, no PII." },
        skill_id: { type: "string", description: "Defaults to the current item's skill." },
        mastery_delta: {
          type: "number",
          description:
            "Proposed mastery signal in [-0.05, 0.05]; omit for none. A proposal, never an applied change.",
        },
      },
      required: ["kind", "note"],
      additionalProperties: false,
    },
  },
  propose_recommendation: {
    description:
      "Propose ONE profile recommendation for parent/teacher approval (instructional types only). Server enforces dedupe and a 14-day per-type cooldown.",
    parameters: {
      type: "object",
      properties: {
        type: { type: "string", enum: [...TUTOR_PROPOSABLE_TYPES] },
        title: { type: "string", description: "≥8 chars." },
        parent_summary: {
          type: "string",
          description: "≥20 chars — what the parent reads to decide.",
        },
        proposed_value: {
          description: "The structured change being proposed (object or string).",
        },
        confidence: { type: "number", minimum: 0, maximum: 1 },
        evidence_summary: { type: "string" },
      },
      required: ["type", "title", "parent_summary", "proposed_value"],
      additionalProperties: false,
    },
  },
};

export const WRITE_TOOL_NAMES = ["file_evidence", "propose_recommendation"] as const;

/** Statuses recommendation-svc can only answer BEFORE its handler files
 *  anything (auth, routing, request validation): a proposal refused with
 *  one of these never landed, so the failure is definitive — the identity
 *  is settled and released like a validation error, not kept as an
 *  ambiguity that reserves the session's proposal slot (fix round 6,
 *  verify-5 note). Every other throw — a timeout, a dropped connection,
 *  a 5xx after a possible commit — stays ambiguous. */
const DEFINITIVE_PROPOSE_STATUSES = new Set([400, 401, 404, 405]);
function isDefinitiveProposeFailure(err: unknown): boolean {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === "number" && DEFINITIVE_PROPOSE_STATUSES.has(status);
}

export async function executeWriteTool(
  name: string,
  args: Record<string, unknown>,
  ctx: WriteToolContext,
  deps: WriteToolDeps,
): Promise<Record<string, unknown>> {
  try {
    switch (name) {
      case "file_evidence": {
        const kind = String(args.kind ?? "");
        if (!EVIDENCE_KINDS.includes(kind as EvidenceKind)) {
          return { error: `kind must be one of ${EVIDENCE_KINDS.join(", ")}` };
        }
        const note = typeof args.note === "string" ? args.note.trim() : "";
        if (note.length < 3) return { error: "note is required (3–400 chars)" };
        const skillId =
          (typeof args.skill_id === "string" && args.skill_id.trim()) ||
          ctx.observation.skillId ||
          null;
        const requested = args.mastery_delta;
        const delta = clampMasteryDelta(requested);
        // The proposal rides on the ledger row and STOPS there. No branch
        // below reaches the gradebook (WriteToolDeps has no such dep).
        await deps.insertEvidence({
          tenantId: ctx.tenantId,
          sessionId: ctx.sessionId,
          learnerId: ctx.learnerId,
          skillId,
          kind: kind as EvidenceKind,
          note: note.slice(0, 400),
          proposedMasteryDelta: delta,
          status: EVIDENCE_PROPOSAL_STATUS,
          effectKey: ctx.effectKey,
          effectTx: ctx.effectTx,
        });
        const clampedNote =
          requested !== undefined && Number(requested) !== delta
            ? ` (requested ${String(requested)} was clamped to ${delta})`
            : "";
        return {
          filed: true,
          kind,
          skill_id: skillId,
          proposed_mastery_delta: delta,
          status: EVIDENCE_PROPOSAL_STATUS,
          // Explicit for the model AND for readers of the trace: nothing was
          // applied; official mastery moves only through deterministic
          // grading or a human decision.
          applied_mastery_delta: 0,
          note: `evidence recorded${clampedNote}; mastery signal filed as a proposal (not applied)`,
        };
      }
      case "propose_recommendation": {
        const type = String(args.type ?? "");
        if (!(TUTOR_PROPOSABLE_TYPES as readonly string[]).includes(type)) {
          return {
            error: `type "${type}" is not tutor-proposable; allowed: ${TUTOR_PROPOSABLE_TYPES.join(", ")}`,
          };
        }
        const title = typeof args.title === "string" ? args.title.trim() : "";
        const parentSummary =
          typeof args.parent_summary === "string" ? args.parent_summary.trim() : "";
        if (title.length < 8 || parentSummary.length < 20) {
          return { error: "title (≥8 chars) and parent_summary (≥20 chars) are required" };
        }
        if (args.proposed_value === undefined || args.proposed_value === null) {
          return { error: "proposed_value is required" };
        }
        const result = await deps.proposeRecommendation({
          tenantId: ctx.tenantId,
          learnerId: ctx.learnerId,
          tutorKey: ctx.tutorKey,
          sessionId: ctx.sessionId,
          type,
          title: title.slice(0, 160),
          parentSummary: parentSummary.slice(0, 600),
          proposedValue: args.proposed_value,
          confidence:
            typeof args.confidence === "number" && args.confidence >= 0 && args.confidence <= 1
              ? args.confidence
              : undefined,
          evidenceSummary:
            typeof args.evidence_summary === "string"
              ? args.evidence_summary.slice(0, 400)
              : undefined,
          effectKey: ctx.effectKey,
        });
        if (result.rejected) {
          return {
            proposed: false,
            rejected: result.rejected,
            detail: result.detail ?? "",
            // The pending record a `duplicate_pending` refusal names. It is
            // NEVER credited to this effect (fix round 7): the service
            // replays a key it filed BEFORE its pending rule, so a refusal
            // to this key names another proposal's record. The model sees
            // the refusal as-is and nothing is counted.
            ...(result.existingId ? { existing_id: result.existingId } : {}),
          };
        }
        return {
          proposed: true,
          recommendation_id: result.id ?? null,
          status: "PENDING",
          ...(result.idempotentReplay ? { idempotent_replay: true } : {}),
        };
      }
      default:
        return { error: `unknown write tool "${name}"` };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (name === "propose_recommendation" && !isDefinitiveProposeFailure(err)) {
      // C05 (fix round 5): the proposal adapter THREW — a timeout, a
      // connection error, a non-policy status the service could have
      // answered after committing (5xx) — so whether recommendation-svc
      // committed the proposal is unknown (it may have landed and answered
      // after our abort). `transport: true` tells the orchestrator to keep
      // this call's identity: the model's re-request re-sends the SAME
      // idempotency key and the service replays the record it holds (or
      // creates it once); the cap fence reserves the slot meanwhile.
      return {
        error: message,
        transport: true,
        note: "outcome unknown (the service did not confirm in time); if you still want this proposal, request it again exactly once — the same identity never files twice",
      };
    }
    return { error: message };
  }
}
