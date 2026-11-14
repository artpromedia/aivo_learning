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
/**
 * A receipt write and its audit event are one transaction: both commit or
 * neither does. A failed append leaves no issued or completed receipt behind,
 * so the caller's retry starts from the state it started from; a receipt write
 * refused at commit takes its audit event with it.
 *
 * appendAudit opens its transaction on the handle it is given. Given this
 * transaction, that is a savepoint inside it rather than a commit of its own:
 * the chain head is still read and the event appended as one unit. The append
 * is the last statement before the commit, so nothing else this transaction
 * does sits between reading the chain head and committing the event.
 */
type HandoffTx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const auditStore = (tx: HandoffTx) => tx as unknown as Db;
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
  const row = await store.transaction(async (tx) => {
    const [inserted] = await tx.insert(webHandoffs).values({
      id: randomUUID(), tenantId: actor.tenantId, actorUserId: actor.id, destination,
      issuedAt: now, expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
    }).returning();
    await appendAudit(auditStore(tx), {
      tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
      action: "handoff.issued", resource: `handoffs/${inserted.id}`, subjectId: inserted.id,
      details: { destination: auditedPath(destination) },
    });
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
  // The statement's own clock, as before the write moved into a transaction:
  // there now() is the transaction's start, which is earlier than the update.
  const at = now ?? sql`statement_timestamp()`;
  await store.transaction(async (tx) => {
    const [completed] = await tx.update(webHandoffs).set({ completedAt: at })
      .where(and(scoped(actor, id), isNull(webHandoffs.completedAt), gt(webHandoffs.expiresAt, at)))
      .returning({ id: webHandoffs.id, destination: webHandoffs.destination });
    // Only the completing call is audited. A repeat, an expired receipt and a
    // receipt outside the actor's scope match no row: nothing changes, nothing is appended.
    if (!completed) return;
    await appendAudit(auditStore(tx), {
      tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
      action: "handoff.completed", resource: `handoffs/${completed.id}`, subjectId: completed.id,
      details: { destination: auditedPath(completed.destination) },
    });
  });
  return readHandoff(actor, id, store, now ?? new Date());
}
