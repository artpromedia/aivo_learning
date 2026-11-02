import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { appendAudit } from "../../core/audit";
import type { Actor } from "../../core/rbac";
import { getDb, type Db } from "../../db/client";
import { webHandoffs } from "../../db/schema";
import { isHandoffDestination } from "@/lib/handoff-destination";

function scoped(actor: Actor, id: string) {
  return and(eq(webHandoffs.id, id), eq(webHandoffs.tenantId, actor.tenantId), eq(webHandoffs.actorUserId, actor.id));
}
function receipt(row: typeof webHandoffs.$inferSelect, now: Date) {
  return {
    id: row.id, destination: row.destination,
    status: row.completedAt ? "completed" as const : now >= row.expiresAt ? "expired" as const : "pending" as const,
    issuedAt: row.issuedAt.toISOString(), expiresAt: row.expiresAt.toISOString(), completedAt: row.completedAt?.toISOString() ?? null,
  };
}
function auditOf(actor: Actor, action: string, row: typeof webHandoffs.$inferSelect) {
  return {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action, resource: "web/handoff",
    subjectId: row.id, details: { destinationPath: row.destination.split("?")[0] },
  };
}
export async function createHandoff(actor: Actor, destination: unknown, db?: Db, now = new Date()) {
  if (!isHandoffDestination(destination)) return null;
  const store = db ?? await getDb();
  const row = await store.transaction(async (tx) => {
    const [inserted] = await tx.insert(webHandoffs).values({
      id: randomUUID(), tenantId: actor.tenantId, actorUserId: actor.id, destination,
      issuedAt: now, expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
    }).returning();
    await appendAudit(tx, auditOf(actor, "issue_web_handoff", inserted));
    return inserted;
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
  await store.transaction(async (tx) => {
    const [completed] = await tx.update(webHandoffs).set({ completedAt: at })
      .where(and(scoped(actor, id), isNull(webHandoffs.completedAt), gt(webHandoffs.expiresAt, at)))
      .returning();
    if (completed) await appendAudit(tx, auditOf(actor, "complete_web_handoff", completed));
  });
  return readHandoff(actor, id, store, now ?? new Date());
}
