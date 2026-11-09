import { describe, it, expect, beforeAll } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  createPost, updatePost, deletePost, listPublishedPosts, getPublishedPost,
  getPost, slugify, estimateReadMinutes,
} from "../services/blog/service";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const other: Actor = { id: "x", role: "platform_admin", tenantId: "tenant-other" };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("blog CMS service", () => {
  it("slugifies titles and estimates read time", () => {
    expect(slugify("Hello, World! 2026")).toBe("hello-world-2026");
    expect(estimateReadMinutes("word ".repeat(400))).toBe(2);
  });

  it("keeps drafts off the public surface, then publishes and stamps publishedAt", async () => {
    const draft = await createPost(db, admin, { title: "Draft one", body: "hi", status: "draft" });
    expect(draft.status).toBe("draft");
    expect(draft.publishedAt).toBeNull();
    expect(await getPublishedPost(db, draft.slug)).toBeNull();

    const pub = await createPost(db, admin, { title: "Live one", body: "hello world", status: "published" });
    expect(pub.publishedAt).not.toBeNull();
    const slugs = (await listPublishedPosts(db)).map((p) => p.slug);
    expect(slugs).toContain("live-one");
    expect(slugs).not.toContain("draft-one");

    // publishing the draft via update surfaces it and stamps publishedAt once
    const updated = await updatePost(db, admin, draft.id, { status: "published" });
    expect(updated!.publishedAt).not.toBeNull();
    expect((await getPublishedPost(db, "draft-one"))?.id).toBe(draft.id);
  });

  it("dedupes slugs within a tenant", async () => {
    const a = await createPost(db, admin, { title: "Same title", status: "published" });
    const b = await createPost(db, admin, { title: "Same title", status: "published" });
    expect(a.slug).toBe("same-title");
    expect(b.slug).toBe("same-title-2");
  });

  it("is tenant-scoped for reads and writes", async () => {
    const p = await createPost(db, admin, { title: "Tenant scoped" });
    expect(await getPost(db, other, p.id)).toBeNull();
    expect(await updatePost(db, other, p.id, { title: "x" })).toBeNull();
    expect(await deletePost(db, other, p.id)).toBe(false);
    expect(await deletePost(db, admin, p.id)).toBe(true);
    expect(await getPost(db, admin, p.id)).toBeNull();
  });
});
