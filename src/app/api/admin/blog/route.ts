import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { listPosts, createPost } from "@/server/services/blog/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const BlogBody = z.object({
  title: z.string().min(1).max(200),
  slug: z.string().max(120).optional(),
  excerpt: z.string().max(400).optional(),
  body: z.string().max(50_000).optional(),
  tag: z.string().max(40).optional(),
  emoji: z.string().max(8).optional(),
  authorName: z.string().max(80).optional(),
  status: z.enum(["draft", "published"]).optional(),
  readMinutes: z.number().int().min(1).max(120).optional(),
});

/** List all posts in the tenant (admin). */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await listPosts(db, auth.actor));
  });
}

/** Create a post (draft or published). */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, BlogBody);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    return ok(await createPost(db, auth.actor, parsed.data));
  });
}
