/**
 * `TurnStore` over `sped_agent_sessions` / `sped_agent_turns`.
 *
 * `sped_agent_turns` has no free-text scratchpad column — `persist` writes
 * exactly the reproducible record `domain/agent/orchestrator.ts` assembles
 * (envelope, receipts, reason codes, a concise explanation) plus the FULL
 * VALIDATED response as rendered to the user (`response` jsonb — the replay
 * source and the content typed artifact actions are built from) and, on
 * model-backed turns, the REQUESTED serving identity beside the served one
 * the envelope carries (`requested_identity`, F07-B). Nothing else is
 * stored, structurally ruling out hidden chain-of-thought storage: the
 * response column is the already-user-visible output, post validation
 * gates, never raw model output.
 */
import { and, eq } from "drizzle-orm";
import { spedAgentTurns, spedAgentSessions, type Database } from "@aivo/db";
import type { AgentServingIdentity, AgentTurnRecord, AgentTurnResponse } from "@aivo/iep-contracts";
import type { StoredTurn, TurnStore } from "../domain/agent/orchestrator.js";
import { contentHashOf } from "./canonical-json.js";

export function buildAgentTurnStore(db: Database, sessionId: string, scope: { tenantId: string; districtId: string; schoolId: string; learnerId: string }): TurnStore {
  return {
    async findByRequestKey(sid, requestKey): Promise<StoredTurn | null> {
      const [row] = await db
        .select()
        .from(spedAgentTurns)
        .where(and(eq(spedAgentTurns.sessionId, sid), eq(spedAgentTurns.requestKey, requestKey)));
      if (!row) return null;
      const requestedIdentity = row.requestedIdentity as AgentServingIdentity | null;
      return {
        record: {
          id: row.id,
          sessionId: row.sessionId,
          envelope: row.envelope as AgentTurnRecord["envelope"],
          request: { input: row.input, mode: row.mode as AgentTurnRecord["request"]["mode"], audience: row.audience as AgentTurnRecord["request"]["audience"], requestKey: row.requestKey },
          state: row.state as AgentTurnRecord["state"],
          action: row.action as AgentTurnRecord["action"],
          citedEvidenceIds: row.citedEvidenceIds as string[],
          toolReceipts: row.toolReceipts as AgentTurnRecord["toolReceipts"],
          reasonCodes: row.reasonCodes as AgentTurnRecord["reasonCodes"],
          explanation: row.explanation,
          refusalCode: row.refusalCode as AgentTurnRecord["refusalCode"],
          policyVerdicts: row.policyVerdicts as AgentTurnRecord["policyVerdicts"],
          createdArtifacts: row.createdArtifacts as AgentTurnRecord["createdArtifacts"],
          createdAt: row.createdAt.toISOString(),
          ...(requestedIdentity ? { requestedIdentity } : {}),
        },
        response: (row.response as AgentTurnResponse | null) ?? null,
      };
    },
    async persist(record: AgentTurnRecord, response: AgentTurnResponse) {
      await db.insert(spedAgentTurns).values({
        id: record.id,
        tenantId: scope.tenantId,
        districtId: scope.districtId,
        schoolId: scope.schoolId,
        learnerId: scope.learnerId,
        sessionId,
        requestKey: record.request.requestKey,
        envelope: record.envelope,
        input: record.request.input,
        mode: record.request.mode,
        audience: record.request.audience,
        state: record.state,
        action: record.action,
        citedEvidenceIds: record.citedEvidenceIds,
        toolReceipts: record.toolReceipts,
        reasonCodes: record.reasonCodes,
        explanation: record.explanation,
        refusalCode: record.refusalCode,
        policyVerdicts: record.policyVerdicts,
        createdArtifacts: response.createdArtifacts,
        deterministicFallback: response.deterministicFallback,
        // The validated, already-rendered response — replay + typed-action source.
        response,
        // Requested vs served identity, never conflated (model-backed turns only).
        requestedIdentity: record.requestedIdentity ?? null,
      });
      // Keep the session's updatedAt fresh — a lightweight "last activity" signal.
      await db.update(spedAgentSessions).set({ updatedAt: new Date() }).where(eq(spedAgentSessions.id, sessionId));
    },
    newId() {
      return crypto.randomUUID();
    },
    now() {
      return new Date().toISOString();
    },
    contentHash(content) {
      return contentHashOf(content);
    },
  };
}
