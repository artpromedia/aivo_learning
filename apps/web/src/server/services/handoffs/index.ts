import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { getDb, type Db } from "../../db/client";
import { webHandoffs } from "../../db/schema";
import { isHandoffDestination } from "@/lib/handoff-destination";

function scoped(actor: Actor, id: string) {
  return and(eq(webHandoffs.id, id), eq(webHandoffs.tenantId, actor.tenantId), eq(webHandoffs.actorUserId, actor.id));
}
/** The audited path: the destination's query can name a learner, so it is dropped. */
const auditedPath = (destination: string) => destination.split("?")[0];
function receipt(row: typeof webHandoffs.$inferSelect, now: Date) {
  return {
    id: row.id, destination: row.destination,
    status: row.completedAt ? "completed" as const : now >= row.expiresAt ? "expired" as const : "pending" as const,
    issuedAt: row.issuedAt.toISOString(), expiresAt: row.expiresAt.toISOString(), completedAt: row.completedAt?.toISOString() ?? null,
  };
}
export async function createHandoff(actor: Actor, destination: unknown, db?: Db, now = new Date()) {
  if (!isHandoffDestination(destination)) return null;
  const store = db ?? await getDb();
  const [row] = await store.insert(webHandoffs).values({
    id: randomUUID(), tenantId: actor.tenantId, actorUserId: actor.id, destination,
    issuedAt: now, expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
  }).returning();
  await appendAudit(store, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "handoff.issued", resource: `handoffs/${row.id}`, subjectId: row.id,
    details: { destination: auditedPath(destination) },
  });
  return receipt(row, now);
}
export async function readHandoff(actor: Actor, id: string, db?: Db, now = new Date()) {
  const store = db ?? await getDb();
  const [row] = await store.select().from(webHandoffs).where(scoped(actor, id));
  return row ? receipt(row, now) : null;
}
export async function completeHandoff(actor: Actor, id: string, db?: Db, now?: Date) {
  const store = db ?? await getDb();
  const at = now ?? sql`now()`;
  const [completed] = await store.update(webHandoffs).set({ completedAt: at })
    .where(and(scoped(actor, id), isNull(webHandoffs.completedAt), gt(webHandoffs.expiresAt, at)))
    .returning({ id: webHandoffs.id, destination: webHandoffs.destination });
  // Only the completing call is audited; a repeat changes nothing.
  if (completed) {
    await appendAudit(store, {
      tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
      action: "handoff.completed", resource: `handoffs/${completed.id}`, subjectId: completed.id,
      details: { destination: auditedPath(completed.destination) },
    });
  }
  return readHandoff(actor, id, store, now ?? new Date());
}
