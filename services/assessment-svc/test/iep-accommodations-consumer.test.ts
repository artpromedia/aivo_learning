/**
 * DV2-2 (SE-05): Real-Postgres round-trip test proving that
 * `iep.plan.accommodations_changed` consumed by assessment-svc appends an
 * approved governed adaptive-profile revision whose required accommodations
 * are immediately read by lesson delivery (`selectGoverningRevision` +
 * `requiredAccommodationsOf`).
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { eq } from "drizzle-orm";
import {
  createDb,
  learnerAdaptiveProfiles,
  learners,
  requiredAccommodationsOf,
  selectGoverningRevision,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { applyIepAccommodationsChanged } from "../src/services/iep-accommodations-consumer.js";

let db: Database | null = null;
let skipReason = "";

function migrateTestDatabase(url: string): void {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dbPackageDir = path.resolve(here, "..", "..", "..", "packages", "db");
  execFileSync("pnpm", ["run", "db:migrate"], {
    cwd: dbPackageDir,
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}

before(() => {
  const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) {
    skipReason = "AIVO_TEST_DATABASE_URL / DATABASE_URL not set";
    return;
  }
  migrateTestDatabase(url);
  db = createDb(url);
});

describe("DV2-2: applyIepAccommodationsChanged governed profile round trip", () => {
  it("appends approved governed revisions on activation and amendment so lessons read updated required accommodations, and deduplicates replays", async (t) => {
    if (!db) {
      t.skip(skipReason);
      return;
    }
    const tenantId = crypto.randomUUID();
    const parentUserId = crypto.randomUUID();
    const learnerUserId = crypto.randomUUID();
    const learnerId = crypto.randomUUID();
    const planId = crypto.randomUUID();
    const v1Id = crypto.randomUUID();
    const v2Id = crypto.randomUUID();

    // Seed real tenant + users + learner rows so `discovery_brain_gate` sees the learner.
    await db.insert(tenants).values({
      id: tenantId,
      name: "DV2-2 Test District",
      slug: `dv2-2-${tenantId.slice(0, 8)}`,
    });
    await db.insert(users).values([
      {
        id: parentUserId,
        tenantId,
        email: `parent-${tenantId.slice(0, 8)}@test.aivo.local`,
        name: "Test Parent",
        role: "PARENT",
      },
      {
        id: learnerUserId,
        tenantId,
        email: `learner-${tenantId.slice(0, 8)}@test.aivo.local`,
        name: "Test Learner",
        role: "LEARNER",
      },
    ]);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: learnerUserId,
      parentId: parentUserId,
      name: "Test Learner",
      gradeLevel: "4",
    });

    // Seed an initial baseline approved revision with a non-IEP accommodation + placement.
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      academicPlacements: { math: { operationalBand: "G4", claim: "measured" } },
      accommodations: [
        { source: "parent", accommodation: "frequent_breaks", required: false, confidence: 0.7 },
      ],
      reviewStatus: "approved",
      revisionReason: "baseline",
      effectiveAt: new Date("2026-12-01T00:00:00.000Z"),
    });

    // 1. IEP activation adds read_aloud + extended_time.
    const actEvent = {
      tenantId,
      learnerId,
      planId,
      planVersionId: v1Id,
      planType: "iep",
      change: "activated" as const,
      added: ["read_aloud", "extended_time"],
      removed: [],
      unmappedCount: 0,
      occurredAt: "2026-12-14T12:00:00.000Z",
    };
    const r1 = await applyIepAccommodationsChanged(db, actEvent);
    assert.equal(r1.applied, true);
    assert.equal(r1.profileVersion, 2);

    const gov1 = await selectGoverningRevision(db, { tenantId, learnerId });
    assert.deepEqual(requiredAccommodationsOf(gov1), ["extended_time", "read_aloud"]);
    assert.deepEqual(gov1?.academicPlacements, { math: { operationalBand: "G4", claim: "measured" } });

    // 2. Redelivery of the same activation event is idempotent (0 extra revisions).
    const replay = await applyIepAccommodationsChanged(db, actEvent);
    assert.equal(replay.applied, false);
    assert.equal(replay.reason, "duplicate");
    assert.equal(replay.profileVersion, 2);

    // 3. IEP amendment adds graphic_organizer and removes extended_time.
    const amendEvent = {
      tenantId,
      learnerId,
      planId,
      planVersionId: v2Id,
      planType: "iep",
      change: "amended" as const,
      added: ["graphic_organizer"],
      removed: ["extended_time"],
      unmappedCount: 0,
      occurredAt: "2026-12-14T13:00:00.000Z",
    };
    const r2 = await applyIepAccommodationsChanged(db, amendEvent);
    assert.equal(r2.applied, true);
    assert.equal(r2.profileVersion, 3);

    const gov2 = await selectGoverningRevision(db, { tenantId, learnerId });
    assert.deepEqual(requiredAccommodationsOf(gov2), ["graphic_organizer", "read_aloud"]);

    const allRevisions = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    assert.equal(allRevisions.length, 3);
  });
});
