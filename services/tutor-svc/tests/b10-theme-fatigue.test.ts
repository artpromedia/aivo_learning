/**
 * B10 (BR10): persisted theme DELIVERIES drive the repetition-fatigue
 * window, and the age band reaches the picker.
 *
 * Pins, against real Postgres and the real plan route:
 *   - planning a themed session RECORDS the delivered slug in
 *     learner_theme_uses (delivery, not selection: an unthemed plan records
 *     nothing);
 *   - once a theme's recent deliveries hit the engine's repetition limit,
 *     the next plan rotates to the learner's next interest instead of
 *     repeating it;
 *   - engineAgeBandFromGrade maps platform grade bands onto the engine's
 *     age bands and rides resolveInterestContext's themeOptions, so an
 *     age-ineligible theme is never offered.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { DEFAULT_MAX_REPEATS_IN_WINDOW } from "@aivo/special-interest-engine";
import type { ContentPack } from "@aivo/content-pack";
import {
  engineAgeBandFromGrade,
  resolveInterestContext,
  themedSlugsOf,
} from "../src/lib/interestLoader.js";
import { registerTutorSessionRoutes } from "../src/routes/tutorSession.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const run = SKIP ? describe.skip : describe;

describe("engineAgeBandFromGrade", () => {
  it("maps platform grade bands onto the engine's age bands", () => {
    assert.equal(engineAgeBandFromGrade("PRE_K"), "PK");
    assert.equal(engineAgeBandFromGrade("K"), "K-2");
    assert.equal(engineAgeBandFromGrade("2"), "K-2");
    assert.equal(engineAgeBandFromGrade("4"), "3-5");
    assert.equal(engineAgeBandFromGrade("7"), "6-8");
    assert.equal(engineAgeBandFromGrade("11"), "9-12");
    assert.equal(engineAgeBandFromGrade("ADULT"), undefined);
    assert.equal(engineAgeBandFromGrade(null), undefined);
  });
});

describe("themedSlugsOf", () => {
  it("extracts distinct delivered slugs from themed: tags", () => {
    assert.deepEqual(
      themedSlugsOf([
        { tags: ["core", "themed:dinosaurs"] },
        { tags: ["themed:dinosaurs"] },
        { tags: [] },
        {},
      ]),
      ["dinosaurs"],
    );
    assert.deepEqual(themedSlugsOf([{ tags: ["plain"] }]), []);
  });
});

function themablePack(): ContentPack {
  return {
    id: "b10-pack",
    title: "B10 Pack",
    version: "1.0.0",
    schemaVersion: 1,
    subject: "math",
    gradeBand: "K",
    skillGraphRefs: ["ccss-math-k"],
    publisher: { name: "AIVO" },
    license: "Proprietary",
    publishedAt: "2026-01-01T00:00:00Z",
    assets: [],
    activities: [
      {
        id: "a1",
        title: "Count the {{noun}}",
        skillId: "ccss.math.k.cc.a.1",
        type: "multiple_choice",
        prompt: "How many {{noun}} do you see?",
        difficulty: "core",
        choices: [
          { id: "one", label: "1", correct: true },
          { id: "two", label: "2", correct: false },
        ],
      },
    ],
  };
}

run("B10: delivered themes feed the fatigue window (DB)", () => {
  it("records deliveries and rotates a worn-out theme", async () => {
    const suffix = crypto.randomBytes(4).toString("hex");
    const {
      createDb,
      closeDb,
      tenants,
      users,
      learners,
      learnerInterestSignals,
      learnerThemeUses,
    } = await import("@aivo/db");
    const db = createDb(process.env.DATABASE_URL!);
    const { eq } = await import("drizzle-orm");

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `b10 tenant ${suffix}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({ tenantId: tenant.id, email: `b10-p-${suffix}@aivo.test`, name: "P", role: "PARENT" } as any)
      .returning();
    const [lUser] = await db
      .insert(users)
      .values({ tenantId: tenant.id, email: `b10-l-${suffix}@aivo.test`, name: "L", role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: lUser.id,
        parentId: parent.id,
        name: "B10 Learner",
        gradeLevel: "K",
      } as any)
      .returning();

    const fresh = new Date().toISOString();
    // Dinosaurs outranks space (stronger source), space is the rotation target.
    await db.insert(learnerInterestSignals).values([
      {
        tenantId: tenant.id, learnerId: learner.id, slug: "dinosaurs",
        source: "caregiver_intake", polarity: 1, confidence: 1, observedAt: new Date(fresh),
      },
      {
        tenantId: tenant.id, learnerId: learner.id, slug: "space",
        source: "self_report", polarity: 1, confidence: 0.8, observedAt: new Date(fresh),
      },
    ] as any);

    // The plan route verifies family consent server-side; this non-production
    // test grants it through the dev allow-list for the seeded learner.
    const priorDevConsents = process.env.TUTOR_DEV_CONSENTS;
    process.env.TUTOR_DEV_CONSENTS = `${tenant.id}:${learner.id}:c1`;

    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      (req as any).auth = { sub: "svc", role: "service", tenantId: tenant.id, serviceName: "web-bff" };
    });
    registerTutorSessionRoutes(app, db);
    await app.ready();

    const plan = async () =>
      (
        await app.inject({
          method: "POST",
          url: "/api/tutors/nova/plan",
          payload: {
            learnerId: learner.id,
            tenantId: tenant.id,
            consentRecordId: "c1",
            contentPack: themablePack(),
            maxActivities: 1,
          },
        })
      ).json() as { activities: Array<{ tags?: string[] }> };

    try {
      // First plan themes with the top interest and RECORDS the delivery.
      const first = await plan();
      assert.deepEqual(themedSlugsOf(first.activities), ["dinosaurs"]);
      const uses = await db
        .select()
        .from(learnerThemeUses)
        .where(eq(learnerThemeUses.learnerId, learner.id));
      assert.equal(uses.length, 1);
      assert.equal(uses[0].slug, "dinosaurs");
      assert.equal(uses[0].tutorKey, "nova");

      // Reach the engine's repetition limit, then the next plan rotates.
      for (let i = uses.length; i < DEFAULT_MAX_REPEATS_IN_WINDOW; i += 1) {
        await db.insert(learnerThemeUses).values({
          tenantId: tenant.id, learnerId: learner.id, tutorKey: "nova",
          slug: "dinosaurs", usedAt: new Date(),
        } as any);
      }
      const rotated = await plan();
      assert.deepEqual(
        themedSlugsOf(rotated.activities),
        ["space"],
        "a worn-out theme rotates to the next interest instead of repeating",
      );
    } finally {
      if (priorDevConsents === undefined) delete process.env.TUTOR_DEV_CONSENTS;
      else process.env.TUTOR_DEV_CONSENTS = priorDevConsents;
      await app.close();
      await db.delete(learners).where(eq(learners.id, learner.id));
      await closeDb(db);
    }
  });

  it("the age band rides themeOptions so age-ineligible themes are filtered", async () => {
    const { createDb, closeDb } = await import("@aivo/db");
    const db = createDb(process.env.DATABASE_URL!);
    try {
      const resolved = await resolveInterestContext(
        db,
        crypto.randomUUID(), // no rows for this learner — options still carry the band
        undefined,
        { gradeBand: "10" },
      );
      assert.equal(resolved.themeOptions?.ageBand, "9-12");
    } finally {
      await closeDb(db);
    }
  });
});
