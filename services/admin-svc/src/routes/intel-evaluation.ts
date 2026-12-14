import type { FastifyInstance } from "fastify";
import { platformEvaluationQuerySchema } from "@aivo/admin-contracts";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";
import { evaluationPage, type RegistryBinding } from "../lib/intel-evaluation.js";
import { intelReader } from "../lib/intel-read.js";

export async function registerIntelEvaluationRoutes(app:FastifyInstance,binding?:RegistryBinding) {
  const read = intelReader(app,"evaluation_registry");
  app.get("/api/admin-svc/platform/intel/evaluation-registry",{
    preHandler:requirePlatformPermissionPolicy,exposeHeadRoute:false,
  },async (req,reply) => read(req,reply,async actor => {
    const query = platformEvaluationQuerySchema.safeParse(req.query);
    if (!query.success) return null;
    const body = await evaluationPage(query.data,actor,binding);
    return body && {body,outcomes:{[body.section]:body.result.state}};
  }));
}
