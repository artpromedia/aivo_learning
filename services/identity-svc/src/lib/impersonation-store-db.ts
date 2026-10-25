/**
 * Postgres-backed impersonation session store (launch red-team B11 / G-057).
 *
 * The previous default was a process-local Map: a session started on replica
 * A was invisible on replica B (active/history lied, /stop 404'd), and a
 * restart forgot every live session. This implementation makes
 * `impersonation_sessions` the store itself, so start/stop/active/history
 * agree fleet-wide and ending a session durably stamps `ended_at` AND
 * `revoked_at` — the column the shared token-verifier check
 * (@aivo/security/impersonation-revocation) reads.
 */
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { impersonationSessions } from "@aivo/db";
import type { ImpersonationSession, ImpersonationStore } from "./impersonation-store.js";

type Row = typeof impersonationSessions.$inferSelect;

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function rowToSession(row: Row): ImpersonationSession {
  return {
    id: row.id,
    actorId: row.actorId,
    subjectId: row.subjectId,
    tenantId: row.tenantId ?? "",
    startedAt: iso(row.startedAt)!,
    endsAt: iso(row.endsAt)!,
    endedAt: iso(row.endedAt),
    revokedAt: iso(row.revokedAt),
    reason: row.reason,
    allowWrites: row.allowWrites,
    consentBasis: row.consentBasis ?? null,
    ip: row.ip ?? null,
    ua: row.ua ?? null,
    justificationTicketId: row.justificationTicketId ?? null,
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createDbImpersonationStore(db: any): ImpersonationStore {
  return {
    async create(input) {
      const [row] = await db
        .insert(impersonationSessions)
        .values({
          actorId: input.actorId,
          subjectId: input.subjectId,
          // tenant_id is a nullable FK; the in-memory shape uses "" for
          // unknown, which a uuid column refuses.
          tenantId: input.tenantId && UUID_RE.test(input.tenantId) ? input.tenantId : null,
          startedAt: new Date(input.startedAt),
          endsAt: new Date(input.endsAt),
          endedAt: input.endedAt ? new Date(input.endedAt) : null,
          reason: input.reason,
          allowWrites: input.allowWrites,
          consentBasis: input.consentBasis,
          ip: input.ip,
          ua: input.ua,
          justificationTicketId: input.justificationTicketId,
        })
        .returning();
      return rowToSession(row);
    },

    async get(id) {
      if (!UUID_RE.test(id)) return undefined;
      const [row] = await db
        .select()
        .from(impersonationSessions)
        .where(eq(impersonationSessions.id, id))
        .limit(1);
      return row ? rowToSession(row) : undefined;
    },

    async end(id, endedAt) {
      if (!UUID_RE.test(id)) return undefined;
      const stamp = new Date(endedAt);
      const [row] = await db
        .update(impersonationSessions)
        .set({ endedAt: stamp, revokedAt: stamp })
        .where(eq(impersonationSessions.id, id))
        .returning();
      return row ? rowToSession(row) : undefined;
    },

    async activeForActor(actorId, now = Date.now()) {
      if (!UUID_RE.test(actorId)) return undefined;
      const [row] = await db
        .select()
        .from(impersonationSessions)
        .where(
          and(
            eq(impersonationSessions.actorId, actorId),
            isNull(impersonationSessions.endedAt),
            gt(impersonationSessions.endsAt, new Date(now)),
          ),
        )
        .orderBy(desc(impersonationSessions.startedAt))
        .limit(1);
      return row ? rowToSession(row) : undefined;
    },

    async historyForActor(actorId) {
      if (!UUID_RE.test(actorId)) return [];
      const rows = await db
        .select()
        .from(impersonationSessions)
        .where(eq(impersonationSessions.actorId, actorId))
        .orderBy(desc(impersonationSessions.startedAt));
      return rows.map(rowToSession);
    },

    async all() {
      const rows = await db
        .select()
        .from(impersonationSessions)
        .orderBy(desc(impersonationSessions.startedAt));
      return rows.map(rowToSession);
    },
  };
}
