import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import * as svc from "@/lib/admin/content-service";
import type { AivoRole } from "@/lib/auth";

let dir: string;

// One stable uuid per role: actor_user_id is a uuid column when the repos run
// against real Postgres (DATABASE_URL set), so slug-style ids like "support-1"
// would fail the DB snapshot path that the file-mode workflow also exercises.
const roleIds = new Map<AivoRole, string>();
function actor(role: AivoRole): svc.Actor {
  let id = roleIds.get(role);
  if (!id) {
    id = randomUUID();
    roleIds.set(role, id);
  }
  return { userId: id, role, now: new Date().toISOString(), uuid: randomUUID() };
}

const draftInput = {
  slug: "test-draft-article",
  title: "Test draft article",
  summary: "A draft created in the workflow test.",
  body: "Body text.",
  categoryId: "getting-started",
  audiences: ["parent" as const],
};

beforeAll(async () => {
  dir = path.join(os.tmpdir(), `help-admin-${randomUUID()}`);
  process.env.HELP_DATA_DIR = dir;
  await fs.mkdir(dir, { recursive: true });
});

afterAll(async () => {
  await fs.rm(dir, { recursive: true, force: true });
  delete process.env.HELP_DATA_DIR;
});

describe("admin content workflow + RBAC", () => {
  it("an unauthorized role cannot create a draft", async () => {
    await expect(svc.createDraft(draftInput, actor("TEACHER"))).rejects.toBeInstanceOf(svc.HelpPermissionError);
  });

  it("an editor (SUPPORT) can create, submit, and approve — but NOT publish", async () => {
    const draft = await svc.createDraft(draftInput, actor("SUPPORT"));
    expect(draft.status).toBe("draft");
    expect(draft.version).toBe(1);

    const submitted = await svc.submitForReview(draft.id, actor("SUPPORT"));
    expect(submitted.status).toBe("in_review");

    const approved = await svc.approve(draft.id, actor("SUPPORT"));
    expect(approved.approvedBy).toBeTruthy();

    await expect(svc.publish(draft.id, actor("SUPPORT"))).rejects.toBeInstanceOf(svc.HelpPermissionError);

    // A publisher (Marketing) completes the publish.
    const published = await svc.publish(draft.id, actor("MARKETING"));
    expect(published.status).toBe("published");
  });

  it("preserves version history and supports rollback", async () => {
    const draft = await svc.createDraft({ ...draftInput, slug: "rollback-article", title: "V1 title" }, actor("MARKETING"));
    await svc.updateDraft(draft.id, { title: "V2 title" }, actor("MARKETING"));
    const versions = await svc.getVersions(draft.id);
    expect(versions.length).toBeGreaterThanOrEqual(2);

    const restored = await svc.restoreVersion(draft.id, 1, actor("PLATFORM_ADMIN"));
    expect(restored.title).toBe("V1 title");
    expect(restored.status).toBe("draft");
    expect(restored.version).toBeGreaterThan(2);
  });

  it("publishing requires review first", async () => {
    const draft = await svc.createDraft({ ...draftInput, slug: "needs-review", title: "Needs review" }, actor("MARKETING"));
    // straight to publish without submit/approve → workflow error
    await expect(svc.publish(draft.id, actor("MARKETING"))).rejects.toBeInstanceOf(svc.HelpWorkflowError);
  });

  it("can archive a published article", async () => {
    const draft = await svc.createDraft({ ...draftInput, slug: "to-archive", title: "Archive me" }, actor("PLATFORM_ADMIN"));
    await svc.submitForReview(draft.id, actor("PLATFORM_ADMIN"));
    await svc.approve(draft.id, actor("PLATFORM_ADMIN"));
    await svc.publish(draft.id, actor("PLATFORM_ADMIN"));
    const archived = await svc.archive(draft.id, actor("PLATFORM_ADMIN"));
    expect(archived.status).toBe("archived");
  });
});
