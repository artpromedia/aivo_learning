/**
 * AIVO Evidence Program M0/M4 — server-side cohort attachment, pseudonymous
 * keys, projection, and deletion.
 *
 * What is pinned here:
 *  - cohort dimensions are attached SERVER-side from GOVERNED data (the learner
 *    row + tenant), never from the payload;
 *  - an unknown functioning level resolves to safe_unknown, never standard;
 *  - a rotating session key and a stable retention cohort key are minted, and
 *    the reporting PROJECTION carries neither the learner id nor any identity;
 *  - deleting a learner deletes BOTH the events and the retention cohort key
 *    (longitudinal linkage irreversibly broken);
 *  - cross-tenant: resolving a learner under the wrong tenant yields no
 *    governed cohort (safe_unknown + nulls), never another tenant's data.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { learners, tenants, webLearnerEvents, learningCohortKeys } from "../db/schema";
import {
  ingestLearnerBatch,
  purgeLearnerAnalytics,
} from "../services/analytics/learnerAnalytics";
import { resolveLearnerCohort } from "../services/analytics/learnerCohort";
import { projectLearningEvents } from "../services/analytics/learningModels";
import { LEARNER_ANALYTICS_SCHEMA_VERSION } from "@/lib/learner-analytics";

const TENANT = "tenant-school-1";
const LEARNER = "learner-1";

let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(tenants).values({ id: TENANT, name: "Maple District", type: "school", plan: "district" });
  await db.insert(learners).values({
    id: LEARNER,
    tenantId: TENANT,
    firstName: "A",
    lastName: "B",
    grade: "4",
    functioningLevel: "SUPPORTED",
    preferredLanguage: "es",
  });
});

function batch(names: string[], extra: Record<string, unknown> = {}) {
  return {
    schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
    surface: "web",
    events: names.map((name, i) => ({
      name,
      at: "2026-08-31T10:00:00.000Z",
      idempotencyKey: `k_${String(i).padStart(10, "0")}`,
      props: name === "learner_session_started" ? { entry: "self" } : {},
    })),
    ...extra,
  };
}

describe("server-side cohort attachment", () => {
  it("derives the sensitive dims from governed data, coarse ones from the hint", async () => {
    const cohort = await resolveLearnerCohort(db, LEARNER, TENANT, {
      requestLocale: "fr-FR",
      sessionHint: { deviceClass: "chromebook", inputMethod: "switch" },
    });
    expect(cohort.cohort).toMatchObject({
      profile: "supported", // from functioning level, governed
      ageBand: "g3_5", // from grade, governed
      context: "school", // from tenant type, governed
      reportLocale: "es", // preferredLanguage wins over request locale
      deviceClass: "chromebook", // from hint
      inputMethod: "switch", // from hint
    });
    expect(cohort.cohortKey).toMatch(/^[0-9a-f]{64}$/);
    expect(cohort.sessionKeyFor("2026-08-31T10:00:00.000Z")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("resolves an unknown learner to safe_unknown, never standard", async () => {
    const cohort = await resolveLearnerCohort(db, "ghost", TENANT, {});
    expect(cohort.cohort.profile).toBe("safe_unknown");
    expect(cohort.cohort.ageBand).toBeNull();
  });

  it("does not read another tenant's learner (cross-tenant isolation)", async () => {
    const cohort = await resolveLearnerCohort(db, LEARNER, "tenant-other", {});
    // The learner is invisible under the wrong tenant → no governed cohort.
    expect(cohort.cohort.profile).toBe("safe_unknown");
    expect(cohort.cohort.context).toBeNull();
  });

  it("stamps cohort columns + session key on every row and creates ONE cohort key", async () => {
    const cohort = await resolveLearnerCohort(db, LEARNER, TENANT, {
      sessionHint: { deviceClass: "ios_tablet", inputMethod: "touch" },
    });
    const res = await ingestLearnerBatch(db, batch(["learner_session_started", "mission_shown"]), { learnerId: LEARNER, tenantId: TENANT }, cohort);
    expect(res.accepted).toBe(2);

    const rows = await db.select().from(webLearnerEvents).where(eq(webLearnerEvents.learnerId, LEARNER));
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.profile).toBe("supported");
      expect(r.ageBand).toBe("g3_5");
      expect(r.context).toBe("school");
      expect(r.deviceClass).toBe("ios_tablet");
      expect(r.sessionKey).toMatch(/^[0-9a-f]{64}$/);
    }
    const keys = await db.select().from(learningCohortKeys).where(eq(learningCohortKeys.learnerId, LEARNER));
    expect(keys).toHaveLength(1);
  });

  it("projects identity-free rows the models consume", async () => {
    const cohort = await resolveLearnerCohort(db, LEARNER, TENANT, {
      sessionHint: { deviceClass: "ios_tablet", inputMethod: "touch" },
    });
    await ingestLearnerBatch(db, batch(["learner_session_started"]), { learnerId: LEARNER, tenantId: TENANT }, cohort);
    const proj = await projectLearningEvents(db, { tenantId: TENANT, sinceDays: 400, nowIso: "2026-09-01T00:00:00.000Z" });
    expect(proj.rows).toHaveLength(1);
    const row = proj.rows[0];
    // The projected row has a cohort key and session key, and NO learner id.
    expect(row.cohortKey).toBe(cohort.cohortKey);
    expect(row.sessionKey).toMatch(/^[0-9a-f]{64}$/);
    expect((row as unknown as Record<string, unknown>).learnerId).toBeUndefined();
    expect(row.cohort.profile).toBe("supported");
  });

  it("excludes rows with an incomplete cohort from the projection, and counts them", async () => {
    // Ingest WITHOUT a cohort attachment → columns null → excluded.
    await ingestLearnerBatch(db, batch(["mission_shown"]), { learnerId: LEARNER, tenantId: TENANT });
    const proj = await projectLearningEvents(db, { tenantId: TENANT, sinceDays: 400, nowIso: "2026-09-01T00:00:00.000Z" });
    expect(proj.rows).toHaveLength(0);
    expect(proj.excludedIncompleteCohort).toBe(1);
  });

  it("deletes events AND the retention cohort key on learner deletion", async () => {
    const cohort = await resolveLearnerCohort(db, LEARNER, TENANT, {});
    await ingestLearnerBatch(db, batch(["mission_shown"]), { learnerId: LEARNER, tenantId: TENANT }, cohort);
    const purged = await purgeLearnerAnalytics(db, LEARNER, TENANT);
    expect(purged.deleted).toBe(1);
    expect(purged.cohortKeysDeleted).toBe(1);
    const keys = await db.select().from(learningCohortKeys).where(eq(learningCohortKeys.learnerId, LEARNER));
    expect(keys).toHaveLength(0);
  });
});
