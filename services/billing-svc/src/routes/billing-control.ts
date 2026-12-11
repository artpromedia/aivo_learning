import type { FastifyInstance } from "fastify";
import { appendAudit, auditEvents } from "@aivo/db";
import { verifyJWT, type JWTPayload } from "@aivo/security";
import type { Permission } from "@aivo/security/permissions";
import { sql } from "drizzle-orm";
import { requireBillingSupportReason } from "../lib/support-read.js";
import {
  digest, parseHeaders, permitted, readEnvelope, rows, validQuery, type Store, type CommandContext,
} from "../lib/billing-control.js";

type Parser<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };
type Definition<P extends {tenantId: string}, C extends {action: string}> = {
  path: string; readKey: string; prefix: string; params: Parser<P>; command: Parser<C>;
  permissions: Permission[]; writes: Permission[];
  read(db: Store, params: P): Promise<unknown>;
  check(db: Store, params: P, command: C, ctx: CommandContext): Promise<{status:number;code:string;body?:unknown}>;
};

export function billingControl<P extends {tenantId:string}, C extends {action:string}>(
  app: FastifyInstance, db: any, config: Definition<P,C>,
) {
  if (process.env.AIVO_PLATFORM_CONTROL_PLANE_V2 !== "true") return;
  app.route({
    method: ["GET","POST"], url: config.path, bodyLimit: 16384, exposeHeadRoute: false,
    handler: async (req, reply) => {
      reply.header("cache-control","private, no-store");
      const post = req.method === "POST";
      const params = config.params.safeParse(req.params);
      const cmd = config.command.safeParse(req.body);
      const proof = parseHeaders(req.headers);
      const action = !post ? config.readKey : config.prefix + (cmd.success ? cmd.data.action : "invalid");
      const fail = (status: number, code: string) => reply.code(status).send(post ? {code} :
        readEnvelope(config.readKey, status === 401 || status === 403 ? "permission_limited" : "unavailable", null, code));
      let user: JWTPayload | null = null;
      const bearer = req.headers.authorization;
      if (bearer?.startsWith("Bearer ")) {
        try { user = await verifyJWT(bearer.slice(7).trim()); } catch { user = null; }
      }
      const actor = user;
      const audit = (tx: any, outcome:string) => appendAudit(tx, "audit_events", auditEvents, {
        tenantId: null, userId: actor?.sub ?? null, eventType: action,
        resourceType: post ? "billing.control.command" : "billing.control.read",
        resourceId: null, details: { outcome, requestId:req.id, target: params.success ? digest(params.data) : null },
      });
      const refuse = async (status:number, code:string) => {
        await audit(db,code);
        return fail(status,code);
      };
      try {
        if (!actor) return await refuse(401,"unauthorized");
        if (!permitted(actor,post ? [...config.permissions,...config.writes] : config.permissions))
          return await refuse(403,"permission_denied");
        if (!validQuery(req.query) || !params.success || (!post && req.body !== undefined))
          return await refuse(400,"invalid_request");
        if (post && (!cmd.success || !proof.success)) return await refuse(400,"invalid_command");
        const tenantId = params.data.tenantId;
        if (actor.tenantId && actor.tenantId !== tenantId) return await refuse(403,"permission_denied");
        const allowed = await db.transaction(async (tx: Store) => {
          const lane = post ? "billing.control.command" : "billing.control.read";
          await tx.execute(sql`SET LOCAL lock_timeout='400ms'`);
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${actor.sub+lane}))`);
          const [count] = await rows<{n:number}>(tx,sql`SELECT count(*)::int AS n FROM audit_events
            WHERE user_id=${actor.sub}::uuid AND resource_type=${lane} AND created_at>now()-interval '1 minute'
            AND details->>'outcome'='requested'`);
          const ok = count.n < (post ? 5 : 30);
          await audit(tx,ok ? "requested" : "rate_limited");
          return ok;
        });
        if (!allowed) return fail(429,"rate_limited");
        if (!post && !await requireBillingSupportReason(db,req,reply,actor,{tenantId,resource:config.readKey})) return;
        const result = await db.transaction(async (tx: Store) => {
          await tx.execute(post ? sql`SET LOCAL statement_timeout='3000ms'` : sql`SET LOCAL statement_timeout='1500ms'`);
          if (!post) {
            const body = await config.read(tx,params.data);
            await audit(tx,"read");
            return { status:200,body };
          }
          if (!cmd.success || !proof.success) throw new Error("invalid_command");
          const fingerprint = digest([actor.sub,actor.sid,action,params.data,cmd.data,proof.data.expectedVersion]);
          const response = await config.check(tx,params.data,cmd.data,{actor,action,proof:proof.data,fingerprint});
          await audit(tx,response.code);
          return { status:response.status,body:response.body ?? { code:response.code } };
        });
        return reply.code(result.status).send(result.body);
      } catch {
        return fail(503,"owner_or_audit_unavailable");
      }
    },
  });
}
