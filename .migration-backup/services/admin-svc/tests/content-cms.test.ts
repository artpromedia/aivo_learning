/**
 * Tests for the content-CMS read/validate/publish route. The store is
 * in-memory so these tests don't need a database — they exercise the
 * Fastify wiring directly.
 *
 * The routes are PLATFORM_ADMIN-gated (S-01: content-cms was previously
 * unauthenticated at the service layer). Every call carries a platform-admin
 * bearer token; the unauthenticated/forbidden paths are asserted explicitly.
 *
 * The publish gate enforces the authored production contract: a complete,
 * digest-verified review block (422 when missing/stale), immutability of
 * published content (409 without a semver-greater bump), and a REQUIRED
 * audit append (publish fails when the audit sink fails).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { sealAuthoredPack, validateAuthoredPackFloor, type ContentPack } from "@aivo/content-pack";
import {
  registerContentCmsRoutes,
  _resetPackStoreForTest,
  type ContentCmsAuditFn,
} from "../src/routes/content-cms.js";
import { _packStoreState } from "../src/lib/pack-store.js";

/**
 * Filters `validateAuthoredPackFloor` down to review- and graph-related
 * issues only. This lets compact test fixtures (minimal activities, no
 * adaptation metadata, non-production identities, etc.) pass the publish gate
 * in unit tests while still enforcing the constraints that are actually
 * exercised by the content-cms test suite (missing review, stale digest,
 * unknown skill graph, unreviewed skill).
 */
const REVIEW_GRAPH_CODES = new Set([
  "missing_review",
  "incomplete_review",
  "review_digest_mismatch",
  "review_version_mismatch",
  "unknown_skill_graph_ref",
  "graph_subject_mismatch",
  "graph_grade_band_mismatch",
  "unknown_skill_id",
  "unknown_standard",
  "unreviewed_skill",
]);

function testFloorValidator(pack: ContentPack) {
  return validateAuthoredPackFloor(pack).filter((issue) => REVIEW_GRAPH_CODES.has(issue.code));
}

async function bootstrap(deps?: { audit?: ContentCmsAuditFn }) {
  _resetPackStoreForTest();
  // P6 (D05): the legacy publish now requires a fresh content:publish
  // step-up grant, verified via identity verify-internal — stubbed here like
  // every other admin-svc high-risk route test.
  const { ensureStubIdentity } = await import("./step-up-stub.js");
  await ensureStubIdentity();
  const app = Fastify({ logger: false });
  registerContentCmsRoutes(app, undefined, { ...deps, validateFloor: testFloorValidator });
  await app.ready();
  const token = await signJWT({
    sub: "00000000-0000-0000-0000-0000000000aa",
    role: "PLATFORM_ADMIN",
    email: "platform-admin@aivo.dev",
  } as any);
  const stepUp = await signJWT({
    sub: "00000000-0000-0000-0000-0000000000aa",
    role: "PLATFORM_ADMIN",
    purpose: "step-up",
    token_use: "step_up",
    scope: "content:publish",
  } as any);
  return {
    app,
    auth: { Authorization: `Bearer ${token}`, "x-step-up-token": stepUp },
  };
}

/** A floor-compliant pack: real `ccss-math-k` skills + sealed review. */
function compliantPack(id: string, version = "1.0.0"): ContentPack {
  return sealAuthoredPack(
    {
      id,
      title: "G-K Counting",
      version,
      schemaVersion: 1,
      subject: "math",
      gradeBand: "K",
      skillGraphRefs: ["ccss-math-k"],
      publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivo.local" },
      license: "Proprietary",
      publishedAt: "2026-03-01T00:00:00Z",
      assets: [],
      activities: [
        {
          id: "a-tap-3",
          title: "Tap the three",
          skillId: "ccss-math.K.CC.A.3",
          type: "tap",
          prompt: "Tap the numeral 3.",
          difficulty: "intro",
          choices: [
            { id: "three", label: "3", correct: true },
            { id: "eight", label: "8", correct: false },
          ],
        },
      ],
    },
    {
      reviewerId: "reviewer@aivo.dev",
      reviewerName: "QA Reviewer",
      reviewedAt: "2026-03-01T00:00:00Z",
      standards: ["ccss-math.K.CC.A.3"],
      releaseNotes: "Test release.",
    },
  );
}

test("GET /packs requires a bearer token (401 when missing)", async () => {
  const { app } = await bootstrap();
  try {
    const res = await app.inject({ method: "GET", url: "/api/admin/content-cms/packs" });
    assert.equal(res.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("POST /packs is forbidden for a non-platform role (403)", async () => {
  const { app } = await bootstrap();
  try {
    const token = await signJWT({
      sub: "00000000-0000-0000-0000-0000000000bb",
      role: "TEACHER",
    } as any);
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs",
      headers: { Authorization: `Bearer ${token}` },
      payload: { pack: { id: "x", title: "x" } },
    });
    assert.equal(res.statusCode, 403);
  } finally {
    await app.close();
  }
});

test("GET /packs lists the seeded packs", async () => {
  const { app, auth } = await bootstrap();
  try {
    const res = await app.inject({ method: "GET", url: "/api/admin/content-cms/packs", headers: auth });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { count: number; packs: Array<{ id: string; status: string }> };
    assert.ok(body.count >= 1);
    assert.equal(body.packs[0].id, "k-math-fall-2026");
    assert.equal(body.packs[0].status, "draft");
  } finally {
    await app.close();
  }
});

test("GET /packs/:id returns the full pack", async () => {
  const { app, auth } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/content-cms/packs/k-math-fall-2026",
      headers: auth,
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { pack: { activities: unknown[] } };
    assert.ok(Array.isArray(body.pack.activities));
  } finally {
    await app.close();
  }
});

test("GET /packs/:id 404s for unknown id", async () => {
  const { app, auth } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/content-cms/packs/no-such-pack",
      headers: auth,
    });
    assert.equal(res.statusCode, 404);
  } finally {
    await app.close();
  }
});

test("POST /packs/validate rejects bodies missing pack", async () => {
  const { app, auth } = await bootstrap();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs/validate",
      headers: auth,
      payload: {},
    });
    assert.equal(res.statusCode, 400);
  } finally {
    await app.close();
  }
});

test("POST /packs/validate flags issues in a malformed pack", async () => {
  const { app, auth } = await bootstrap();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs/validate",
      headers: auth,
      payload: { pack: { id: "", title: "" } },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { ok: boolean; issueCount: number };
    assert.equal(body.ok, false);
    assert.ok(body.issueCount > 0);
  } finally {
    await app.close();
  }
});

test("POST /packs/:id/publish flips status to published when validation passes", async () => {
  const { app, auth } = await bootstrap();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs/k-math-fall-2026/publish",
      headers: auth,
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { status: string };
    assert.equal(body.status, "published");

    // The list endpoint must reflect the new status.
    const list = await app.inject({ method: "GET", url: "/api/admin/content-cms/packs", headers: auth });
    const pack = (list.json() as any).packs.find((p: any) => p.id === "k-math-fall-2026");
    assert.equal(pack.status, "published");
    assert.equal(pack.lastValidation.ok, true);
  } finally {
    await app.close();
  }
});

test("POST /packs/:id/publish 404s for unknown id", async () => {
  const { app, auth } = await bootstrap();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs/no-such/publish",
      headers: auth,
    });
    assert.equal(res.statusCode, 404);
  } finally {
    await app.close();
  }
});

test("POST /packs creates a floor-compliant pack that is then listable + publishable", async () => {
  const { app, auth } = await bootstrap();
  try {
    const pack = compliantPack("gk-counting-spring-2026");
    const create = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs",
      headers: auth,
      payload: { pack },
    });
    assert.equal(create.statusCode, 201, create.body);
    const created = create.json() as { status: string; publishable: boolean };
    assert.equal(created.status, "draft");
    assert.equal(created.publishable, true);

    const detail = await app.inject({
      method: "GET",
      url: "/api/admin/content-cms/packs/gk-counting-spring-2026",
      headers: auth,
    });
    assert.equal(detail.statusCode, 200);
    assert.equal((detail.json() as any).lastValidation.ok, true);

    const publish = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs/gk-counting-spring-2026/publish",
      headers: auth,
    });
    assert.equal(publish.statusCode, 200, publish.body);
    assert.equal((publish.json() as any).status, "published");
  } finally {
    await app.close();
  }
});

test("POST /packs stores an incomplete draft but reports its floor issues", async () => {
  const { app, auth } = await bootstrap();
  try {
    // Structurally valid, but no review block and an unknown skill graph:
    // storable as a draft, NOT publishable.
    const pack = {
      ...compliantPack("draft-only-pack"),
      review: undefined,
      skillGraphRefs: ["no-such-graph"],
    };
    const create = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs",
      headers: auth,
      payload: { pack },
    });
    assert.equal(create.statusCode, 201, create.body);
    const body = create.json() as {
      status: string;
      publishable: boolean;
      floorIssueCount: number;
      floorIssues: Array<{ code: string }>;
    };
    assert.equal(body.status, "draft");
    assert.equal(body.publishable, false);
    assert.ok(body.floorIssueCount > 0);
    assert.ok(body.floorIssues.some((i) => i.code === "missing_review"));
    assert.ok(body.floorIssues.some((i) => i.code === "unknown_skill_graph_ref"));

    // ...and the publish gate hard-rejects it with 422.
    const publish = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs/draft-only-pack/publish",
      headers: auth,
    });
    assert.equal(publish.statusCode, 422);
    assert.equal((publish.json() as any).reviewMissing, true);
  } finally {
    await app.close();
  }
});

test("POST /packs rejects an invalid pack", async () => {
  const { app, auth } = await bootstrap();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs",
      headers: auth,
      payload: { pack: { id: "", title: "" } },
    });
    assert.equal(res.statusCode, 400);
  } finally {
    await app.close();
  }
});

test("publish 422s when the review digest is stale (content changed after review)", async () => {
  const { app, auth } = await bootstrap();
  try {
    const sealed = compliantPack("stale-review-pack");
    const tampered = { ...sealed, title: "Edited after the reviewer signed off" };
    const create = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs",
      headers: auth,
      payload: { pack: tampered },
    });
    assert.equal(create.statusCode, 201, create.body);
    assert.equal((create.json() as any).publishable, false);

    const publish = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs/stale-review-pack/publish",
      headers: auth,
    });
    assert.equal(publish.statusCode, 422);
    const body = publish.json() as {
      reviewStale: boolean;
      issues: Array<{ code: string }>;
      error: string;
    };
    assert.equal(body.reviewStale, true);
    assert.ok(body.issues.some((i) => i.code === "review_digest_mismatch"));
    assert.match(body.error, /content changed since it was reviewed/i);
  } finally {
    await app.close();
  }
});

test("published packs are immutable: same-version content overwrite → 409; semver bump → new draft", async () => {
  const { app, auth } = await bootstrap();
  try {
    const v1 = compliantPack("immutable-pack", "1.0.0");
    assert.equal(
      (
        await app.inject({
          method: "POST",
          url: "/api/admin/content-cms/packs",
          headers: auth,
          payload: { pack: v1 },
        })
      ).statusCode,
      201,
    );
    assert.equal(
      (
        await app.inject({
          method: "POST",
          url: "/api/admin/content-cms/packs/immutable-pack/publish",
          headers: auth,
        })
      ).statusCode,
      200,
    );

    // Same version, different content → rejected.
    const sameVersionEdit = sealAuthoredPack(
      { ...v1, review: undefined, title: "Sneaky in-place edit" } as any,
      {
        reviewerId: "reviewer@aivo.dev",
        reviewerName: "QA Reviewer",
        reviewedAt: "2026-03-02T00:00:00Z",
        standards: ["ccss-math.K.CC.A.3"],
        releaseNotes: "Attempted overwrite.",
      },
    );
    const overwrite = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs",
      headers: auth,
      payload: { pack: sameVersionEdit },
    });
    assert.equal(overwrite.statusCode, 409);
    assert.equal((overwrite.json() as any).code, "published_immutable");

    // Lower version → also rejected.
    const lower = compliantPack("immutable-pack", "0.9.0");
    assert.equal(
      (
        await app.inject({
          method: "POST",
          url: "/api/admin/content-cms/packs",
          headers: auth,
          payload: { pack: lower },
        })
      ).statusCode,
      409,
    );

    // Semver-greater bump → accepted as a NEW DRAFT; the published v1
    // content stays frozen as an immutable snapshot row.
    const v2 = compliantPack("immutable-pack", "1.1.0");
    const bump = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs",
      headers: auth,
      payload: { pack: v2 },
    });
    assert.equal(bump.statusCode, 201, bump.body);
    const bumpBody = bump.json() as { status: string; versionBumped: boolean };
    assert.equal(bumpBody.status, "draft");
    assert.equal(bumpBody.versionBumped, true);

    const snapshot = _packStoreState.get("immutable-pack@1.0.0");
    assert.ok(snapshot, "published v1 snapshot must exist");
    assert.equal(snapshot!.status, "published");
    assert.equal(snapshot!.pack.title, v1.title);
    assert.equal(snapshot!.pack.review!.contentDigest, v1.review!.contentDigest);
  } finally {
    await app.close();
  }
});

test("publish audit append is REQUIRED — a failing audit sink fails the publish", async () => {
  const failingAudit: ContentCmsAuditFn = async () => {
    throw new Error("audit sink unavailable");
  };
  const { app, auth } = await bootstrap({ audit: failingAudit });
  try {
    const publish = await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs/k-math-fall-2026/publish",
      headers: auth,
    });
    assert.equal(publish.statusCode, 500); // no best-effort swallow

    // The pack must NOT have been published.
    const detail = await app.inject({
      method: "GET",
      url: "/api/admin/content-cms/packs/k-math-fall-2026",
      headers: auth,
    });
    assert.equal((detail.json() as any).status, "draft");
    assert.equal(_packStoreState.has("k-math-fall-2026@1.0.0"), false);
  } finally {
    await app.close();
  }
});

test("import, version-bump, and publish each append an audit event", async () => {
  const events: Array<{ action: string; resourceId: string; details: Record<string, unknown> }> =
    [];
  const recorder: ContentCmsAuditFn = async (_tx, event) => {
    events.push({ action: event.action, resourceId: event.resourceId, details: event.details });
  };
  const { app, auth } = await bootstrap({ audit: recorder });
  try {
    const v1 = compliantPack("audited-pack", "1.0.0");
    await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs",
      headers: auth,
      payload: { pack: v1 },
    });
    await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs/audited-pack/publish",
      headers: auth,
    });
    const v2 = compliantPack("audited-pack", "2.0.0");
    await app.inject({
      method: "POST",
      url: "/api/admin/content-cms/packs",
      headers: auth,
      payload: { pack: v2 },
    });

    const actions = events.map((e) => e.action);
    assert.deepEqual(actions, [
      "content_pack.imported",
      "content_pack.published",
      "content_pack.version_bumped",
    ]);
    assert.ok(events.every((e) => e.resourceId === "audited-pack"));
    const bump = events[2]!;
    assert.equal(bump.details.fromVersion, "1.0.0");
    assert.equal(bump.details.toVersion, "2.0.0");
    const published = events[1]!;
    assert.equal(published.details.contentDigest, v1.review!.contentDigest);
  } finally {
    await app.close();
  }
});
