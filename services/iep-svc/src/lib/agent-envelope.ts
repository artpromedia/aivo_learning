/**
 * `EnvelopeResolver` — binds every agent turn to the exact plan/version/pack
 * state it was computed against, and resolves the tenant AI-policy kill
 * switch. No model identifier is hardcoded (`IEP_AGENT_MODEL` names the
 * REQUESTED model only — the served identity is stamped by ai-svc's
 * response and never trusted from the request side).
 */
import { and, eq } from "drizzle-orm";
import { spedAgentSessions, spedIepPlans, spedIepVersions, type Database } from "@aivo/db";
import type { AgentTurnRequest, AgentResponseEnvelope } from "@aivo/iep-contracts";
import type { EnvelopeResolver } from "../domain/agent/orchestrator.js";

const IEP_AGENT_MODEL = process.env.IEP_AGENT_MODEL || "unset";
const IEP_AGENT_MODEL_VERSION = process.env.IEP_AGENT_MODEL_VERSION || "unset";
const IEP_AGENT_PROFILE_VERSION = process.env.IEP_AGENT_PROFILE_VERSION || "1";
const IEP_AGENT_PROMPT_VERSION = process.env.IEP_AGENT_PROMPT_VERSION || "unversioned";
const DEPLOYMENT_ID = process.env.AIVO_DEPLOYMENT_ID || "deployment-id-unset";
const CONTRACTS_VERSION = process.env.IEP_CONTRACTS_VERSION || "1.0.0";

/**
 * Tenant/service AI policy kill switch. This wave has no per-tenant policy
 * table wired to iep-svc — `IEP_AGENT_MODEL_TURNS_ENABLED` is a
 * SERVICE-WIDE env flag (default enabled). Flagged in the wave-2 report: a
 * true per-tenant policy read is the natural follow-up once a tenant
 * settings table is in scope for this service.
 */
function modelTurnsEnabled(): boolean {
  return (process.env.IEP_AGENT_MODEL_TURNS_ENABLED ?? "true").toLowerCase() !== "false";
}

export function buildEnvelopeResolver(db: Database, sessionId: string): EnvelopeResolver {
  return {
    async resolve(request: AgentTurnRequest): Promise<{ envelope: AgentResponseEnvelope; staleBase: boolean; modelTurnsEnabled: boolean }> {
      const [session] = await db.select().from(spedAgentSessions).where(eq(spedAgentSessions.id, sessionId));
      if (!session) throw new Error(`agent session ${sessionId} not found`);
      const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, session.planId ?? ""));
      if (!plan) throw new Error(`plan for agent session ${sessionId} not found`);
      const [activeVersion] = await db
        .select()
        .from(spedIepVersions)
        .where(and(eq(spedIepVersions.planId, plan.id), eq(spedIepVersions.state, "active")));

      const activeVersionId = activeVersion?.id ?? request.baseVersionId;
      const envelope: AgentResponseEnvelope = {
        tenantId: session.tenantId,
        districtId: session.districtId,
        schoolId: session.schoolId,
        learnerId: session.learnerId,
        audience: request.audience,
        mode: request.mode,
        planId: plan.id,
        baseVersionId: request.baseVersionId,
        activeVersionId,
        compliancePackVersionId: plan.compliancePackVersionId ?? undefined,
        agentProfileVersion: IEP_AGENT_PROFILE_VERSION,
        promptVersion: IEP_AGENT_PROMPT_VERSION,
        model: IEP_AGENT_MODEL,
        modelVersion: IEP_AGENT_MODEL_VERSION,
        deploymentId: DEPLOYMENT_ID,
        hostingMode: "hosted",
        contractsVersion: CONTRACTS_VERSION,
        dataFreshAsOf: new Date().toISOString(),
        correlationId: request.sessionId,
      };

      return {
        envelope,
        staleBase: !!activeVersion && request.baseVersionId !== activeVersion.id,
        modelTurnsEnabled: modelTurnsEnabled(),
      };
    },
  };
}
