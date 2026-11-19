/**
 * C05 — durable decision records, atomic receipt claims and effect
 * identities for the tutor-agent turn.
 *
 * The orchestrator (agent/orchestrator.ts) no longer decides "was this
 * receipt already spent?" from a list inside `tutor_sessions.agent_state`
 * and blind-saves the state at the end. Every turn now:
 *
 *   1. CLAIMS the receipt — one `tutor_agent_decisions` row per
 *      (tenant, receipt), inserted ON CONFLICT DO NOTHING. The loser of a
 *      concurrent delivery sees the winner's record: replayed when it is
 *      already `decided`, reported as explicit in-progress while the
 *      winner's bounded lease is live, recovered (re-claimed) once that
 *      lease expired without a decision (crashed worker).
 *   2. Runs the model and its tools with NO database transaction open.
 *      Every effectful tool call carries a server-issued identity
 *      (`effectIdentityKey`, positioned PER TOOL) that the effect ledger
 *      and the row writers enforce, so a re-run after a crash returns the
 *      stored result instead of filing the effect twice. The ledger is
 *      FENCED on the decision claim (fix round 3): minting, re-taking and
 *      settling an identity require the caller to hold the decision's
 *      current claim token, checked under a short lock on the decision
 *      row; a database writer's row insert and its ledger completion
 *      commit in that same short transaction, so a worker whose lease
 *      was recovered leaves nothing durable behind and stops at once.
 *      A RECOVERED claim first reads its decision's ledger
 *      (`listDecisionEffects`): the crashed run's durable effects are
 *      counted against the caps once and shown to the model as already
 *      applied, whatever the retry's model then plans.
 *   3. FINALIZES in one short transaction: the session row is locked
 *      (SELECT … FOR UPDATE), the turn's deltas are merged onto the state
 *      that is CURRENT under the lock (seq = current + 1, counters added,
 *      ladder events replayed), the trace is inserted and the decision
 *      record flips to `decided` — only if this worker still holds the
 *      claim AND the session is still open under that lock (a session
 *      closed while the turn sat at the model persists nothing). Competing
 *      different-receipt turns therefore serialize at the finalize and
 *      neither loses the other's counters; an interrupted trace insert
 *      rolls the whole finalize back and the record stays recoverable.
 *
 * `memoryDecisionStore` gives the unit harnesses (no Postgres) the same
 * contract over an in-process map; `makePgAgentStore` is what the route
 * wires. Neither is a process-local mutex: the Postgres store's guarantees
 * come from the unique index, the lease columns and the row lock, which
 * hold across replicas.
 */
import { TEACHING_ACT_VERSION } from "@aivo/aivo-intelligence-contracts";
import { and, asc, eq, sql } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import { tutorAgentDecisions, tutorAgentEffects, tutorDecisionTraces, tutorSessions } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import type {
  AgentSessionRow,
  AgentSessionState,
  DecisionTraceInput,
  StoredTurnDecision,
} from "./orchestrator.js";

const logger = createLogger("tutor-svc.agent.decision-store");

// ── Tunables ─────────────────────────────────────────────────────────────────

/** How long a claimed-but-undecided receipt stays owned by one worker. The
 *  ai-svc turn budget is AGENT_TURN_TIMEOUT_MS (4s) per roundtrip × up to 4
 *  roundtrips plus tool time; 30s comfortably covers a slow turn without
 *  wedging a crashed one for long. */
export const DEFAULT_DECISION_LEASE_MS = Math.max(
  5_000,
  parseInt(process.env.AGENT_DECISION_LEASE_MS || "30000", 10) || 30_000,
);

// ── Contracts ────────────────────────────────────────────────────────────────

export type ReceiptSource = "lesson_shell_step" | "none";

export interface DecisionClaimInput {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  /** The authorized attempt the receipt belongs to (the lesson-shell run
   *  the agent session opened for), or the session id without one. */
  attemptId: string;
  receiptSource: ReceiptSource;
  /** The verdict row id; null for a receipt-less turn (unit harnesses),
   *  which claims under its own decision id so the contract still holds. */
  receiptEventId: string | null;
  leaseMs: number;
}

export type DecisionClaimResult =
  | {
      status: "claimed";
      decisionId: string;
      claimToken: string;
      /** True when an expired or failed claim was taken over. */
      recovered: boolean;
      attempts: number;
    }
  | {
      status: "decided";
      decisionId: string;
      /** The agent session that produced the decision (may differ from the
       *  presenting session when a second session opened on the same run). */
      sessionId: string;
      seq: number;
      decision: StoredTurnDecision;
    }
  | {
      status: "in_progress";
      decisionId: string;
      sessionId: string;
      leaseExpiresAt: Date;
    };

export interface DecisionMergeResult {
  state: AgentSessionState;
  trace: DecisionTraceInput;
  decision: StoredTurnDecision;
}

export interface DecisionFinalizeInput {
  sessionId: string;
  decisionId: string;
  claimToken: string;
  /** Pure merge of this turn's deltas onto the state CURRENT under the
   *  session row lock. Must assign `state.seq = current.seq + 1` and carry
   *  that seq on the trace and the decision. */
  merge(current: AgentSessionState | null): DecisionMergeResult;
}

export type DecisionFinalizeResult =
  | { ok: true; seq: number; decision: StoredTurnDecision; traceId: string | null }
  | { ok: false; reason: "claim_lost" | "session_missing" | "session_closed" };

export interface DecisionFailInput {
  decisionId: string;
  claimToken: string;
  error: string;
}

export interface EffectIdentity {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  attemptId: string;
  receiptEventId: string;
  decisionId: string;
  /** The decision claim this worker holds. A still-pending effect of the
   *  SAME decision is re-taken at once by the claim's CURRENT holder (the
   *  writer or the ledger step was interrupted); a foreign pending effect
   *  only after its lease elapsed. Not part of the identity key. */
  claimToken: string;
  /** 0-based ordinal of this TOOL's effectful calls within the turn — per
   *  tool, not a global call ordinal, so a recovered turn whose model
   *  re-orders its calls (memory first, then the same evidence) still meets
   *  the identity the crashed run filed under. */
  position: number;
  tool: string;
}

export type EffectBeginResult =
  /** The identity is ours to apply now — minted fresh (`retaken: false`)
   *  or taken over (`retaken: true`; `retakenFrom` says WHAT was taken
   *  over). `"pending"`: a row handed out to an earlier holder of this
   *  decision (or a foreign holder past its lease) and never settled — its
   *  writer may or may not have run (the holder may have died before the
   *  call left, or after a refusal whose completion was lost). `"failed"`:
   *  a row settled as failed — for an external effect a call the adapter
   *  could not confirm (fix round 5). Fix round 7: `retakenFrom` is
   *  telemetry only. NEITHER origin is evidence the earlier call landed;
   *  the only evidence that counts an external effect is the service's own
   *  key replay (200 `idempotentReplay`) to the re-sent identity. A
   *  refusal answered to the re-send names another proposal's record. */
  | { status: "new"; retaken: false }
  | { status: "new"; retaken: true; retakenFrom: "pending" | "failed" }
  | { status: "done"; result: Record<string, unknown> }
  | { status: "pending" }
  /** Fix round 3: the caller no longer holds the decision's CURRENT claim
   *  (its lease was recovered, or the record was decided by the recoverer).
   *  Nothing was minted; the caller must stop deciding. */
  | { status: "claim_lost" };

/** Result of applying one effect under the fence (`applyEffect`). */
export type EffectApplyResult =
  | { status: "done"; result: Record<string, unknown> }
  /** The claim was lost before (or, for an external effect, after) the
   *  writer ran. `landed` is true only for an EXTERNAL effect whose writer
   *  returned before the fenced completion was refused — the effect exists
   *  outside this database and stays `pending` on the ledger under the
   *  stale token for the recovered holder to re-take. */
  | { status: "claim_lost"; landed: boolean }
  /** Fix round 4: the session's write cap (`EffectApplyCap`) was already
   *  reached at the moment the effect would have committed — counting the
   *  merged `agent_state` counter PLUS the durable rows overlapping turns
   *  of this session have landed but not yet merged. The writer did not
   *  run (nothing durable), the ledger row was settled `failed` with the
   *  cap refusal, and `count` is the count the cap was judged against. */
  | { status: "cap_reached"; count: number };

/**
 * Fix round 4: a per-session write cap enforced WHERE THE EFFECT COMMITS,
 * under the session row lock, so two turns that overlap at the model
 * (both gated open on the counter as loaded) cannot both file past it.
 * The count is `agent_state.writes[counter]` (every finalized turn's
 * merged writes) plus this session's ledger rows of the same tool whose
 * decision is not yet `decided` (landed by an overlapping or interrupted
 * turn, merged only at its finalize). A row counts when `counts(tool,
 * result)` says its stored result is an effective write (the same rule
 * the orchestrator counts live calls and recovered ledger seeds with).
 */
export interface EffectApplyCap {
  /** Which `agent_state.writes` counter the effect counts against. */
  counter: "evidence" | "proposals" | "memories";
  /** The cap (inclusive upper bound on the counter). */
  limit: number;
  /** The payload the model is told (stored as the ledger row's result). */
  refusal: string;
  /** Does a ledger row's stored result count as an effective write? */
  counts: (tool: string, result: Record<string, unknown>) => boolean;
}

export interface EffectApplyOptions {
  /** `false` (default): the writer's row insert and the ledger completion
   *  run in ONE short transaction fenced on the decision claim — when the
   *  claim is gone the insert is rolled back and nothing durable remains.
   *  `true`: the writer reaches an external service (an outbound POST);
   *  the claim is re-checked immediately before it runs and the ledger
   *  completion is fenced afterwards (the residual window is the POST's
   *  own duration; the external service dedupes on the effect key). */
  external?: boolean;
  /** Fix round 4: enforce this write cap under the session row lock right
   *  before the writer runs (see `EffectApplyCap`). For an external effect
   *  the check also reserves against still-pending rows of the same
   *  session and tool — an overlapping proposal whose POST is in flight,
   *  or (fix round 8) one abandoned by a decision that was decided or
   *  failed without re-taking it, whose POST may have landed — so two
   *  proposals cannot both go out past a cap of one. Fix round 9: a
   *  caller whose own row sent nothing yet (fresh, or re-taken from a
   *  definitive failure) reserves against EVERY other pending row; only a
   *  re-take of a possibly-landed row (`possibly_landed`) keeps its
   *  first-minting priority over younger pending rows, so its re-send goes
   *  out once and the younger competitor is refused — never both ways. */
  cap?: EffectApplyCap;
}

/** One ledger row of a decision, as the recovered turn reads it back. */
export interface AppliedEffect {
  effectKey: string;
  tool: string;
  position: number;
  /** `done` landed with the stored result; `pending` was interrupted
   *  between the writer and the ledger (it may or may not have landed —
   *  the writers are idempotent per key, so re-requesting it settles it). */
  status: "done" | "pending";
  result: Record<string, unknown>;
}

/** The C05 half of the orchestrator's store contract. */
export interface DecisionRecordStore {
  claimDecision(input: DecisionClaimInput): Promise<DecisionClaimResult>;
  finalizeDecision(input: DecisionFinalizeInput): Promise<DecisionFinalizeResult>;
  failDecision(input: DecisionFailInput): Promise<void>;
  /** Mint (or re-take) the identity's ledger row — ONLY while the caller
   *  holds the decision's current claim (`claim_lost` otherwise). */
  beginEffect(identity: EffectIdentity, key: string, leaseMs: number): Promise<EffectBeginResult>;
  /**
   * Run the writer for an identity `beginEffect` handed out and settle the
   * ledger row, fenced on the claim (see `EffectApplyOptions`). `run`
   * receives the transaction handle (a drizzle `tx`; `null` for an
   * external effect or the in-memory adapter) the writer must insert
   * through so the row and its ledger completion commit together.
   */
  applyEffect(
    identity: EffectIdentity,
    key: string,
    run: (tx: unknown) => Promise<Record<string, unknown>>,
    opts?: EffectApplyOptions,
  ): Promise<EffectApplyResult>;
  /**
   * Settle a `pending` ledger row. Fenced: only a row still `pending` —
   * and, when `claimToken` is given, still owned by that claim — changes;
   * a stale holder can neither overwrite the live holder's settled row
   * nor re-label one it no longer owns. Resolves true when a row changed.
   */
  completeEffect(
    key: string,
    result: Record<string, unknown>,
    ok: boolean,
    claimToken?: string,
  ): Promise<boolean>;
  /**
   * Heartbeat: extend the caller's lease by `leaseMs` from now — only while
   * it still holds the claim. Resolves false when the claim is gone. The
   * orchestrator calls it between model roundtrips so a slow-but-alive
   * turn keeps its receipt; a dead worker's lease still lapses on time.
   */
  touchDecision(decisionId: string, claimToken: string, leaseMs: number): Promise<boolean>;
  /** The effects a decision already applied (`done`) or left interrupted
   *  (`pending`), oldest first; `failed` rows are omitted. A recovered
   *  claim reads this BEFORE the model runs so the retry counts the
   *  crashed run's durable rows and is told what this step already filed. */
  listDecisionEffects(decisionId: string): Promise<AppliedEffect[]>;
}

/** The pre-C05 store surface (session read, state save, trace insert). */
export interface BaseAgentStore {
  loadSession(sessionId: string): Promise<AgentSessionRow | null>;
  saveAgentState(sessionId: string, state: AgentSessionState): Promise<void>;
  insertTrace(trace: DecisionTraceInput): Promise<void>;
}

/**
 * The server-issued identity of one effectful tool call: bound to the
 * tenant, learner, AUTHORIZED ATTEMPT, receipt, PER-TOOL call position and
 * tool. The agent session id is deliberately NOT part of the key — a second
 * agent session opened on the same lesson run that somehow re-ran the same
 * receipt must dedupe against the first session's effects, not beside them.
 * The position is the ordinal among calls of the SAME tool (v2): a crashed
 * run's `file_evidence` at 0 and a retry's `file_evidence` at 0 are one
 * identity however the retry's model interleaves its other calls.
 */
export function effectIdentityKey(id: EffectIdentity): string {
  return createHash("sha256")
    .update(
      [
        "tutor-agent-effect.v2",
        id.tenantId,
        id.learnerId,
        id.attemptId,
        id.receiptEventId,
        String(id.position),
        id.tool,
      ].join("|"),
    )
    .digest("hex");
}

/**
 * Fix round 5 (verify-4 F1): an EXTERNAL effect whose adapter THREW
 * (timeout, connection error, a non-policy status) instead of answering —
 * the outbound call may or may not have landed. The write-tool layer marks
 * such a result `{ error, transport: true }`; the orchestrator then keeps
 * the identity for the model's re-request (same idempotency key → the
 * service replays what it holds or creates once) and the cap fence counts
 * the unresolved row as a reservation until the same identity settles it.
 * A structured policy refusal (`{ rejected }`), a validation error and a
 * cap refusal are NOT ambiguous: nothing went out under them.
 *
 * Fix round 9: that holds for the cap refusal of a RE-TAKEN row too, even
 * one re-taken from `pending` (`possibly_landed`, see `beginEffect`). Under
 * the fix-9 fence a row whose own fence once PASSED is never refused on a
 * re-take (while it is pending every other caller of the session/tool is
 * refused, so nothing that could count against it can appear); the only
 * possibly-landed re-take the fence refuses is one whose earlier holder
 * died BEFORE its own fence — nothing went out under it — refused by an
 * OLDER reservation that may have landed. Settling it plainly keeps that
 * older row's re-send free to resolve; marking it ambiguous instead would
 * make the two reservations refuse each other for the session's lifetime.
 */
export function isAmbiguousExternalResult(result: Record<string, unknown> | null | undefined): boolean {
  return Boolean(result && result.error && result.transport === true);
}

// ── In-memory adapter (unit harnesses) ───────────────────────────────────────

interface MemoryDecisionRow {
  id: string;
  sessionId: string;
  status: "in_progress" | "decided" | "failed";
  claimToken: string;
  leaseExpiresAt: number;
  attempts: number;
  seq: number | null;
  decision: StoredTurnDecision | null;
}

interface MemoryEffectRow {
  status: "pending" | "done" | "failed";
  result: Record<string, unknown> | null;
  startedAt: number;
  decisionId: string;
  claimToken: string;
  /** The agent session that filed the effect (per-session write caps). */
  sessionId: string;
  tool: string;
  position: number;
  /** Insertion order (the Postgres store orders by created_at). */
  ordinal: number;
  /** Fix round 9: re-taken from a state under which the outbound call may
   *  already have gone out (mirrors `tutor_agent_effects.possibly_landed`). */
  possiblyLanded: boolean;
}

/** The merged per-session write counter as `agent_state` persists it
 *  (0 for a session that never wrote, or a pre-C05 state shape). */
function mergedWriteCount(agentState: unknown, counter: EffectApplyCap["counter"]): number {
  const writes = (agentState as { writes?: Record<string, unknown> } | null)?.writes;
  const n = writes?.[counter];
  return typeof n === "number" && Number.isFinite(n) ? Math.max(0, n) : 0;
}

/**
 * Wrap a base store (session read / state save / trace insert) with an
 * in-process decision-record and effect ledger. The finalize runs
 * `merge` against the base store's CURRENT state and then saves + traces
 * through the base, so existing harness assertions on saved states and
 * traces keep their meaning. Test-only by nature: the map is per process.
 */
export function memoryDecisionStore<S extends BaseAgentStore>(
  base: S,
  opts: { now?: () => number } = {},
): S & DecisionRecordStore {
  const now = opts.now ?? Date.now;
  const decisions = new Map<string, MemoryDecisionRow>();
  const byId = new Map<string, MemoryDecisionRow>();
  const effects = new Map<string, MemoryEffectRow>();
  let effectOrdinal = 0;
  const keyOf = (tenantId: string, receiptEventId: string) => `${tenantId}:${receiptEventId}`;
  /** Is `claimToken` the CURRENT, undecided claim of `decisionId`? */
  const holdsClaim = (decisionId: string, claimToken: string): boolean => {
    const row = byId.get(decisionId);
    return Boolean(row && row.status === "in_progress" && row.claimToken === claimToken);
  };

  const store: DecisionRecordStore = {
    async claimDecision(input) {
      const id = randomUUID();
      const receiptEventId = input.receiptEventId ?? `decision:${id}`;
      const key = keyOf(input.tenantId, receiptEventId);
      const existing = decisions.get(key);
      if (!existing) {
        const row: MemoryDecisionRow = {
          id,
          sessionId: input.sessionId,
          status: "in_progress",
          claimToken: randomUUID(),
          leaseExpiresAt: now() + input.leaseMs,
          attempts: 1,
          seq: null,
          decision: null,
        };
        decisions.set(key, row);
        byId.set(row.id, row);
        return { status: "claimed", decisionId: row.id, claimToken: row.claimToken, recovered: false, attempts: 1 };
      }
      if (existing.status === "decided" && existing.decision) {
        return {
          status: "decided",
          decisionId: existing.id,
          sessionId: existing.sessionId,
          seq: existing.seq ?? existing.decision.seq,
          decision: existing.decision,
        };
      }
      if (existing.status === "in_progress" && existing.leaseExpiresAt > now()) {
        return {
          status: "in_progress",
          decisionId: existing.id,
          sessionId: existing.sessionId,
          leaseExpiresAt: new Date(existing.leaseExpiresAt),
        };
      }
      // Expired or failed: recover the claim under a fresh token.
      existing.status = "in_progress";
      existing.claimToken = randomUUID();
      existing.leaseExpiresAt = now() + input.leaseMs;
      existing.attempts += 1;
      existing.sessionId = input.sessionId;
      return {
        status: "claimed",
        decisionId: existing.id,
        claimToken: existing.claimToken,
        recovered: true,
        attempts: existing.attempts,
      };
    },
    async finalizeDecision(input) {
      const row = byId.get(input.decisionId);
      if (!row || row.status !== "in_progress" || row.claimToken !== input.claimToken) {
        return { ok: false, reason: "claim_lost" };
      }
      const session = await base.loadSession(input.sessionId);
      if (!session) return { ok: false, reason: "session_missing" };
      if (session.completedAt) return { ok: false, reason: "session_closed" };
      const merged = input.merge(session.agentState);
      await base.saveAgentState(input.sessionId, merged.state);
      await base.insertTrace(merged.trace);
      row.status = "decided";
      row.seq = merged.state.seq;
      row.decision = merged.decision;
      return { ok: true, seq: merged.state.seq, decision: merged.decision, traceId: null };
    },
    async failDecision(input) {
      const row = byId.get(input.decisionId);
      if (!row || row.claimToken !== input.claimToken || row.status !== "in_progress") return;
      row.status = "failed";
      row.leaseExpiresAt = now();
    },
    async beginEffect(identity, key, leaseMs) {
      // Fix round 3: fenced on the decision claim — a worker whose lease
      // was recovered (or whose record the recoverer already decided) may
      // neither mint nor re-take an effect.
      const existing = effects.get(key);
      // A settled identity replays for any caller (a read applies nothing).
      if (existing?.status === "done") return { status: "done", result: existing.result ?? {} };
      if (!holdsClaim(identity.decisionId, identity.claimToken)) return { status: "claim_lost" };
      const stamp = {
        decisionId: identity.decisionId,
        claimToken: identity.claimToken,
        sessionId: identity.sessionId,
        tool: identity.tool,
        position: identity.position,
      };
      if (!existing) {
        effectOrdinal += 1;
        effects.set(key, {
          status: "pending",
          result: null,
          startedAt: now(),
          ordinal: effectOrdinal,
          possiblyLanded: false,
          ...stamp,
        });
        return { status: "new", retaken: false };
      }
      // failed, pending under OUR decision (an interrupted earlier holder —
      // we are the current one), or a foreign pending row past its lease.
      const retakeable =
        existing.status === "failed" ||
        existing.decisionId === identity.decisionId ||
        existing.startedAt + leaseMs <= now();
      if (retakeable) {
        const retakenFrom: "pending" | "failed" = existing.status === "failed" ? "failed" : "pending";
        // Fix round 9 (verify-8 F1): the origin decides the cap fence's
        // reservation rule for THIS row (mirrors the Postgres re-take). A
        // `pending` row or an ambiguous failure may have landed; a
        // definitive failure provably sent nothing, so its re-take is a
        // fresh minting to the fence (whatever its `ordinal`).
        const possiblyLanded = existing.status === "pending" || isAmbiguousExternalResult(existing.result);
        Object.assign(existing, { status: "pending", startedAt: now(), possiblyLanded, ...stamp });
        return { status: "new", retaken: true, retakenFrom };
      }
      return { status: "pending" };
    },
    async applyEffect(identity, key, run, opts = {}) {
      if (!holdsClaim(identity.decisionId, identity.claimToken)) return { status: "claim_lost", landed: false };
      if (opts.cap) {
        // Fix round 4: the cap judged against the base store's CURRENT
        // state plus this session's not-yet-merged ledger rows of the tool
        // (the Postgres store does the same under the session row lock).
        const cap = opts.cap;
        const session = await base.loadSession(identity.sessionId);
        const mine = effects.get(key);
        let count = mergedWriteCount(session?.agentState ?? null, cap.counter);
        for (const [rowKey, row] of effects) {
          if (rowKey === key || row.sessionId !== identity.sessionId || row.tool !== identity.tool) continue;
          if (opts.external && row.status === "failed" && isAmbiguousExternalResult(row.result)) {
            // Fix round 5: an unresolved outbound call (the adapter threw)
            // reserves the slot whatever its decision's status (mirrors
            // the Postgres fence).
            count += 1;
            continue;
          }
          if (opts.external && row.status === "pending") {
            // Fix round 8 (verify-7 F1): a pending outbound row is a
            // reservation whatever its decision's status and its age — a
            // live competitor or a row abandoned by a decided/failed
            // decision whose POST may have landed. Fix round 9 (verify-8
            // F1/F2): EVERY other pending row counts against a caller whose
            // own row provably sent nothing yet (fresh, or re-taken from a
            // definitive failure); only a possibly-landed re-take keeps its
            // first-minting priority over younger rows (mirrors the
            // Postgres fence; `ordinal` is the first minting, never reset).
            if (mine === undefined || !mine.possiblyLanded || row.ordinal < mine.ordinal) count += 1;
            continue;
          }
          if (byId.get(row.decisionId)?.status === "decided") continue;
          if (row.status === "done" && cap.counts(row.tool, row.result ?? {})) count += 1;
        }
        if (count >= cap.limit) {
          await store.completeEffect(key, { error: cap.refusal }, false, identity.claimToken);
          return { status: "cap_reached", count };
        }
      }
      const result = await run(null);
      const settled = await store.completeEffect(key, result, !result.error, identity.claimToken);
      if (settled) return { status: "done", result };
      // The claim went while the writer ran. The Postgres store rolls a
      // transactional writer back; the in-memory base cannot, so here every
      // writer counts as landed (the harness fakes are external by nature).
      return { status: "claim_lost", landed: true };
    },
    async completeEffect(key, result, ok, claimToken) {
      const existing = effects.get(key);
      if (!existing || existing.status !== "pending") return false;
      if (
        claimToken !== undefined &&
        (existing.claimToken !== claimToken || !holdsClaim(existing.decisionId, claimToken))
      ) {
        return false;
      }
      existing.status = ok ? "done" : "failed";
      existing.result = result;
      return true;
    },
    async touchDecision(decisionId, claimToken, leaseMs) {
      const row = byId.get(decisionId);
      if (!row || row.status !== "in_progress" || row.claimToken !== claimToken) return false;
      row.leaseExpiresAt = now() + leaseMs;
      return true;
    },
    async listDecisionEffects(decisionId) {
      return [...effects.entries()]
        .filter(([, row]) => row.decisionId === decisionId && row.status !== "failed")
        .sort((a, b) => a[1].ordinal - b[1].ordinal)
        .map(([effectKey, row]) => ({
          effectKey,
          tool: row.tool,
          position: row.position,
          status: row.status as "done" | "pending",
          result: row.result ?? {},
        }));
    },
  };
  return Object.assign(Object.create(Object.getPrototypeOf(base)), base, store) as S & DecisionRecordStore;
}

// ── Postgres store (the route's wiring) ──────────────────────────────────────

/** Thrown inside the finalize transaction to roll it back when another
 *  worker took the claim over while this one was still deciding. */
class ClaimLostError extends Error {
  constructor() {
    super("tutor agent decision claim lost");
  }
}

export interface PgAgentStoreHooks {
  /** Test seam: runs INSIDE the finalize transaction right before the trace
   *  insert; throwing here simulates an interrupted trace insert. */
  beforeTraceInsert?: () => void | Promise<void>;
  /** Test seam: runs right before the effect ledger row is completed —
   *  INSIDE the writer's transaction for a transactional effect (throwing
   *  rolls the writer's row back with it), after the outbound call for an
   *  external one (throwing there simulates a worker that landed the
   *  effect and then died / lost the database before recording it). */
  beforeEffectComplete?: (effectKey: string) => void | Promise<void>;
  /** Test seam: runs after `beginEffect` handed the identity out and
   *  BEFORE `applyEffect` opens the writer's fence — the window in which a
   *  competitor may recover this worker's lease. */
  beforeEffectApply?: (effectKey: string) => void | Promise<void>;
}

/** Thrown inside an effect transaction to roll the writer's row back when
 *  the caller's decision claim is no longer current. */
class EffectClaimLostError extends Error {
  constructor() {
    super("tutor agent effect claim lost");
  }
}

/** Bound on the claim's re-read loop (a competitor's row vanished or was
 *  recovered between our insert and our read). Two re-reads settle every
 *  legitimate race; more means the record is unreadable, and the request
 *  fails loudly instead of spinning on the request path. */
const MAX_CLAIM_REREADS = 2;

function toStoredDecision(raw: unknown): StoredTurnDecision | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<StoredTurnDecision>;
  if (d.kind !== "action" && d.kind !== "deterministic") return null;
  return {
    kind: d.kind,
    action: (d.action ?? null) as StoredTurnDecision["action"],
    effect: (d.effect ?? null) as StoredTurnDecision["effect"],
    reason: typeof d.reason === "string" ? d.reason : null,
    rung: (d.rung ?? "full") as StoredTurnDecision["rung"],
    seq: typeof d.seq === "number" ? d.seq : 0,
    latencyMs: typeof d.latencyMs === "number" ? d.latencyMs : 0,
    // BX07: a replay serves the same withholding outcome the live turn did.
    ...(d.answerWithholding &&
    (d.answerWithholding.outcome === "pass" || d.answerWithholding.outcome === "block") &&
    typeof d.answerWithholding.version === "string"
      ? {
          answerWithholding: {
            outcome: d.answerWithholding.outcome,
            version: d.answerWithholding.version as NonNullable<StoredTurnDecision["answerWithholding"]>["version"],
          },
        }
      : {}),
    // `teaching-act/1` rides with the decision so a replay serves the SAME
    // record the first delivery did: one receipt per decision. A record
    // whose version this build does not know is dropped, never reshaped.
    ...(d.teachingAct && typeof d.teachingAct === "object" && d.teachingAct.version === TEACHING_ACT_VERSION
      ? { teachingAct: d.teachingAct }
      : {}),
  };
}

/**
 * Drizzle-backed agent store: the session read / state save / trace insert
 * the route always had, plus the C05 decision-record and effect-ledger
 * operations over `tutor_agent_decisions` / `tutor_agent_effects`.
 */
export function makePgAgentStore(db: any, hooks: PgAgentStoreHooks = {}): BaseAgentStore & DecisionRecordStore {
  const base: BaseAgentStore = {
    async loadSession(sessionId: string): Promise<AgentSessionRow | null> {
      const [row] = await db.select().from(tutorSessions).where(eq(tutorSessions.id, sessionId));
      if (!row) return null;
      return {
        id: row.id,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        tutorSku: row.tutorSku,
        sessionType: row.sessionType,
        functioningLevel: row.functioningLevel,
        brainContext: (row.brainContext as Record<string, unknown> | null) ?? {},
        agentState: (row.agentState as AgentSessionState | null) ?? null,
        completedAt: row.completedAt,
      };
    },
    async saveAgentState(sessionId: string, state: AgentSessionState): Promise<void> {
      await db.update(tutorSessions).set({ agentState: state }).where(eq(tutorSessions.id, sessionId));
    },
    async insertTrace(trace): Promise<void> {
      await db.insert(tutorDecisionTraces).values(traceRow(trace));
    },
  };

  function traceRow(trace: DecisionTraceInput): Record<string, unknown> {
    return {
      tenantId: trace.tenantId,
      sessionId: trace.sessionId,
      learnerId: trace.learnerId,
      tutorKey: trace.tutorKey,
      seq: trace.seq,
      observationDigest: trace.observationDigest,
      action: trace.action,
      rationale: trace.rationale,
      decision: trace.decision,
      rung: trace.rung,
      latencyMs: trace.latencyMs,
      // All-Tutors program: exact version/serving bindings (envelope).
      profileVersion: trace.profileVersion ?? null,
      policyVersion: trace.policyVersion ?? null,
      promptVersion: trace.promptVersion ?? null,
      modelId: trace.modelId ?? null,
      servingMode: trace.servingMode ?? null,
      fallbackReason: trace.fallbackReason ?? null,
      deploymentId: trace.deploymentId ?? null,
      artifactDigest: trace.artifactDigest ?? null,
      correlationId: trace.correlationId ?? null,
    };
  }

  async function claimDecision(input: DecisionClaimInput, reread: number): Promise<DecisionClaimResult> {
      const id = randomUUID();
      const claimToken = randomUUID();
      const receiptEventId = input.receiptEventId ?? `decision:${id}`;
      const leaseExpiresAt = new Date(Date.now() + input.leaseMs);
      // The UNIQUE (tenant_id, receipt_event_id) index is the arbiter: the
      // insert either owns the receipt or returns nothing.
      const inserted = (await db
        .insert(tutorAgentDecisions)
        .values({
          id,
          tenantId: input.tenantId,
          learnerId: input.learnerId,
          sessionId: input.sessionId,
          attemptId: input.attemptId.slice(0, 64),
          receiptSource: input.receiptSource,
          receiptEventId: receiptEventId.slice(0, 128),
          status: "in_progress",
          claimToken,
          leaseExpiresAt,
          attempts: 1,
        })
        .onConflictDoNothing({
          target: [tutorAgentDecisions.tenantId, tutorAgentDecisions.receiptEventId],
        })
        .returning({ id: tutorAgentDecisions.id })) as Array<{ id: string }>;
      if (inserted.length > 0) {
        return { status: "claimed", decisionId: id, claimToken, recovered: false, attempts: 1 };
      }
      const [existing] = (await db
        .select()
        .from(tutorAgentDecisions)
        .where(
          and(
            eq(tutorAgentDecisions.tenantId, input.tenantId),
            eq(tutorAgentDecisions.receiptEventId, receiptEventId.slice(0, 128)),
          ),
        )
        .limit(1)) as Array<Record<string, unknown>>;
      if (!existing) {
        // The winner's row vanished between the insert and the read (a
        // rolled-back competitor). One more attempt owns or replays it.
        return claimAgain(input, reread, "the decision record vanished after the claim conflict");
      }
      const stored = toStoredDecision(existing.decision);
      if (existing.status === "decided") {
        if (stored) {
          return {
            status: "decided",
            decisionId: String(existing.id),
            sessionId: String(existing.sessionId),
            seq: typeof existing.seq === "number" ? existing.seq : stored.seq,
            decision: stored,
          };
        }
        // Decided, yet the stored decision is unreadable (a corrupted or
        // future shape). It is neither replayable nor recoverable — a
        // recovery would re-run a receipt whose trace and seq already
        // exist — so the request fails explicitly rather than looping.
        throw new Error(
          `tutor agent decision record ${String(existing.id)} is decided but its decision is unreadable`,
        );
      }
      const lease =
        existing.leaseExpiresAt instanceof Date
          ? existing.leaseExpiresAt
          : new Date(String(existing.leaseExpiresAt));
      if (existing.status === "in_progress" && lease.getTime() > Date.now()) {
        return {
          status: "in_progress",
          decisionId: String(existing.id),
          sessionId: String(existing.sessionId),
          leaseExpiresAt: lease,
        };
      }
      // Expired or failed: take the claim over — the WHERE re-checks the
      // expiry so two recoverers cannot both win.
      const recovered = (await db
        .update(tutorAgentDecisions)
        .set({
          status: "in_progress",
          claimToken,
          leaseExpiresAt,
          attempts: sql`${tutorAgentDecisions.attempts} + 1`,
          sessionId: input.sessionId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tutorAgentDecisions.id, String(existing.id)),
            sql`${tutorAgentDecisions.status} IN ('in_progress', 'failed')`,
            sql`(${tutorAgentDecisions.status} = 'failed' OR ${tutorAgentDecisions.leaseExpiresAt} <= now())`,
          ),
        )
        .returning({ id: tutorAgentDecisions.id, attempts: tutorAgentDecisions.attempts })) as Array<{
        id: string;
        attempts: number;
      }>;
      if (recovered.length > 0) {
        return {
          status: "claimed",
          decisionId: String(existing.id),
          claimToken,
          recovered: true,
          attempts: Number(recovered[0].attempts) || 2,
        };
      }
      // Someone else recovered (or decided) it first — read the truth once more.
      return claimAgain(input, reread, "the decision record was recovered by a competitor");
  }

  function claimAgain(input: DecisionClaimInput, reread: number, why: string): Promise<DecisionClaimResult> {
    if (reread >= MAX_CLAIM_REREADS) {
      return Promise.reject(
        new Error(`tutor agent decision claim could not settle after ${reread} re-reads: ${why}`),
      );
    }
    return claimDecision(input, reread + 1);
  }

  const records: DecisionRecordStore = {
    claimDecision(input) {
      return claimDecision(input, 0);
    },

    async finalizeDecision(input) {
      try {
        return await db.transaction(async (tx: any) => {
          const [locked] = (await tx
            .select()
            .from(tutorSessions)
            .where(eq(tutorSessions.id, input.sessionId))
            .for("update")) as Array<Record<string, unknown>>;
          if (!locked) return { ok: false as const, reason: "session_missing" as const };
          // The load-time closed check is re-made HERE, under the row lock:
          // a close (F05 claim) that committed while this turn sat at the
          // model must win — nothing of the turn is persisted on a closed
          // session (no seq bump, no trace, no decided record).
          if (locked.completedAt) return { ok: false as const, reason: "session_closed" as const };
          const merged = input.merge((locked.agentState as AgentSessionState | null) ?? null);
          await tx
            .update(tutorSessions)
            .set({ agentState: merged.state })
            .where(eq(tutorSessions.id, input.sessionId));
          if (hooks.beforeTraceInsert) await hooks.beforeTraceInsert();
          const traceRows = (await tx
            .insert(tutorDecisionTraces)
            .values(traceRow(merged.trace))
            .returning({ id: tutorDecisionTraces.id })) as Array<{ id: string }>;
          const traceId = traceRows[0]?.id ?? null;
          const flipped = (await tx
            .update(tutorAgentDecisions)
            .set({
              status: "decided",
              seq: merged.state.seq,
              decision: merged.decision,
              traceId,
              decidedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(tutorAgentDecisions.id, input.decisionId),
                eq(tutorAgentDecisions.claimToken, input.claimToken),
                eq(tutorAgentDecisions.status, "in_progress"),
              ),
            )
            .returning({ id: tutorAgentDecisions.id })) as Array<{ id: string }>;
          if (flipped.length === 0) throw new ClaimLostError();
          return { ok: true as const, seq: merged.state.seq, decision: merged.decision, traceId };
        });
      } catch (err) {
        if (err instanceof ClaimLostError) return { ok: false, reason: "claim_lost" };
        throw err;
      }
    },

    async failDecision(input) {
      await db
        .update(tutorAgentDecisions)
        .set({
          status: "failed",
          leaseExpiresAt: new Date(),
          lastError: input.error.slice(0, 2_000),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tutorAgentDecisions.id, input.decisionId),
            eq(tutorAgentDecisions.claimToken, input.claimToken),
            eq(tutorAgentDecisions.status, "in_progress"),
          ),
        );
    },

    async beginEffect(identity, key, leaseMs) {
      // Fix round 3: minting AND re-taking are fenced on the decision's
      // CURRENT claim, in one short transaction that locks the decision
      // row (SELECT … FOR UPDATE). A competitor's recovery of this lease
      // waits for the commit; a worker whose lease was already recovered —
      // or whose record the recoverer has decided — gets `claim_lost` and
      // mints nothing. No model or network call runs under this lock.
      return db.transaction(async (tx: any): Promise<EffectBeginResult> => {
        // A settled identity replays for ANY caller — reading a stored
        // result applies nothing and is what a late worker whose claim was
        // recovered must see for an effect the recoverer already landed.
        const [seen] = (await tx
          .select()
          .from(tutorAgentEffects)
          .where(eq(tutorAgentEffects.effectKey, key))
          .limit(1)) as Array<Record<string, unknown>>;
        if (seen && seen.status === "done") return doneResult(seen);
        if (!(await holdsClaimLocked(tx, identity.decisionId, identity.claimToken))) {
          return { status: "claim_lost" };
        }
        const inserted = (await tx
          .insert(tutorAgentEffects)
          .values({
            effectKey: key,
            tenantId: identity.tenantId,
            learnerId: identity.learnerId,
            sessionId: identity.sessionId,
            attemptId: identity.attemptId.slice(0, 64),
            receiptEventId: identity.receiptEventId.slice(0, 128),
            decisionId: identity.decisionId,
            claimToken: identity.claimToken,
            position: identity.position,
            tool: identity.tool.slice(0, 64),
            status: "pending",
            possiblyLanded: false,
          })
          .onConflictDoNothing({ target: tutorAgentEffects.effectKey })
          .returning({ id: tutorAgentEffects.id })) as Array<{ id: string }>;
        // Note (verify-8 F2): this INSERT's foreign-key check takes FOR KEY
        // SHARE on the session row, so a competitor's cap fence (`SELECT
        // tutor_sessions … FOR UPDATE`) waits for this commit once the row
        // is inserted. The fence does NOT rely on it (a stall BEFORE the
        // insert is invisible to it and is why a fresh row reserves against
        // every other pending row whatever its `created_at`, fix round 9),
        // but dropping the FK or making it NOT VALID would widen the
        // window in which two fences see nothing of each other.
        if (inserted.length > 0) return { status: "new", retaken: false };
        // Fix round 6: read under the row lock so the status reported to
        // the caller (`retakenFrom`) is exactly the one the re-take below
        // replaces. Lock order: decision row (holdsClaimLocked) → effect
        // row — the same order every effect transaction takes.
        const [existing] = (await tx
          .select()
          .from(tutorAgentEffects)
          .where(eq(tutorAgentEffects.effectKey, key))
          .limit(1)
          .for("update")) as Array<Record<string, unknown>>;
        if (!existing) {
          // The conflicting row vanished under the lock — only a cascade
          // delete (learner erasure mid-turn) can do that. Nothing to apply.
          throw new Error(`tutor agent effect ${key} vanished after the ledger conflict`);
        }
        if (existing.status === "done") return doneResult(existing);
        // Re-take: a `failed` row, a `pending` row of OUR decision (an
        // interrupted earlier holder of this very claim — we are the
        // current one, verified under the lock; the writers are idempotent
        // per identity so re-running them files nothing twice), or a
        // foreign pending row whose own lease elapsed.
        // Fix round 8: `created_at` is the identity's FIRST minting and is
        // NOT reset by a re-take — the cap fence orders reservations by
        // it, so a re-taken (possibly landed) identity keeps its priority
        // over a competitor minted after it (the in-memory adapter's
        // `ordinal` has the same meaning).
        // Fix round 9 (verify-8 F1): that priority belongs ONLY to a row
        // that may have landed — re-taken from `pending` (an earlier
        // holder was handed it and never settled it) or from an ambiguous
        // failure (`isAmbiguousExternalResult`). A row settled with a
        // DEFINITIVE failure provably sent nothing, so a competitor that
        // passed the fence meanwhile did so rightly; its re-take is a
        // fresh minting to the fence (`possibly_landed = false`), which
        // then reserves against that competitor whatever its age.
        const existingResult =
          existing.result && typeof existing.result === "object" ? (existing.result as Record<string, unknown>) : null;
        const possiblyLanded = existing.status === "pending" || isAmbiguousExternalResult(existingResult);
        const retaken = (await tx
          .update(tutorAgentEffects)
          .set({
            status: "pending",
            completedAt: null,
            decisionId: identity.decisionId,
            claimToken: identity.claimToken,
            possiblyLanded,
          })
          .where(
            and(
              eq(tutorAgentEffects.effectKey, key),
              sql`(${tutorAgentEffects.status} = 'failed' OR (${tutorAgentEffects.status} = 'pending' AND (${tutorAgentEffects.decisionId} = ${identity.decisionId} OR ${tutorAgentEffects.createdAt} <= now() - (${leaseMs}::int * interval '1 millisecond'))))`,
            ),
          )
          .returning({ id: tutorAgentEffects.id })) as Array<{ id: string }>;
        if (retaken.length === 0) return { status: "pending" };
        return { status: "new", retaken: true, retakenFrom: existing.status === "failed" ? "failed" : "pending" };
      });
    },

    async applyEffect(identity, key, run, opts = {}) {
      if (hooks.beforeEffectApply) await hooks.beforeEffectApply(key);
      if (opts.external) {
        // An outbound call cannot join a database transaction: the claim
        // is re-checked immediately before it and the ledger completion is
        // fenced after it. The residual window is the call's own duration;
        // the external service dedupes on the effect key it receives.
        if (!(await isCurrentClaimHolder(identity.decisionId, identity.claimToken))) {
          return { status: "claim_lost", landed: false };
        }
        if (opts.cap) {
          // Fix round 4: the cap check for an outbound effect runs in its
          // own short transaction under the session row lock (no network
          // call inside it); older pending rows of the same session/tool
          // count as reservations so two overlapping proposals never both
          // go out past the cap.
          const cap = opts.cap;
          const refused = await db.transaction(async (tx: any): Promise<EffectApplyResult | null> => {
            if (!(await holdsClaimLocked(tx, identity.decisionId, identity.claimToken))) {
              return { status: "claim_lost", landed: false };
            }
            const count = await capCountLocked(tx, identity, key, cap, true);
            if (count < cap.limit) return null;
            // The plain refusal is right for a re-taken row too (fix round
            // 9): a possibly-landed row whose own fence once passed is never
            // refused here, and one refused here never sent — see
            // `isAmbiguousExternalResult`.
            await settleEffect(tx, key, { error: cap.refusal }, false, identity.claimToken);
            return { status: "cap_reached", count };
          });
          if (refused) return refused;
        }
        const result = await run(null);
        let settled: boolean;
        try {
          settled = await records.completeEffect(key, result, !result.error, identity.claimToken);
        } catch (err) {
          // The effect LANDED (the writer returned); losing the ledger step
          // must not turn it into "nothing happened". The row stays pending
          // under our claim: a retry of this decision re-takes it and the
          // external service answers the same key with the same record.
          logger.warn("agent effect landed but its ledger completion failed", {
            decisionId: identity.decisionId,
            tool: identity.tool,
            effectKey: key,
            error: err instanceof Error ? err.message : String(err),
          });
          return { status: "done", result };
        }
        return settled ? { status: "done", result } : { status: "claim_lost", landed: true };
      }
      // Transactional: the writer's row insert and the fenced ledger
      // completion commit together under the decision row lock; a lost
      // claim (or a failed completion) rolls the row back — nothing
      // durable remains from a worker whose decision will be refused.
      try {
        return await db.transaction(async (tx: any): Promise<EffectApplyResult> => {
          if (!(await holdsClaimLocked(tx, identity.decisionId, identity.claimToken))) {
            throw new EffectClaimLostError();
          }
          if (opts.cap) {
            // Fix round 4: the cap is judged HERE, under the session row
            // lock (the same lock the finalize merges counters under), so
            // an overlapping turn's landed-but-unmerged rows are counted
            // and at most `limit` effective writes ever commit per session.
            const count = await capCountLocked(tx, identity, key, opts.cap, false);
            if (count >= opts.cap.limit) {
              // Settle our own pending row as refused (fenced) and commit
              // just that — the writer never ran, nothing durable landed.
              await settleEffect(tx, key, { error: opts.cap.refusal }, false, identity.claimToken);
              return { status: "cap_reached", count };
            }
          }
          const result = await run(tx);
          if (hooks.beforeEffectComplete) await hooks.beforeEffectComplete(key);
          const settled = await settleEffect(tx, key, result, !result.error, identity.claimToken);
          if (!settled) throw new EffectClaimLostError();
          return { status: "done", result };
        });
      } catch (err) {
        if (err instanceof EffectClaimLostError) return { status: "claim_lost", landed: false };
        throw err;
      }
    },

    async completeEffect(key, result, ok, claimToken) {
      if (hooks.beforeEffectComplete) await hooks.beforeEffectComplete(key);
      return settleEffect(db, key, result, ok, claimToken);
    },

    async touchDecision(decisionId, claimToken, leaseMs) {
      const rows = (await db
        .update(tutorAgentDecisions)
        .set({ leaseExpiresAt: new Date(Date.now() + leaseMs), updatedAt: new Date() })
        .where(
          and(
            eq(tutorAgentDecisions.id, decisionId),
            eq(tutorAgentDecisions.claimToken, claimToken),
            eq(tutorAgentDecisions.status, "in_progress"),
          ),
        )
        .returning({ id: tutorAgentDecisions.id })) as Array<{ id: string }>;
      return rows.length > 0;
    },

    async listDecisionEffects(decisionId) {
      // Filtered by the decision id only (the status filter is applied
      // here) so the table-identity test fakes, which match rows on the
      // bound parameters, serve the same rows the database does.
      const rows = (await db
        .select()
        .from(tutorAgentEffects)
        .where(eq(tutorAgentEffects.decisionId, decisionId))
        .orderBy(asc(tutorAgentEffects.createdAt))) as Array<Record<string, unknown>>;
      return rows
        .filter((r) => r.status === "done" || r.status === "pending")
        .map((r) => ({
          effectKey: String(r.effectKey),
          tool: String(r.tool),
          position: Number(r.position) || 0,
          status: r.status as "done" | "pending",
          result:
            r.result && typeof r.result === "object" ? (r.result as Record<string, unknown>) : {},
        }));
    },
  };

  async function isCurrentClaimHolder(decisionId: string, claimToken: string): Promise<boolean> {
    const rows = (await db
      .select({ id: tutorAgentDecisions.id })
      .from(tutorAgentDecisions)
      .where(
        and(
          eq(tutorAgentDecisions.id, decisionId),
          eq(tutorAgentDecisions.claimToken, claimToken),
          eq(tutorAgentDecisions.status, "in_progress"),
        ),
      )
      .limit(1)) as Array<{ id: string }>;
    return rows.length > 0;
  }

  function doneResult(row: Record<string, unknown>): EffectBeginResult {
    const result = row.result;
    return {
      status: "done",
      result: result && typeof result === "object" ? (result as Record<string, unknown>) : {},
    };
  }

  /** The same question, INSIDE a transaction and with the decision row
   *  locked, so a competitor's recovery serializes after this commit. */
  async function holdsClaimLocked(tx: any, decisionId: string, claimToken: string): Promise<boolean> {
    const rows = (await tx
      .select({ id: tutorAgentDecisions.id })
      .from(tutorAgentDecisions)
      .where(
        and(
          eq(tutorAgentDecisions.id, decisionId),
          eq(tutorAgentDecisions.claimToken, claimToken),
          eq(tutorAgentDecisions.status, "in_progress"),
        ),
      )
      .for("update")) as Array<{ id: string }>;
    return rows.length > 0;
  }

  /**
   * Fix round 4: the session's CURRENT write count for one cap, read under
   * the session row lock (`SELECT tutor_sessions … FOR UPDATE`, the lock
   * the finalize merges counters under, so this serializes with every
   * concurrent finalize and every other effect of the session):
   *   merged      `agent_state.writes[counter]` of the locked row;
   *   unmerged    this session's `done` ledger rows of the same tool whose
   *               decision is not `decided` yet (an overlapping turn that
   *               landed its row but has not finalized; an interrupted
   *               turn whose recovery will merge it), counted with the
   *               caller's own effective-write rule;
   *   reserved    (external effects only) `pending` rows of the same
   *               session and tool, whatever their decision's status and
   *               their age: an overlapping outbound call in flight, or a
   *               row ABANDONED by a decision that was since decided or
   *               failed without re-taking it (fix round 8, verify-7 F1:
   *               the POST may have landed with its ledger completion
   *               lost). Fix round 9 (verify-8 F1/F2) — WHICH of them
   *               count depends on the caller's OWN row:
   *                 fresh, or re-taken from a DEFINITIVE failure
   *                   (`possibly_landed = false`: nothing went out under
   *                   it yet) — EVERY other pending row, whatever its
   *                   `created_at`. Cap transactions serialize on the
   *                   session row lock and a refused caller settles its
   *                   own row `failed` under that lock, so of two
   *                   simultaneous fresh callers the first fence to run
   *                   sees the other's pending row and is refused, and the
   *                   second sees a definitive refusal and passes — never
   *                   both, never neither — however the two mintings'
   *                   transaction-start timestamps compare (a row
   *                   committed AFTER a competitor's fence ran can carry
   *                   the EARLIER `created_at`; it must not out-rank the
   *                   row that fence let out);
   *                 re-taken from a `pending` row or an ambiguous failure
   *                   (`possibly_landed = true`: its earlier attempt may
   *                   have landed) — only OLDER pending rows, ordered by
   *                   (created_at, effect_key), the row's FIRST minting.
   *                   Its re-send must go out (the service's key replay
   *                   resolves it) while the younger competitor, seeing
   *                   this row pending, is refused. A younger pending row
   *                   can only be one that has not run its own fence yet:
   *                   one that had would have seen this row (pending or
   *                   ambiguous throughout) and been refused. By the same
   *                   token a possibly-landed re-take whose own fence once
   *                   passed is never refused here (nothing that counts
   *                   can appear while it is pending); one that IS refused
   *                   never sent (its earlier holder died before its own
   *                   fence) and is settled with the plain refusal;
   *   ambiguous   (external effects only, fix round 5) `failed` rows of the
   *               same session and tool whose adapter THREW
   *               (`isAmbiguousExternalResult`): the call may have landed;
   *               reserved until the same identity is re-sent and settled.
   * The queries are shaped so the table-identity test fakes (which match
   * rows on the bound parameters) serve the same rows the database does:
   * one select per table filtered by equality, decision status looked up
   * per distinct decision id.
   */
  async function capCountLocked(
    tx: any,
    identity: EffectIdentity,
    key: string,
    cap: EffectApplyCap,
    external: boolean,
  ): Promise<number> {
    const [locked] = (await tx
      .select()
      .from(tutorSessions)
      .where(eq(tutorSessions.id, identity.sessionId))
      .for("update")) as Array<Record<string, unknown>>;
    let count = mergedWriteCount(locked?.agentState ?? null, cap.counter);
    const rows = (await tx
      .select()
      .from(tutorAgentEffects)
      .where(
        and(eq(tutorAgentEffects.sessionId, identity.sessionId), eq(tutorAgentEffects.tool, identity.tool)),
      )
      .orderBy(asc(tutorAgentEffects.createdAt))) as Array<Record<string, unknown>>;
    const mine = rows.find((r) => r.effectKey === key);
    // Fix round 9: the caller's own origin (see `beginEffect`). A row the
    // fence cannot see (never for a caller that holds the claim — the
    // minting committed before this transaction) is judged by the
    // conservative fresh rule.
    const minePossiblyLanded = mine?.possiblyLanded === true;
    const decisionStatus = new Map<string, string>();
    const statusOf = async (decisionId: string): Promise<string> => {
      const cached = decisionStatus.get(decisionId);
      if (cached !== undefined) return cached;
      const [d] = (await tx
        .select({ id: tutorAgentDecisions.id, status: tutorAgentDecisions.status })
        .from(tutorAgentDecisions)
        .where(eq(tutorAgentDecisions.id, decisionId))
        .limit(1)) as Array<{ id: string; status: string }>;
      const status = d ? String(d.status) : "decided";
      decisionStatus.set(decisionId, status);
      return status;
    };
    const stamp = (r: Record<string, unknown>): number =>
      r.createdAt instanceof Date ? r.createdAt.getTime() : Number(new Date(String(r.createdAt)).getTime()) || 0;
    const older = (r: Record<string, unknown>): boolean => {
      if (!mine) return false;
      const a = stamp(r);
      const b = stamp(mine);
      return a < b || (a === b && String(r.effectKey) < key);
    };
    for (const r of rows) {
      if (r.effectKey === key || r.sessionId !== identity.sessionId || r.tool !== identity.tool) continue;
      const result = r.result && typeof r.result === "object" ? (r.result as Record<string, unknown>) : {};
      if (r.status === "done") {
        if (!cap.counts(String(r.tool), result)) continue;
        if (typeof r.decisionId === "string" && (await statusOf(r.decisionId)) === "decided") continue;
        count += 1;
      } else if (external && r.status === "pending") {
        // A pending outbound row of this session/tool is a reservation
        // whatever its decision's status and its age:
        //   live       its decision in progress, the POST in flight;
        //   abandoned  (fix round 8, verify-7 F1) its decision was since
        //              decided or failed without re-taking it, or its
        //              holder's lease lapsed: the POST may have LANDED with
        //              the ledger completion lost, and a receipt-bound
        //              identity is never re-taken by a later decision.
        //              Reserved like a fix-5 ambiguous row — the cap
        //              under-shoots by one on this path, never over.
        // Fix round 9 (verify-8 F1/F2): it counts against a caller whose
        // own row provably sent nothing yet (fresh, or re-taken from a
        // definitive failure) WHATEVER its created_at — of two
        // simultaneous fresh callers the first fence to run is refused
        // and settles its row under the session lock, the second passes.
        // Only a possibly-landed re-take ignores YOUNGER pending rows
        // (they have not run their fence yet, and will be refused by this
        // row) so its re-send can go out once and resolve by key replay.
        if (!minePossiblyLanded || older(r)) count += 1;
      } else if (external && r.status === "failed" && isAmbiguousExternalResult(result)) {
        // Fix round 5 (verify-4 F1): an outbound call that THREW may have
        // landed on the service — unresolved until the same identity is
        // re-sent and settled. Reserved whatever its age and whether its
        // decision was since decided (that decision merged nothing for
        // it): the cap under-shoots by one on this path, never over.
        count += 1;
      }
    }
    return count;
  }

  /**
   * Settle one ledger row — only while it is still `pending`, and, when a
   * claim token is given, only while that token is BOTH the row's holder
   * and the decision's current claim. Resolves true when a row changed.
   */
  async function settleEffect(
    handle: any,
    key: string,
    result: Record<string, unknown>,
    ok: boolean,
    claimToken: string | undefined,
  ): Promise<boolean> {
    const conditions = [eq(tutorAgentEffects.effectKey, key), eq(tutorAgentEffects.status, "pending")];
    if (claimToken !== undefined) {
      conditions.push(eq(tutorAgentEffects.claimToken, claimToken));
      conditions.push(
        sql`EXISTS (SELECT 1 FROM tutor_agent_decisions d WHERE d.id = ${tutorAgentEffects.decisionId} AND d.claim_token = ${tutorAgentEffects.claimToken} AND d.status = 'in_progress')`,
      );
    }
    const rows = (await handle
      .update(tutorAgentEffects)
      .set({ status: ok ? "done" : "failed", result, completedAt: new Date() })
      .where(and(...conditions))
      .returning({ id: tutorAgentEffects.id })) as Array<{ id: string }>;
    return rows.length > 0;
  }

  return { ...base, ...records };
}
