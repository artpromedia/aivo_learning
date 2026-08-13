/**
 * `retriggerPlanSagas` integration test — real Postgres 16, same
 * skip-cleanly-without-Docker/DB convention as
 * `packages/db/src/__tests__/schema-migration-parity.test.ts`
 * (`AIVO_TEST_DATABASE_URL`). This is the ONE DB-backed test in this
 * service; every other test in the suite is a pure-domain unit test —
 * proving the saga RE-TRIGGER wiring (wave-3 item 2) needs the real apply-
 * saga executors (`lib/apply-saga-executors.ts`), which write typed child
 * rows and recompute a content hash, so a fake query-builder mock would not
 * exercise the actual regression this test guards.
 */
import { beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { and, eq } from "drizzle-orm";
import {
  createDb,
  spedAccommodations,
  spedApplySagas,
  spedIepPlans,
  spedIepVersions,
  spedNotices,
  spedRecommendationDecisions,
  spedRecommendations,
  type Database,
} from "@aivo/db";
import { retriggerPlanSagas } from "./apply-saga-runner.js";
import { computeVersionContentHash } from "./version-content.js";

let db: Database | null = null;
let skipReason = "";

/**
 * Applies the full journaled migration set to `url` by shelling out to
 * `@aivo/db`'s own `db:migrate` script — reuses that package's `postgres` /
 * `drizzle-orm/postgres-js/migrator` dependencies rather than adding them
 * to this service directly for one test file.
 */
function migrateTestDatabase(url: string): void {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dbPackageDir = path.resolve(here, "..", "..", "..", "..", "packages", "db");
  execFileSync("pnpm", ["run", "db:migrate"], {
    cwd: dbPackageDir,
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}

beforeAll(() => {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) {
    skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
    return;
  }
  migrateTestDatabase(url);
  db = createDb(url);
}, 120_000);

describe("retriggerPlanSagas", () => {
  it("does not start a saga while the minor chain's parent-notification step is outstanding, then starts and completes it once an issued linked notice satisfies that step", async (ctx) => {
    if (!db) return ctx.skip(skipReason);

    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerId = crypto.randomUUID();
    const actorId = crypto.randomUUID();

    const [plan] = await db
      .insert(spedIepPlans)
      .values({ tenantId, districtId, schoolId, learnerId, lifecycleState: "active", createdBy: actorId })
      .returning();

    const versionId = crypto.randomUUID();
    await db.insert(spedIepVersions).values({
      id: versionId,
      tenantId,
      districtId,
      schoolId,
      learnerId,
      planId: plan!.id,
      versionNumber: 1,
      state: "active",
      contentHash: "pending",
      reason: "initial",
      activatedAt: new Date(),
      createdBy: actorId,
    });
    const baseHash = await computeVersionContentHash(db, versionId);
    await db.update(spedIepVersions).set({ contentHash: baseHash }).where(eq(spedIepVersions.id, versionId));
    await db.update(spedIepPlans).set({ activeVersionId: versionId }).where(eq(spedIepPlans.id, plan!.id));

    const [recommendation] = await db
      .insert(spedRecommendations)
      .values({
        tenantId,
        districtId,
        schoolId,
        learnerId,
        planId: plan!.id,
        baseVersionId: versionId,
        baseVersionHash: baseHash,
        origin: "team_member",
        title: "Add a preferential-seating accommodation",
        rationale: "Recent classroom evidence supports it",
        evidence: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
        sufficiency: "Sufficient evidence per the case manager's review.",
        materiality: "minor",
        patches: [
          {
            kind: "add_accommodation",
            accommodation: {
              name: "Preferential seating",
              description: "Seat near the front of the room, away from high-traffic areas.",
              context: ["instruction"],
              settings: ["general education classroom"],
              evidence: [],
            },
          },
        ],
        impact: "Low-friction environmental accommodation.",
        state: "decided",
        idempotencyKey: crypto.randomUUID(),
        createdBy: actorId,
      })
      .returning();

    await db.insert(spedRecommendationDecisions).values({
      tenantId,
      districtId,
      schoolId,
      learnerId,
      recommendationId: recommendation!.id,
      outcome: "approved",
      decidedBy: actorId,
      decidedByRole: "case_manager",
      authorityBasis: "sped_team_memberships:test",
      reason: "Reasonable, low-impact change.",
      decidedAt: new Date(),
      createdBy: actorId,
    });

    // 1. Chain incomplete (no notice yet) — re-trigger must not start a saga.
    const first = await retriggerPlanSagas(db, plan!.id);
    expect(first.started).toEqual([]);
    expect(first.resumed).toEqual([]);
    const sagasBefore = await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, recommendation!.id));
    expect(sagasBefore).toHaveLength(0);

    // 2. Issue the notice that completes the minor chain's ONLY remaining step.
    await db.insert(spedNotices).values({
      tenantId,
      districtId,
      schoolId,
      learnerId,
      planId: plan!.id,
      noticeType: "meeting_notice",
      linkedRecommendationId: recommendation!.id,
      deliveryState: "issued",
      issuedAt: new Date(),
      createdBy: actorId,
    });

    // 3. Re-trigger again — the chain is now complete, so the saga starts
    // AND (minor changes skip re-signature) completes in the same call.
    const second = await retriggerPlanSagas(db, plan!.id);
    expect(second.started).toHaveLength(1);

    const [decided] = await db.select().from(spedRecommendations).where(eq(spedRecommendations.id, recommendation!.id));
    expect(decided!.state).toBe("applied");

    const [saga] = await db.select().from(spedApplySagas).where(eq(spedApplySagas.recommendationId, recommendation!.id));
    expect(saga!.state).toBe("completed");
    expect(saga!.resultingVersionId).toBeTruthy();

    const [newVersion] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, saga!.resultingVersionId!));
    expect(newVersion!.state).toBe("active");
    expect(newVersion!.versionNumber).toBe(2);

    const [oldVersion] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId));
    expect(oldVersion!.state).toBe("superseded");

    const newAccommodations = await db.select().from(spedAccommodations).where(and(eq(spedAccommodations.versionId, saga!.resultingVersionId!), eq(spedAccommodations.name, "Preferential seating")));
    expect(newAccommodations).toHaveLength(1);

    // A third call is a no-op — the recommendation is already applied, so
    // there is nothing left to (re-)start.
    const third = await retriggerPlanSagas(db, plan!.id);
    expect(third.started).toEqual([]);
    expect(third.resumed).toEqual([]);
  }, 30_000);
});
