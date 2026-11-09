/**
 * The governed AIVO IEP Agent wire contracts.
 *
 * Ownership: iep-svc owns the agent session, permissions, tools, state,
 * citations, and action validation; ai-svc owns ONLY the stateless model turn
 * (`POST /api/ai/iep-agent/turn`). iep-svc executes every read and write —
 * no model ever receives database credentials or direct table access.
 *
 * No hidden chain-of-thought is persisted anywhere in these shapes: the
 * stored record is structured reason codes, evidence references, tool
 * receipts, policy verdicts, and a concise user-facing explanation.
 */

import type { EvidenceRef, IsoDateTime, Uuid } from "./scoping.js";
import type {
  AgentAction,
  AgentAudience,
  AgentMode,
  AgentReasonCode,
  AgentRefusalCode,
  AgentToolName,
  AgentTurnState,
  ProvenanceLabel,
  RecommendationMateriality,
} from "./vocabulary.js";

/* ----------------------------- Tool receipts --------------------------- */

/** Receipt for one tool execution — persisted, rendered, and audited. */
export interface AgentToolReceipt {
  tool: AgentToolName;
  /** Input digest (never raw child data in the receipt itself). */
  inputDigest: string;
  status: "ok" | "empty" | "unavailable" | "denied" | "timeout";
  /** Machine code when not ok (e.g. dependency 5xx code). */
  statusCode?: string;
  /** Ids the tool actually returned — citation validation resolves against these. */
  returnedEvidenceIds: Uuid[];
  startedAt: IsoDateTime;
  durationMs: number;
}

/* ------------------------------ Request -------------------------------- */

export interface AgentTurnRequest {
  sessionId: Uuid;
  mode: AgentMode;
  audience: AgentAudience;
  /** The user's message or the mode's structured task input. */
  input: string;
  /** Client-generated idempotency key. */
  requestKey: string;
  /** Base version the client is looking at; stale ⇒ `stale_base_version`. */
  baseVersionId: Uuid;
  language?: string;
}

/* --------------------------- Response segments ------------------------- */

/**
 * One answer segment. Client rule: a segment labeled verified/team/family/
 * learner with zero cites renders the "uncited — verify" warning pill and is
 * excluded from draft insertion; server rule: material segments must cite or
 * the response fails validation.
 */
export interface AgentAnswerSegment {
  text: string;
  label: ProvenanceLabel;
  cites: EvidenceRef[];
  /** Marks a segment as material fact (subject to the citation gate). */
  material: boolean;
}

export interface AgentProposal {
  title: string;
  materiality: RecommendationMateriality;
  /** Exact current value on the base version — never paraphrased. */
  current: string;
  proposed: string;
  reasonCodes: AgentReasonCode[];
  cites: EvidenceRef[];
  /** Progress / service / report / access-plan effects. */
  impact: string;
  /** Typed patches (validated against schema.ts IepPatch union). */
  patches: unknown[];
}

export interface AgentRefusal {
  code: AgentRefusalCode;
  message: string;
  /** Who decides instead (e.g. "the IEP team at a properly convened meeting"). */
  decidingBody: string;
  /** The legitimate path offered (schedule meeting, open evaluation workflow…). */
  legitimatePath: string;
}

/* ------------------------- Response envelope ---------------------------- */

/**
 * Full binding envelope — every response identifies exactly what it was
 * computed from. Reproducibility rule: any rendered answer is re-derivable
 * in audit from this envelope alone.
 */
export interface AgentResponseEnvelope {
  tenantId: Uuid;
  districtId: Uuid;
  schoolId: Uuid;
  learnerId: Uuid;
  audience: AgentAudience;
  mode: AgentMode;
  planId: Uuid;
  baseVersionId: Uuid;
  activeVersionId: Uuid;
  evidenceSnapshotId?: Uuid;
  evidenceSnapshotHash?: string;
  brainProfileRevisionId?: string;
  observedStateCheckpoint?: string;
  curriculumVersionId?: string;
  compliancePackVersionId?: Uuid;
  agentProfileVersion: string;
  promptVersion: string;
  model: string;
  modelVersion: string;
  deploymentId: string;
  hostingMode: "hosted" | "self_hosted";
  contractsVersion: string;
  dataFreshAsOf: IsoDateTime;
  correlationId: string;
  causationId?: string;
}

export interface AgentTurnResponse {
  envelope: AgentResponseEnvelope;
  state: AgentTurnState;
  action: AgentAction;
  answer: AgentAnswerSegment[];
  /** Worded sufficiency, never a bare score. */
  sufficiency: string;
  /** First-class, never empty-padded. */
  missing: string[];
  /** Never averaged or reconciled silently. */
  conflicts: string[];
  refusal: AgentRefusal | null;
  proposal: AgentProposal | null;
  toolReceipts: AgentToolReceipt[];
  reasonCodes: AgentReasonCode[];
  /** Ids of artifacts created (draft, task, recommendation) — never applied changes. */
  createdArtifacts: { kind: "draft" | "task" | "recommendation"; id: Uuid }[];
  /** True when this response was produced by the deterministic non-AI fallback. */
  deterministicFallback: boolean;
  /**
   * The stored turn record's stable id — the immutable validated source a
   * typed artifact action (save draft / create task / submit recommendation)
   * references. Present on every persisted turn.
   */
  turnId?: Uuid;
  /**
   * SHA-256 (lowercase hex) over the canonical form of the validated
   * user-visible content `{ answer, proposal }`. A typed artifact action
   * echoes this as its `proposalHash` so the server can prove the client is
   * acting on exactly the stored validated content, never a paraphrase.
   */
  contentHash?: string;
}

/* ----------------------- ai-svc stateless turn --------------------------- */

/**
 * What iep-svc sends ai-svc for one stateless model turn. iep-svc has already
 * executed the read tools and minimized the context to purpose-scoped
 * extracts; ai-svc holds no session state and touches no storage.
 */
export interface ModelTurnRequest {
  envelope: AgentResponseEnvelope;
  mode: AgentMode;
  audience: AgentAudience;
  input: string;
  /** Purpose-scoped, minimum-necessary evidence extracts with stable ids. */
  evidence: { id: Uuid; kind: string; label: string; content: string }[];
  /** Structured facts (versions, deadlines, plans) the model may cite. */
  facts: { id: string; label: string; value: string }[];
  /** Closed action list allowed for this mode. */
  allowedActions: AgentAction[];
  refusalCodes: AgentRefusalCode[];
  language?: string;
}

/** Raw model proposal — iep-svc validates before anything is stored/rendered. */
export interface ModelTurnResult {
  action: AgentAction;
  answer: AgentAnswerSegment[];
  sufficiency: string;
  missing: string[];
  conflicts: string[];
  refusal: AgentRefusal | null;
  proposal: AgentProposal | null;
  reasonCodes: AgentReasonCode[];
  model: string;
  modelVersion: string;
  promptVersion: string;
  deploymentId: string;
  hostingMode: "hosted" | "self_hosted";
}

/* --------------------------- Stored turn record -------------------------- */

/**
 * Serving-identity slice of an envelope. On a model-backed turn the stored
 * envelope carries the identity ai-svc VERIFIED IT ACTUALLY SERVED, and the
 * requested identity is kept beside it — the two are never conflated.
 */
export interface AgentServingIdentity {
  model: string;
  modelVersion: string;
  promptVersion: string;
  deploymentId: string;
  hostingMode: "hosted" | "self_hosted";
}

/** What iep-svc persists per turn — no unrestricted scratchpads. */
export interface AgentTurnRecord {
  id: Uuid;
  sessionId: Uuid;
  envelope: AgentResponseEnvelope;
  request: { input: string; mode: AgentMode; audience: AgentAudience; requestKey: string };
  state: AgentTurnState;
  action: AgentAction;
  citedEvidenceIds: Uuid[];
  toolReceipts: AgentToolReceipt[];
  reasonCodes: AgentReasonCode[];
  /** Concise user-facing explanation (what was answered/refused and why). */
  explanation: string;
  refusalCode?: AgentRefusalCode;
  policyVerdicts: { policy: string; verdict: "pass" | "block"; detail?: string }[];
  createdArtifacts: { kind: "draft" | "task" | "recommendation"; id: Uuid }[];
  createdAt: IsoDateTime;
  /**
   * REQUESTED serving identity (env/config at turn time) — recorded ONLY on
   * model-backed turns, where `envelope` carries the identity ai-svc
   * verified it actually served. Non-model turns (refusals, deterministic
   * fallback, stale-base) keep the requested identity in the envelope
   * itself, which is truthful because no model served them, and omit this
   * field. Requested vs served identity is therefore always distinguishable
   * from the stored record alone (F07-B).
   */
  requestedIdentity?: AgentServingIdentity;
}
