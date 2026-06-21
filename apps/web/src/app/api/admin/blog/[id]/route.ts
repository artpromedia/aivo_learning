import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { updatePost, deletePost } from "@/server/services/blog/service";
import { BlogPatchBody as PatchBody } from "@/server/services/blog/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Update a post (including publish/unpublish via `status`). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, PatchBody);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { id } = await params;
    const row = await updatePost(db, auth.actor, id, parsed.data);
    if (!row) return fail("NOT_FOUND", "Post not found", 404);
    return ok(row);
  });
}

/** Delete a post. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { id } = await params;
    const deleted = await deletePost(db, auth.actor, id);
    if (!deleted) return fail("NOT_FOUND", "Post not found", 404);
    return ok({ id });
  });
}
