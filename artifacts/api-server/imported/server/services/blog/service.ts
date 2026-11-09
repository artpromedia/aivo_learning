/**
 * Blog service — the marketing CMS data layer.
 *
 * Public reads (no actor) power the /blog surfaces; admin writes are tenant-scoped and audited.
 * Slugs are unique per tenant; publishing stamps publishedAt once.
 */
import { and, desc, eq, ne, type SQL } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { type Actor, DEFAULT_TENANT_ID } from "../../core/rbac";
import { appendAudit } from "../../core/audit";

export type BlogStatus = "draft" | "published";

export interface BlogInput {
  title: string;
  slug?: string;
  excerpt?: string;
  body?: string;
  tag?: string;
  emoji?: string;
  authorName?: string;
  status?: BlogStatus;
  readMinutes?: number;
}

export const slugify = (str: string): string =>
  str.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "post";

export const estimateReadMinutes = (body: string): number =>
  Math.max(1, Math.round((body.trim().split(/\s+/).filter(Boolean).length || 0) / 200));

async function uniqueSlug(db: Db, tenantId: string, base: string, excludeId?: string): Promise<string> {
  let slug = base;
  for (let n = 2; ; n++) {
    const where = excludeId
      ? and(eq(s.blogPosts.tenantId, tenantId), eq(s.blogPosts.slug, slug), ne(s.blogPosts.id, excludeId))
      : and(eq(s.blogPosts.tenantId, tenantId), eq(s.blogPosts.slug, slug));
    const hit = await db.select({ id: s.blogPosts.id }).from(s.blogPosts).where(where).limit(1);
    if (hit.length === 0) return slug;
    slug = `${base}-${n}`;
  }
}

/* ---------------- public reads ---------------- */

/**
 * The tenant whose published posts power the PUBLIC /blog surfaces.
 *
 * Public reads must NOT leak arbitrary tenants' posts — a district admin's
 * internal draft-turned-published post is not marketing content. We scope the
 * public listing to a single content tenant:
 *   - `AIVO_CONTENT_TENANT_ID` when an operator has provisioned a real content
 *     tenant (production).
 *   - otherwise the demo tenant (`DEFAULT_TENANT_ID`), which is where the dev
 *     seed writes the starter posts.
 *
 * In production the demo tenant is never seeded (see `shouldSeedDemo`), so a
 * fresh prod DB with no `AIVO_CONTENT_TENANT_ID` shows no posts at all — no
 * demo content leaks.
 */
export function publicContentTenantId(): string {
  const configured = process.env.AIVO_CONTENT_TENANT_ID?.trim();
  if (configured) return configured;
  return DEFAULT_TENANT_ID;
}

/** Scope predicate shared by the public listing + single-post read. */
function publicPostScope(extra?: SQL): SQL | undefined {
  return and(
    eq(s.blogPosts.tenantId, publicContentTenantId()),
    eq(s.blogPosts.status, "published"),
    ...(extra ? [extra] : []),
  );
}

export async function listPublishedPosts(db: Db): Promise<s.BlogPostRow[]> {
  return db.select().from(s.blogPosts).where(publicPostScope())
    .orderBy(desc(s.blogPosts.publishedAt), desc(s.blogPosts.createdAt));
}

export async function getPublishedPost(db: Db, slug: string): Promise<s.BlogPostRow | null> {
  const rows = await db.select().from(s.blogPosts)
    .where(publicPostScope(eq(s.blogPosts.slug, slug))).limit(1);
  return rows[0] ?? null;
}

/* ---------------- admin CRUD ---------------- */

export async function listPosts(db: Db, actor: Actor): Promise<s.BlogPostRow[]> {
  return db.select().from(s.blogPosts).where(eq(s.blogPosts.tenantId, actor.tenantId))
    .orderBy(desc(s.blogPosts.updatedAt));
}

export async function getPost(db: Db, actor: Actor, id: string): Promise<s.BlogPostRow | null> {
  const rows = await db.select().from(s.blogPosts)
    .where(and(eq(s.blogPosts.id, id), eq(s.blogPosts.tenantId, actor.tenantId))).limit(1);
  return rows[0] ?? null;
}

export async function createPost(db: Db, actor: Actor, input: BlogInput): Promise<s.BlogPostRow> {
  const status: BlogStatus = input.status === "published" ? "published" : "draft";
  const slug = await uniqueSlug(db, actor.tenantId, slugify(input.slug || input.title));
  const body = input.body ?? "";
  const [row] = await db.insert(s.blogPosts).values({
    tenantId: actor.tenantId,
    slug,
    title: input.title,
    excerpt: input.excerpt ?? "",
    body,
    tag: input.tag?.trim() || "Updates",
    emoji: input.emoji?.trim() || "📝",
    authorName: input.authorName?.trim() || "AIVO Team",
    status,
    readMinutes: input.readMinutes ?? estimateReadMinutes(body),
    publishedAt: status === "published" ? new Date() : null,
  }).returning();
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "create_post", resource: `blog:${row.id}` });
  return row;
}

export async function updatePost(db: Db, actor: Actor, id: string, patch: Partial<BlogInput>): Promise<s.BlogPostRow | null> {
  const cur = await getPost(db, actor, id);
  if (!cur) return null;
  const status: BlogStatus = patch.status ?? (cur.status as BlogStatus);
  const slug = patch.slug && slugify(patch.slug) !== cur.slug
    ? await uniqueSlug(db, actor.tenantId, slugify(patch.slug), id)
    : cur.slug;
  // Stamp publishedAt the first time a post goes live; keep it thereafter.
  const publishedAt = status === "published" ? (cur.publishedAt ?? new Date()) : cur.publishedAt;
  const body = patch.body ?? cur.body;
  const [row] = await db.update(s.blogPosts).set({
    title: patch.title ?? cur.title,
    slug,
    excerpt: patch.excerpt ?? cur.excerpt,
    body,
    tag: patch.tag?.trim() || cur.tag,
    emoji: patch.emoji?.trim() || cur.emoji,
    authorName: patch.authorName?.trim() || cur.authorName,
    status,
    readMinutes: patch.readMinutes ?? (patch.body !== undefined ? estimateReadMinutes(body) : cur.readMinutes),
    publishedAt,
    updatedAt: new Date(),
  }).where(and(eq(s.blogPosts.id, id), eq(s.blogPosts.tenantId, actor.tenantId))).returning();
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "update_post", resource: `blog:${id}` });
  return row ?? null;
}

export async function deletePost(db: Db, actor: Actor, id: string): Promise<boolean> {
  const rows = await db.delete(s.blogPosts)
    .where(and(eq(s.blogPosts.id, id), eq(s.blogPosts.tenantId, actor.tenantId))).returning({ id: s.blogPosts.id });
  if (rows.length) {
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "delete_post", resource: `blog:${id}` });
  }
  return rows.length > 0;
}
