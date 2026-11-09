import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { fail, getActor, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { savedResources } from "@/server/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Toggle a saved resource for the signed-in guardian/caregiver. Durable,
 * per-user, idempotent (unique on user+key); audited both ways.
 */
export async function POST(req: Request): Promise<NextResponse> {
  const actor = await getActor();
  if (!actor) return fail("UNAUTHENTICATED", "Sign in to save resources.", 401);

  const body = (await req.json().catch(() => null)) as {
    resourceKey?: string;
    title?: string;
    category?: string;
    saved?: boolean;
  } | null;
  if (!body?.resourceKey || typeof body.saved !== "boolean") {
    return fail("INVALID_INPUT", "resourceKey and saved are required.", 400);
  }
  const key = body.resourceKey.slice(0, 200);

  const db = await getDb();
  if (body.saved) {
    await db
      .insert(savedResources)
      .values({
        id: `svres-${actor.id.slice(0, 40)}-${key}`.slice(0, 190),
        tenantId: actor.tenantId,
        userId: actor.id,
        resourceKey: key,
        title: (body.title ?? "").slice(0, 300),
        category: (body.category ?? "").slice(0, 100),
      })
      .onConflictDoNothing();
  } else {
    await db
      .delete(savedResources)
      .where(and(eq(savedResources.userId, actor.id), eq(savedResources.resourceKey, key)));
  }
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: body.saved ? "resource_saved" : "resource_unsaved",
    resource: `resource/${key}`,
  });

  const saved = await db
    .select({
      resourceKey: savedResources.resourceKey,
      title: savedResources.title,
      category: savedResources.category,
    })
    .from(savedResources)
    .where(eq(savedResources.userId, actor.id));
  return ok({ saved });
}
