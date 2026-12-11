import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { hasPlatformCapability, Permission } from "@aivo/security";
import { controlActor } from "./control-plane.js";
import { logAuditEvent } from "../routes/audit.js";

export type IntelActor = NonNullable<ReturnType<typeof controlActor>>;
type Kind = "policy" | "evaluation_registry" | "pipeline";

export function mayReadIntel(actor: IntelActor, kind: Kind): boolean {
  return !actor.tenantId && ["PLATFORM_ADMIN","DEVOPS","ENGINEERING","SECURITY"].includes(actor.role)
    && actor.has(Permission.PlatformRead)
    && (kind === "pipeline" || (actor.has(Permission.AiRead)
      && hasPlatformCapability(actor, "model_program.read")));
}

/** Per-operator moving window. The registry and policy each have a separate quota.
 * Only outcome codes and stage names enter the audit, never source payloads. */
export function intelReader(app: FastifyInstance, kind: Kind) {
  const calls = new Map<string,number[]>();
  const limit = kind === "pipeline" ? 30 : 20;
  return async function read(req: FastifyRequest, reply: FastifyReply,
    execute: (actor: IntelActor) => Promise<{ body: unknown; outcomes: Record<string,string> } | null>,
  ) {
    reply.header("cache-control","private, no-store");
    const actor = controlActor(req);
    if (!actor) return reply.code(403).send({error:"forbidden"});
    const audit = async (outcomes:Record<string,string>) => {
      await logAuditEvent((app as FastifyInstance & {db:unknown}).db,{
        action:"platform.intel." + kind + ".read", actorId:actor.sub, actorRole:actor.role,
        actorEmail:(req as FastifyRequest & {user?:{email?:string}}).user?.email ?? "",
        resourceType:"intel." + kind, details:{requestId:req.id, outcomes},
      });
    };
    try {
      if (!mayReadIntel(actor,kind)) {
        await audit({result:"permission_limited"});
        return reply.code(403).send({error:"forbidden"});
      }
      const now = Date.now();
      for (const [sub, window] of calls) if (window[window.length-1] <= now-60000) calls.delete(sub);
      const recent = (calls.get(actor.sub) ?? []).filter(t => t > now-60000);
      if (recent.length >= limit) {
        await audit({result:"rate_limited"});
        return reply.header("retry-after","60").code(429).send({error:"rate_limited"});
      }
      calls.set(actor.sub,[...recent,now]);
      const result = req.body === undefined ? await execute(actor) : null;
      if (!result) {
        await audit({result:"invalid_request"});
        return reply.code(400).send({error:"invalid_request"});
      }
      await audit(result.outcomes);
      return reply.send(result.body);
    } catch {
      return reply.code(503).send({error:"intel_read_unavailable"});
    }
  };
}
