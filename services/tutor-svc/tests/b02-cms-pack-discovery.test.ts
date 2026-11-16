/**
 * B02 (BR01): published CMS packs are discovered by the objective planner.
 *
 * Proves, against the real content_packs table (the same storage the admin
 * CMS pack-store writes):
 *   - a reviewed pack published through the CMS (head row + immutable
 *     <id>@<version> snapshot) is discovered for its tutor/subject/band and
 *     ranks AHEAD of the code-registry seeds, with no code edit;
 *   - exactness still beats band-group coverage: a grade-7 candidate set can
 *     never resolve to a K pack ahead of a grade-7 pack;
 *   - draft heads, snapshot-less publishes, edited content (review digest
 *     mismatch), future-dated publishes and other tenants' packs never serve;
 *   - an ACTIVE serving quarantine on the content digest removes the pack
 *     from production candidates;
 *   - a plan's pinned (id, version) resolves from the immutable snapshot
 *     verbatim even after a newer version is published — a later publish
 *     never changes an in-flight plan.
 *
 * DB-gated: skips without DATABASE_URL (CI's Postgres job runs it).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const run = SKIP ? describe.skip : describe;

async function setup() {
  const { createDb, contentPacks, learningCorrectionIncidents, contentServingQuarantines } =
    await import("@aivo/db");
  const { sealAuthoredPack, computeContentDigest } = await import("@aivo/content-pack");
  const { resolvePlanContentPacksWithCms, resolvePinnedContentPackWithCms } = await import(
    "../src/routes/learningPlan.js"
  );
  const db = createDb(process.env.DATABASE_URL!);
  return {
    db,
    contentPacks,
    learningCorrectionIncidents,
    contentServingQuarantines,
    sealAuthoredPack,
    computeContentDigest,
    resolvePlanContentPacksWithCms,
    resolvePinnedContentPackWithCms,
  };
}

function authoredPack(id: string, version: string, gradeBand: string, publishedAt?: string) {
  return {
    id,
    title: `CMS pack ${id}`,
    version,
    schemaVersion: 1,
    subject: "math",
    gradeBand,
    skillGraphRefs: ["ccss-math-k"],
    publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivo.local" },
    license: "Proprietary",
    publishedAt: publishedAt ?? "2026-09-01T00:00:00Z",
    assets: [],
    activities: [
      {
        id: `${id}-a1`,
        title: "Count to 1",
        skillId: "ccss-math.K.CC.A.1",
        type: "tap" as const,
        prompt: "Tap the circle one time.",
        difficulty: "intro" as const,
        choices: [{ id: "ok", label: "Tap once", correct: true }],
      },
      {
        id: `${id}-a2`,
        title: "Which shows 2?",
        skillId: "ccss-math.K.CC.B.4",
        type: "multiple_choice" as const,
        prompt: "Which group shows exactly 2 dots?",
        difficulty: "core" as const,
        choices: [
          { id: "two", label: "2 dots", correct: true },
          { id: "one", label: "1 dot", correct: false },
        ],
      },
    ],
  };
}

const REVIEW = {
  reviewerId: "curriculum@aivo.test",
  reviewerName: "Curriculum Reviewer",
  reviewedAt: "2026-09-01T00:00:00Z",
  standards: ["ccss-math.K.CC.A.1", "ccss-math.K.CC.B.4"],
  releaseNotes: "b02 test pack",
};

run("B02: CMS pack discovery", () => {
  it("discovers a published CMS pack ahead of seeds and honors every eligibility gate", async () => {
    const s = await setup();
    const suffix = crypto.randomBytes(4).toString("hex");
    const insertedKeys: string[] = [];
    const insertPackRow = async (
      key: string,
      pack: any,
      status: "draft" | "published",
    ): Promise<void> => {
      await s.db.insert(s.contentPacks).values({
        packKey: key,
        title: pack.title,
        version: pack.version,
        subject: pack.subject,
        gradeBand: pack.gradeBand,
        status,
        pack,
      } as any);
      insertedKeys.push(key);
    };
    /** Mimic pack-store publish: published head + immutable snapshot. */
    const publishPack = async (pack: any): Promise<void> => {
      await insertPackRow(pack.id, pack, "published");
      await insertPackRow(`${pack.id}@${pack.version}`, pack, "published");
    };

    try {
      // ── Published, reviewed K pack: discovered for nova at band K. ──────
      const good = s.sealAuthoredPack(authoredPack(`b02-good-${suffix}`, "1.0.0", "K"), REVIEW);
      await publishPack(good);

      const candidates = await s.resolvePlanContentPacksWithCms(
        s.db, null, "nova", undefined, "K",
      );
      const sources = candidates.map((c) => c.source);
      assert.ok(
        sources[0] === `cms:${good.id}@1.0.0`,
        `CMS pack leads the candidate order (got ${JSON.stringify(sources.slice(0, 3))})`,
      );
      assert.ok(
        sources.some((src) => src.startsWith("default:") || src === "starter"),
        "seed-registry candidates remain as fallback",
      );

      // ── Exactness beats group coverage: a grade-7 request never gets the
      //    K pack while K is not its band or group. ────────────────────────
      const grade7 = await s.resolvePlanContentPacksWithCms(s.db, null, "nova", undefined, "7");
      assert.ok(
        !grade7.some((c) => c.pack.id === good.id),
        "a K pack is not a grade-7 candidate",
      );

      // ── Draft heads never serve. ────────────────────────────────────────
      const draft = s.sealAuthoredPack(authoredPack(`b02-draft-${suffix}`, "1.0.0", "K"), REVIEW);
      await insertPackRow(draft.id, draft, "draft");
      // ── A published head with NO snapshot never serves. ─────────────────
      const noSnap = s.sealAuthoredPack(authoredPack(`b02-nosnap-${suffix}`, "1.0.0", "K"), REVIEW);
      await insertPackRow(noSnap.id, noSnap, "published");
      // ── Edited-after-review content (digest mismatch) never serves. ─────
      const edited = s.sealAuthoredPack(authoredPack(`b02-edited-${suffix}`, "1.0.0", "K"), REVIEW);
      const tampered = {
        ...edited,
        activities: edited.activities.map((a: any, i: number) =>
          i === 0 ? { ...a, prompt: "Tap the circle twice." } : a,
        ),
      };
      await insertPackRow(tampered.id, tampered, "published");
      await insertPackRow(`${tampered.id}@1.0.0`, tampered, "published");
      // ── Future-dated publishes never serve. ─────────────────────────────
      const future = s.sealAuthoredPack(
        authoredPack(`b02-future-${suffix}`, "1.0.0", "K", "2099-01-01T00:00:00Z"),
        REVIEW,
      );
      await publishPack(future);
      // ── Another tenant's pack never serves (tenant-scoped snapshot). ────
      const { tenants } = await import("@aivo/db");
      const [tenant] = await s.db
        .insert(tenants)
        .values({ name: `b02 tenant ${suffix}`, type: "B2B_DISTRICT" } as any)
        .returning();
      const foreign = s.sealAuthoredPack(authoredPack(`b02-foreign-${suffix}`, "1.0.0", "K"), REVIEW);
      await s.db.insert(s.contentPacks).values({
        packKey: foreign.id, title: foreign.title, version: "1.0.0", subject: "math",
        gradeBand: "K", status: "published", pack: foreign, tenantId: tenant.id,
      } as any);
      insertedKeys.push(foreign.id);
      await s.db.insert(s.contentPacks).values({
        packKey: `${foreign.id}@1.0.0`, title: foreign.title, version: "1.0.0", subject: "math",
        gradeBand: "K", status: "published", pack: foreign, tenantId: tenant.id,
      } as any);
      insertedKeys.push(`${foreign.id}@1.0.0`);

      const after = await s.resolvePlanContentPacksWithCms(s.db, null, "nova", undefined, "K");
      const afterIds = new Set(after.map((c) => c.pack.id));
      assert.ok(afterIds.has(good.id), "the good pack still serves");
      for (const [label, id] of [
        ["draft head", draft.id],
        ["snapshot-less publish", noSnap.id],
        ["edited-after-review", tampered.id],
        ["future-dated", future.id],
        ["foreign tenant", foreign.id],
      ] as const) {
        assert.ok(!afterIds.has(id), `${label} never fills a production gap`);
      }
      // The foreign tenant's own learners DO get their pack.
      const forTenant = await s.resolvePlanContentPacksWithCms(s.db, tenant.id, "nova", undefined, "K");
      assert.ok(forTenant.some((c) => c.pack.id === foreign.id), "tenant-scoped pack serves its tenant");

      // ── Pinned resolution is immutable across a newer publish. ──────────
      const pinnedRef = {
        packId: good.id,
        version: "1.0.0",
        contentDigest: good.review!.contentDigest,
      };
      const v2 = s.sealAuthoredPack(authoredPack(good.id, "2.0.0", "K"), REVIEW);
      // Simulate pack-store version bump + publish: head now at 2.0.0.
      await s.db.update(s.contentPacks).set({ version: "2.0.0", pack: v2 } as any)
        .where((await import("drizzle-orm")).eq(s.contentPacks.packKey, good.id));
      await insertPackRow(`${good.id}@2.0.0`, v2, "published");

      const pinned = await s.resolvePinnedContentPackWithCms(s.db, "nova", pinnedRef as any);
      assert.ok(pinned, "the pinned version still resolves");
      assert.equal(pinned!.version, "1.0.0");
      assert.equal(pinned!.review?.contentDigest, good.review!.contentDigest);
      // And fresh composition now pins the NEW head version.
      const fresh = await s.resolvePlanContentPacksWithCms(s.db, null, "nova", undefined, "K");
      const freshGood = fresh.find((c) => c.pack.id === good.id);
      assert.equal(freshGood?.pack.version, "2.0.0");

      // ── An active quarantine removes the pack from new serving. ─────────
      const [incident] = await s.db.insert(s.learningCorrectionIncidents).values({
        incidentKey: `b02-${suffix}`,
        kind: "content_defect",
        affectedRef: { contentVersion: v2.review!.contentDigest },
        servingWindowStart: new Date("2026-09-01T00:00:00Z"),
        authoritativeRefs: {},
        reason: "b02 test quarantine",
        openedBy: "b02-test@aivo.test",
        openedByRole: "PLATFORM_ADMIN",
      } as any).returning();
      await s.db.insert(s.contentServingQuarantines).values({
        incidentId: incident.id,
        scopeKind: "content_version",
        scopeValue: v2.review!.contentDigest,
        status: "active",
        savedWorkPolicy: "keep_saved_work",
        reason: "b02 test quarantine",
        createdBy: "b02-test@aivo.test",
      } as any);
      const quarantinedRun = await s.resolvePlanContentPacksWithCms(s.db, null, "nova", undefined, "K");
      assert.ok(
        !quarantinedRun.some((c) => c.pack.id === good.id),
        "a quarantined pack never fills a production coverage gap",
      );
      // The pinned in-flight version (1.0.0, different digest) still resolves;
      // containment of quarantined pins belongs to the correction policy.
      assert.ok(await s.resolvePinnedContentPackWithCms(s.db, "nova", pinnedRef as any));
    } finally {
      const { inArray } = await import("drizzle-orm");
      if (insertedKeys.length > 0) {
        await s.db.delete(s.contentPacks).where(inArray(s.contentPacks.packKey, insertedKeys));
      }
      const { closeDb } = await import("@aivo/db");
      await closeDb(s.db);
    }
  });
});
