/**
 * Brain-state commands to brain-svc (CC-08 — canonical write authority).
 *
 * learning-svc used to write brain_states directly from two places
 * (the scaffold ladder fold in lesson-shell.ts and the session mastery fold
 * in completion-rollup.ts). brain-svc OWNS brain_states; learning-svc only
 * OBSERVES. Every brain mutation this service needs now travels as a typed
 * command through the outbox table (`adaptive_event_outbox`) and
 * brain-svc's inbox adjudicates it: de-duplicated on the idempotency key,
 * replayed in observed order so duplicate / out-of-order deliveries
 * converge, and written with a monotonic `state_seq`.
 *
 * Atomicity, stated honestly: in learning-svc the enqueue is an IDEMPOTENT
 * OUTBOX ENQUEUE ADJACENT TO the session write — separate statements on
 * the same connection, NOT one database transaction (sessions.ts awaits
 * the fold enqueue before its `lessonSessions` update; lesson-shell.ts
 * enqueues the scaffold command after its plan-row update). A crash
 * between the two leaves either a command with no COMPLETED row (harmless:
 * the owner folds evidence that was genuinely observed) or a COMPLETED row
 * with no command (the reconciliation report shows the projection gap and
 * the next completion on the session replays under the same idempotency
 * key). recommendation-svc is the one producer that enqueues inside the
 * same transaction as its governed-profile revision.
 *
 * The payload carries EVIDENCE plus this service's proposal; the owner
 * recomputes with the same pure fold and its own computation wins.
 */
import {
  OWNER_COMMAND_TARGETS,
  enqueueOwnerCommand,
  type OutboxDbLike,
} from "@aivo/db";
import type { ScaffoldLevels, SessionSkillEvidence } from "./scaffold-fading.js";

const SERVICE_NAME = "learning-svc";

/**
 * Closed provenance vocabulary for a mastery-projection fold. Only evidence
 * THIS SERVER graded may move the projection:
 *   - `server_verified` — stage items re-graded against the answer keys the
 *     session served (mastery-observation-contract.ts);
 *   - `lesson_shell`    — the shell's server-graded step outcomes.
 * Client-claimed correctness (legacy `correctAnswers/attemptedAnswers`
 * counts, an advisory `correct` flag on an item without a key, the
 * beat-progress telemetry cursor) is NOT in this list and can never be
 * enqueued; brain-svc's inbox refuses the same vocabulary independently.
 */
export const MASTERY_EVIDENCE_SOURCES = ["server_verified", "lesson_shell"] as const;
export type MasteryEvidenceSource = (typeof MASTERY_EVIDENCE_SOURCES)[number];

export function isMasteryEvidenceSource(value: unknown): value is MasteryEvidenceSource {
  return (MASTERY_EVIDENCE_SOURCES as readonly unknown[]).includes(value);
}

export interface BrainCommandReceipt {
  enqueued: boolean;
  outboxId?: string;
  idempotencyKey: string;
  /** Why nothing was enqueued (closed): empty evidence or client-claimed provenance. */
  refusedReason?: "no_evidence" | "client_claimed_source";
}

/** Idempotency key for a session's scaffold-evidence command (one per session). */
export function scaffoldCommandKey(sessionId: string): string {
  return `brain-cmd:scaffold:${sessionId}`;
}

/** Idempotency key for a session's mastery-projection fold (one per session+subject). */
export function masteryFoldCommandKey(sessionId: string, subjectKey: string): string {
  return `brain-cmd:mastery-fold:${sessionId}:${subjectKey}`;
}

/**
 * `brain.scaffold.apply_evidence`: per-skill attempted / correct / supports
 * counts from the graded shell steps, the difficulty band the initial rung
 * derives from, and (as a proposal only) the ladder this service computed.
 */
export async function enqueueScaffoldEvidenceCommand(
  db: OutboxDbLike,
  input: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    difficultyBand: string;
    evidence: SessionSkillEvidence[];
    proposedNext?: ScaffoldLevels;
    observedAt: Date;
    correlationId?: string;
  },
): Promise<BrainCommandReceipt> {
  const evidence = input.evidence.filter((e) => e.attempted > 0);
  if (evidence.length === 0) {
    return {
      enqueued: false,
      idempotencyKey: scaffoldCommandKey(input.sessionId),
      refusedReason: "no_evidence",
    };
  }
  const result = await enqueueOwnerCommand(db, {
    target: OWNER_COMMAND_TARGETS.brainStateCommands,
    commandType: "brain.scaffold.apply_evidence",
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    sourceService: SERVICE_NAME,
    sourceEventId: input.sessionId,
    observedAt: input.observedAt,
    payload: {
      difficultyBand: input.difficultyBand,
      evidence: evidence.map((e) => ({
        skillCode: e.skillCode,
        attempted: e.attempted,
        correct: e.correct,
        supports: e.supports,
      })),
      ...(input.proposedNext ? { proposedNext: input.proposedNext } : {}),
      sessionId: input.sessionId,
    },
    idempotencyKey: scaffoldCommandKey(input.sessionId),
    correlationId: input.correlationId,
  });
  return { enqueued: result.enqueued, outboxId: result.id, idempotencyKey: result.idempotencyKey };
}

/**
 * `brain.mastery_projection.fold`: the session's SERVER-GRADED correctness
 * evidence for the per-subject mastery projection (family dashboard read).
 * brain-svc applies the shared EWMA — or, when mastery-svc holds canonical
 * rows for the subject, supersedes the fold with the canonical aggregate.
 * A source outside MASTERY_EVIDENCE_SOURCES is refused here (nothing is
 * enqueued) — client-claimed correctness has no path to the owner.
 *
 * Two subject keys travel on purpose: `subjectKey` is the PROJECTION key
 * (`brain_states.mastery_levels[<family key>]` — the vocabulary the family
 * dashboard reads: `math`, `ela`, `sel`, …) and `canonicalSubjectKey` is
 * the key mastery-svc uses for `learner_skill_mastery.subject`
 * (@aivo/scoring canonicalSubjectKey: `math`, `reading`, `social`, …). The
 * owner writes the projection under the former and looks up canonical
 * precedence under the latter, so an ELA session is superseded by the
 * canonical `reading` rows instead of silently never matching.
 */
export async function enqueueMasteryProjectionFoldCommand(
  db: OutboxDbLike,
  input: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    subjectKey: string;
    /** mastery-svc's subject key for the same session (defaults to subjectKey). */
    canonicalSubjectKey?: string;
    topic?: string;
    correct: number;
    attempted: number;
    source: MasteryEvidenceSource;
    proposedSubjectAfter?: number;
    observedAt: Date;
    correlationId?: string;
  },
): Promise<BrainCommandReceipt> {
  const key = masteryFoldCommandKey(input.sessionId, input.subjectKey);
  if (!isMasteryEvidenceSource(input.source)) {
    return { enqueued: false, idempotencyKey: key, refusedReason: "client_claimed_source" };
  }
  if (!(input.attempted > 0) || input.correct < 0 || input.correct > input.attempted) {
    return { enqueued: false, idempotencyKey: key, refusedReason: "no_evidence" };
  }
  const result = await enqueueOwnerCommand(db, {
    target: OWNER_COMMAND_TARGETS.brainStateCommands,
    commandType: "brain.mastery_projection.fold",
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    sourceService: SERVICE_NAME,
    sourceEventId: input.sessionId,
    observedAt: input.observedAt,
    payload: {
      subjectKey: input.subjectKey,
      canonicalSubjectKey: input.canonicalSubjectKey ?? input.subjectKey,
      ...(input.topic ? { topic: input.topic } : {}),
      correct: Math.floor(input.correct),
      attempted: Math.floor(input.attempted),
      source: input.source,
      ...(input.proposedSubjectAfter !== undefined
        ? { proposedSubjectAfter: input.proposedSubjectAfter }
        : {}),
      sessionId: input.sessionId,
    },
    idempotencyKey: key,
    correlationId: input.correlationId,
  });
  return { enqueued: result.enqueued, outboxId: result.id, idempotencyKey: result.idempotencyKey };
}
