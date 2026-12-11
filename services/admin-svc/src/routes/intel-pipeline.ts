import type { FastifyInstance } from "fastify";
import { platformPipelineQuerySchema } from "@aivo/admin-contracts";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";
import { pipelineRead, identityProjection } from "../lib/intel-pipeline.js";
import { intelReader } from "../lib/intel-read.js";

export async function registerIntelPipelineRoutes(app:FastifyInstance) {
  const read = intelReader(app,"pipeline");
  app.get("/api/admin-svc/platform/intel/pipeline", {
    preHandler:requirePlatformPermissionPolicy, exposeHeadRoute:false,
  },async (req,reply) => read(req,reply,async actor => {
    if (!platformPipelineQuerySchema.safeParse(req.query).success) return null;
    const body=await pipelineRead(actor,()=>identityProjection(req.headers.authorization));
    return {body,outcomes:Object.fromEntries(body.stages.map(({stage,result})=>[stage,result.state]))};
  }));
}
