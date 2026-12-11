import type { FastifyInstance } from "fastify";
import { appendAudit,adminAuditLog,type Database } from "@aivo/db";
import { Permission,hasEffectivePermission } from "@aivo/security";
import { requireCurriculumSourcesCapability } from "./platform-curriculum-sources.js";
import { curriculumMetrics } from "../lib/intel-curriculum.js";

/** Owner-only aggregate. No descriptor, license, actor or record leaves this route. */
export async function registerIntelCurriculumSummary(app:FastifyInstance) {
  const db=(app as FastifyInstance & {db:Database}).db;
  const calls = new Map<string,number[]>();
  app.get("/api/platform/curriculum-sync/pipeline-summary",{exposeHeadRoute:false},async (req,reply) => {
    reply.header("cache-control","private, no-store");
    const actor=await requireCurriculumSourcesCapability(req,reply);
    if (!actor) return;
    if (actor.tenantId || actor.act || actor.role !== "PLATFORM_ADMIN" || !hasEffectivePermission(actor.role,actor.permissions,Permission.PlatformRead))
      return reply.code(403).send({error:"forbidden"});
    if (req.body !== undefined || Object.keys(req.query as object).length) return reply.code(400).send({error:"invalid_request"});
    const now=Date.now();
    const recent=(calls.get(actor.sub) ?? []).filter(t=>t>now-60000);
    if (recent.length>=30) return reply.code(429).send({error:"rate_limited"});
    calls.set(actor.sub,[...recent,now]);
    const compliance=hasEffectivePermission(actor.role,actor.permissions,Permission.ComplianceRead);
    try {
      const metrics=await curriculumMetrics(async query=>db.execute(query),compliance);
      await appendAudit(db,"admin_audit_log",adminAuditLog,{
        action:"platform.intel.curriculum_summary.read",actorId:actor.sub,actorEmail:actor.email ?? "",
        actorRole:actor.role,tenantId:null,onBehalfOfId:null,resourceType:"curriculum_pipeline",
        resourceId:null,details:{requestId:req.id,compliance,reported:Object.keys(metrics).filter(k=>metrics[k as keyof typeof metrics])},
        ipAddress:req.ip,userAgent:null,
      });
      return {metrics};
    } catch {return reply.code(503).send({error:"summary_unavailable"});}
  });
}
