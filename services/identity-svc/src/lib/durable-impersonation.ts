import { clerkBackendClient } from "./clerk/client.js";
import { clerkConfig } from "./clerk/config.js";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";
import { hasPlatformCapability } from "@aivo/security";
import { isMinorLearner } from "./learner-grade.js";
import type {
  ImpersonationSession,
  ImpersonationStore,
} from "./impersonation-store.js";

const rows = (result: any): any[] =>
  Array.isArray(result) ? result : result.rows;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export class SupportAccessError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
  ) {
    super(code);
  }
}
function session(row: any): ImpersonationSession {
  return {
    id: row.id,
    actorId: row.actor_id,
    subjectId: row.subject_id,
    tenantId: row.tenant_id,
    startedAt: new Date(row.started_at).toISOString(),
    endsAt: new Date(row.ends_at).toISOString(),
    endedAt: row.ended_at ? new Date(row.ended_at).toISOString() : null,
    reason: row.reason,
    allowWrites: false,
    consentBasis: row.consent_basis,
    ip: row.ip,
    ua: row.ua,
    justificationTicketId: row.justification_ticket_id,
    consentId: row.consent_id,
    actorAuthSessionId: row.actor_auth_session_id,
  };
}

export interface SupportSessionDependencies {
  clerkSession?: (
    id: string,
  ) => Promise<{
    id: string;
    userId: string;
    status: string;
    expireAt: number;
    actor?: unknown;
  }>;
}
async function liveClerkSession(id: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      clerkBackendClient().sessions.getSession(id),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new SupportAccessError(503, "support_actor_verifier_unavailable"),
            ),
          2500,
        );
      }),
    ]);
  } catch {
    throw new SupportAccessError(503, "support_actor_verifier_unavailable");
  } finally {
    if (timer) clearTimeout(timer);
  }
}
/** AIVO role/link state and the actual authentication authority are both live. */
export async function assertSupportActorSession(
  db: any,
  actorId: string,
  sid: string,
  deps: SupportSessionDependencies = {},
) {
  if (sid.startsWith("clerk:")) {
    const id = sid.slice(6),
      cfg = clerkConfig();
    if (!/^sess_[A-Za-z0-9]+$/.test(id) || cfg.mode === "legacy" || !cfg.issuer)
      throw new SupportAccessError(401, "support_actor_session_inactive");
    const current = await (deps.clerkSession ?? liveClerkSession)(id);
    if (
      current.id !== id ||
      current.status !== "active" ||
      !Number.isFinite(current.expireAt) ||
      current.expireAt <= Date.now() ||
      current.actor
    )
      throw new SupportAccessError(401, "support_actor_session_inactive");
    const link = rows(
      await db.execute(
        sql`SELECT 1 FROM identity_links WHERE user_id=${actorId}::uuid AND provider='clerk' AND issuer=${cfg.issuer} AND external_id=${current.userId} AND status='active' FOR SHARE`,
      ),
    );
    if (!link.length)
      throw new SupportAccessError(401, "support_actor_session_inactive");
  } else {
    const auth = rows(
      await db.execute(
        sql`SELECT 1 FROM sessions WHERE id::text=${sid} AND user_id=${actorId}::uuid AND expires_at>now() FOR SHARE`,
      ),
    );
    if (!auth.length)
      throw new SupportAccessError(401, "support_actor_session_inactive");
  }
}

/** A case participant and the support grant must still refer to this exact subject and tenant.
 * A reporter's relationship to another subject is not inferred from a shared district. */
async function assertWorkforceCase(tx:any,actor:string,sid:string,caseId:string|null|undefined,subject:string,tenant:string) {
  const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if(!caseId || !uuid.test(caseId) || !uuid.test(sid)) throw new SupportAccessError(403,"workforce_case_required");
  const [{ctx}]=rows(await tx.execute(sql`SELECT workforce_context(${actor}::uuid,${sid}::uuid) AS ctx`));
  const key="case:"+caseId;
  if(!ctx || ctx.assignment.role!=="support" || ctx.assignment.kind==="emergency" ||
    !ctx.assignment.permissions.includes("viewAs.create") || !ctx.scopeKeys.includes(key)) {
    throw new SupportAccessError(403,"workforce_case_scope_required");
  }
  const active=rows(await tx.execute(sql`SELECT id FROM support_tickets WHERE id=${caseId}::uuid
    AND user_id=${subject}::uuid AND tenant_id=${tenant}::uuid AND assignee_id=${actor}::uuid
    AND status IN ('open','in_progress') FOR SHARE`));
  if(!active.length) throw new SupportAccessError(403,"workforce_case_closed_or_unmatched");
}

/** No process-local authoritative state. Start and its audit commit together. */
export function createPostgresImpersonationStore(
  db: any,
  deps: SupportSessionDependencies = {},
): ImpersonationStore {
  return {
    durable: true,
    async create(input) {
      if (!input.consentId || !input.actorAuthSessionId || !input.operationKey)
        throw new SupportAccessError(428, "support_operation_context_required");
      const key = digest(input.operationKey);
      const requestHash = digest(
        JSON.stringify([
          input.actorId,
          input.subjectId,
          input.tenantId,
          input.reason,
          input.consentId,
          input.actorAuthSessionId,
          input.justificationTicketId,
          input.ttlSeconds,
        ]),
      );
      return db.transaction(async (tx: any) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.actorId + key},0))`,
        );
        const actor = rows(
          await tx.execute(
            sql`SELECT role,deactivated_at FROM users WHERE id=${input.actorId}::uuid FOR SHARE`,
          ),
        )[0];
        if (
          !actor ||
          actor.deactivated_at ||
          !hasPlatformCapability({ role: actor.role }, "impersonation.start")
        )
          throw new SupportAccessError(403, "support_actor_forbidden");
        await assertSupportActorSession(
          tx,
          input.actorId,
          input.actorAuthSessionId!,
          deps,
        );
        await assertWorkforceCase(tx,input.actorId,input.actorAuthSessionId!,input.justificationTicketId,input.subjectId,input.tenantId);
        const tenant = rows(
          await tx.execute(
            sql`SELECT settings FROM tenants WHERE id=${input.tenantId}::uuid FOR SHARE`,
          ),
        )[0];
        if (!tenant || tenant.settings?.impersonation?.enabled === false)
          throw new SupportAccessError(403, "support_tenant_disabled");
        const consent = rows(
          await tx.execute(
            sql`SELECT * FROM consent_records WHERE id=${input.consentId}::uuid AND child_id=${input.subjectId}::uuid AND consent_type='SUPPORT_IMPERSONATION' AND revoked_at IS NULL AND expires_at>now() FOR SHARE`,
          ),
        )[0];
        if (!consent)
          throw new SupportAccessError(403, "support_consent_required");
        const prior = rows(
          await tx.execute(
            sql`SELECT * FROM impersonation_sessions WHERE actor_id=${input.actorId}::uuid AND operation_hash=${key}`,
          ),
        )[0];
        if (prior) {
          if (prior.request_hash !== requestHash)
            throw new SupportAccessError(409, "idempotency_conflict");
          if (prior.ended_at || new Date(prior.ends_at).getTime() <= Date.now())
            throw new SupportAccessError(409, "support_session_ended");
          return session(prior);
        }
        const end = new Date(
          Math.min(
            new Date(input.endsAt).getTime(),
            new Date(consent.expires_at).getTime(),
          ),
        );
        const row = rows(
          await tx.execute(
            sql`INSERT INTO impersonation_sessions(actor_id,subject_id,tenant_id,started_at,ends_at,reason,allow_writes,consent_basis,ip,ua,consent_id,actor_auth_session_id,operation_hash,request_hash,justification_ticket_id) VALUES(${input.actorId}::uuid,${input.subjectId}::uuid,${input.tenantId}::uuid,now(),${end.toISOString()}::timestamptz,${input.reason},false,${input.consentBasis},${input.ip},${input.ua},${input.consentId}::uuid,${input.actorAuthSessionId},${key},${requestHash},${input.justificationTicketId}) RETURNING *`,
          ),
        )[0];
        await appendAudit(tx, "audit_events", auditEvents, {
          tenantId: input.tenantId,
          userId: input.actorId,
          eventType: "auth.impersonation.start",
          resourceType: "impersonation",
          resourceId: row.id,
          details: {
            subjectId: input.subjectId,
            consentId: input.consentId,
            reason: input.reason,
            allowWrites: false,
          },
        });
        return session(row);
      });
    },
    async get(id) {
      const row = rows(
        await db.execute(
          sql`SELECT * FROM impersonation_sessions WHERE id=${id}::uuid`,
        ),
      )[0];
      return row ? session(row) : undefined;
    },
    async end(id, endedAt) {
      const row = rows(
        await db.execute(
          sql`UPDATE impersonation_sessions SET ended_at=COALESCE(ended_at,${endedAt}::timestamptz) WHERE id=${id}::uuid RETURNING *`,
        ),
      )[0];
      return row ? session(row) : undefined;
    },
    async activeForActor(actorId) {
      const row = rows(
        await db.execute(
          sql`SELECT * FROM impersonation_sessions WHERE actor_id=${actorId}::uuid AND ended_at IS NULL AND ends_at>now() ORDER BY started_at DESC LIMIT 1`,
        ),
      )[0];
      return row ? session(row) : undefined;
    },
    async historyForActor(actorId) {
      return rows(
        await db.execute(
          sql`SELECT * FROM impersonation_sessions WHERE actor_id=${actorId}::uuid ORDER BY started_at DESC LIMIT 200`,
        ),
      ).map(session);
    },
    async all() {
      return rows(
        await db.execute(
          sql`SELECT * FROM impersonation_sessions ORDER BY started_at DESC LIMIT 200`,
        ),
      ).map(session);
    },
    // Keyset page + snapshot total. started_at is compared at millisecond
    // precision (JS Dates carry no microseconds; a sub-ms mismatch would
    // drop or repeat the boundary row). id is compared as text, which
    // orders exactly like uuid (lower-case hex, byte order).
    async historyPage(query) {
      const ts = sql`date_trunc('milliseconds', started_at)`;
      const actor = query.actorId
        ? sql` AND actor_id::text = ${query.actorId}`
        : sql``;
      const snapshot = sql`${ts} <= ${query.snapshotAt}::timestamptz`;
      const after = query.after
        ? sql` AND (${ts} < ${query.after.startedAt}::timestamptz OR (${ts} = ${query.after.startedAt}::timestamptz AND id::text < ${query.after.id}))`
        : sql``;
      const page = rows(
        await db.execute(
          sql`SELECT * FROM impersonation_sessions WHERE ${snapshot}${actor}${after} ORDER BY ${ts} DESC, id DESC LIMIT ${query.limit + 1}`,
        ),
      );
      const [{ n }] = rows(
        await db.execute(
          sql`SELECT count(*)::int AS n FROM impersonation_sessions WHERE ${snapshot}${actor}`,
        ),
      );
      return {
        sessions: page.slice(0, query.limit).map(session),
        total: Number(n),
        hasMore: page.length > query.limit,
      };
    },
  };
}

/** Rechecked for every read, without a revocation cache. Audit failure denies access. */
export async function verifyDurableSupportSession(
  db: any,
  claims: any,
  method: string,
  service: string,
  deps: SupportSessionDependencies = {},
) {
  const safeRead = ["GET", "HEAD"].includes(method);
  const stop = method === "POST" && service === "identity-svc";
  if ((!safeRead && !stop) || !claims.imp_sid || !claims.act || !claims.sub)
    throw new SupportAccessError(403, "support_read_only");
  return db.transaction(async (tx: any) => {
    const row = rows(
      await tx.execute(
        sql`SELECT s.*,c.parent_id,c.revoked_at,c.expires_at,u.role AS actor_role,u.deactivated_at AS actor_deactivated,v.role AS subject_role,v.deactivated_at AS subject_deactivated,v.tenant_id AS subject_tenant,l.parent_id AS current_guardian,l.date_of_birth,t.settings AS tenant_settings FROM impersonation_sessions s JOIN consent_records c ON c.id=s.consent_id AND c.child_id=s.subject_id AND c.consent_type='SUPPORT_IMPERSONATION' JOIN users u ON u.id=s.actor_id JOIN users v ON v.id=s.subject_id JOIN tenants t ON t.id=s.tenant_id LEFT JOIN learners l ON l.user_id=s.subject_id WHERE s.id=${claims.imp_sid}::uuid FOR SHARE OF s,c,u,v,t`,
      ),
    )[0];
    if (
      !row ||
      row.actor_id !== claims.act ||
      row.subject_id !== claims.sub ||
      row.tenant_id !== claims.tenantId ||
      row.subject_tenant !== claims.tenantId ||
      row.subject_role !== claims.role ||
      row.actor_auth_session_id !== claims.sid ||
      row.ended_at ||
      new Date(row.ends_at).getTime() <= Date.now() ||
      row.revoked_at ||
      new Date(row.expires_at).getTime() <= Date.now() ||
      row.actor_deactivated ||
      row.subject_deactivated ||
      row.tenant_settings?.impersonation?.enabled === false ||
      !hasPlatformCapability({ role: row.actor_role }, "impersonation.start")
    )
      throw new SupportAccessError(401, "support_session_inactive");
    // Minor status from the stored calendar date (no date: a minor).
    const adult = row.subject_role !== "LEARNER" || !isMinorLearner(row.date_of_birth);
    if (
      (adult && row.parent_id !== row.subject_id) ||
      (!adult && row.parent_id !== row.current_guardian)
    )
      throw new SupportAccessError(401, "support_consent_relationship_changed");
    if (
      row.parent_id !== row.subject_id &&
      row.parent_id !== row.current_guardian
    )
      throw new SupportAccessError(401, "support_consent_relationship_changed");
    await assertWorkforceCase(tx,row.actor_id,row.actor_auth_session_id,row.justification_ticket_id,row.subject_id,row.tenant_id);
    await assertSupportActorSession(
      tx,
      row.actor_id,
      row.actor_auth_session_id,
      deps,
    );
    await appendAudit(tx, "audit_events", auditEvents, {
      tenantId: row.tenant_id,
      userId: row.actor_id,
      eventType: "auth.impersonation.request",
      resourceType: "impersonation",
      resourceId: row.id,
      details: { subjectId: row.subject_id, method, service },
    });
    return {
      valid: true,
      sessionId: row.id,
      expiresAt: new Date(row.ends_at).toISOString(),
    };
  });
}
