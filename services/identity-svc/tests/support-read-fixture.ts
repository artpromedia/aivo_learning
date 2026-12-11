import { randomUUID } from "node:crypto";
import type { FastifyRequest } from "fastify";
import { signJWT, type WorkforceContext } from "@aivo/security";

export async function assigned(role = "SUPPORT", permissions = ["support:read","learner:read","impersonation:start"]) {
  const staffId=randomUUID(),sessionId=randomUUID(),assignmentId=randomUUID(),caseId=randomUUID();
  const learnerId=randomUUID(),subject=randomUUID(),tenant=randomUUID();
  const scopeKeys=["case:"+caseId];
  const token = await signJWT({sub:staffId,sid:sessionId,role,permissions,aud:"aivo:workforce",workforceRealm:"workforce.v1",token_use:"access"});
  const now=Date.now(),policyVersion="workforce.v1";
  const ctx: WorkforceContext = {
    principal:{realm:"workforce",staffId,sessionId,assignmentId,epoch:4,policyVersion,authenticatedAtMs:now-400000,
      lastActiveAtMs:now-100,expiresAtMs:now+600000,mfaAtMs:now-100,phishingResistant:true,active:true},
    assignment:{id:assignmentId,staffId,role:"support",currentEpoch:4,policyVersion,active:true,startsAtMs:now-500000,
      expiresAtMs:null,kind:"permanent",scopeKeys,permissions:["learners.view","supportCases.view","viewAs.view","viewAs.create"]},
    scopeKeys,
  };
  const req={headers:{authorization:"Bearer "+token},query:{}} as FastifyRequest;
  const audit=[{receipt:{eventHash:"recorded"}}];
  const txFor = (...reads:unknown[]) => ({execute:async () => {
    if (!reads.length) throw new Error("unexpected read");
    return reads.shift();
  }});
  return {ctx,req,audit,txFor,role,caseId,learnerId,subject,tenant};
}
