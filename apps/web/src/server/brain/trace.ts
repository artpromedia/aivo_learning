/**
 * Unified decision-trace writer. Legacy split this across tutor_decision_traces (per turn) and
 * profile_recommendations_v2 (per profile change); we unify into one {signal, profile, rule
 * (+confidence), action, outcome} record (IMPROVEMENT #2). This is the real engine output behind
 * StandardsProgress's decision-trace tab — never a fabricated log.
 */
import type { Db } from "../db/client";
import { decisionTraces } from "../db/schema";
import { publish } from "../events/bus";
import { EVENTS } from "../events/types";

export interface TraceStage { stage: string; kind: "signal" | "profile" | "rule" | "action"; title: string; detail: string; }

export interface TraceInput {
  tenantId: string;
  learnerId: string;
  subject?: string;
  decision: string;
  signal: TraceStage;
  profile: TraceStage;
  rule: TraceStage & { name: string; threshold: string; confidence: number };
  action: TraceStage;
  outcome?: Record<string, unknown>;
  confidence: number;
  sourceEventIds?: string[];
}

export async function writeTrace(db: Db, input: TraceInput) {
  const [row] = await db.insert(decisionTraces).values({
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    subject: input.subject ?? "",
    decision: input.decision,
    signal: input.signal,
    profile: input.profile,
    rule: input.rule,
    action: input.action,
    outcome: input.outcome ?? {},
    confidence: input.confidence,
    sourceEventIds: input.sourceEventIds ?? [],
  }).returning();

  await publish(db, { type: EVENTS.DECISION_TRACED, tenantId: input.tenantId, subjectId: input.learnerId, source: "brain", payload: { traceId: row.id, subject: input.subject ?? "" } });
  return row;
}
