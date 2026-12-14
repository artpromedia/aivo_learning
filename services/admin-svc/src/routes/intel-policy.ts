import type { FastifyInstance } from "fastify";
import { platformPolicyQuerySchema } from "@aivo/admin-contracts";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";
import { policySummary, type PolicyBinding } from "../lib/intel-policy.js";
import { intelReader } from "../lib/intel-read.js";

export async function registerIntelPolicyRoutes(app:FastifyInstance, binding?:PolicyBinding) {
  const read = intelReader(app,"policy");
  app.get("/api/admin-svc/platform/intel/policy", {
    preHandler:requirePlatformPermissionPolicy, exposeHeadRoute:false,
  }, async (req, reply) => read(req,reply,async () => {
    if (!platformPolicyQuerySchema.safeParse(req.query).success) return null;
    const body = await policySummary(binding);
    return {body,outcomes:{planner:body.planner.state,ranker:body.ranker.state}};
  }));
}
