/**
 * BK-F2 — readable skill data on GET /api/family/learners/:id/mastery.
 *
 * Part 1 is pure: the family-svc catalogue lookup resolves seed-form and
 * catalogue-form ids, nulls an unknown key, and degrades to `unavailable`.
 * Part 2 (skipped without DATABASE_URL, the family-svc convention): a
 * mastery key that is a catalogue skill id gets label / catalogueSubject /
 * subDomain / gradeBand / frameworkRefs; a lesson-topic key gets nulls; the
 * legacy `skill` / `subject` / `pct` / `level` and `bySubject` are unchanged;
 * and /dashboard's `mastery` is the same object.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { getSkillCatalogue, loadSkillCatalogue, NO_CATALOGUE_FIELDS } from "../src/lib/skill-catalogue.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

test("family-svc catalogue lookup: seed and catalogue ids agree; unknown keys and an unreadable file give nulls", () => {
  const catalogue = getSkillCatalogue();
  assert.equal(catalogue.state, "available");
  assert.deepEqual(catalogue.fieldsFor("ccss-math.K.CC.A.1"), catalogue.fieldsFor("ccss.math.k.cc.a.1"));
  assert.equal(catalogue.fieldsFor("ccss-math.K.CC.A.1").label, "Count to 100 by ones and tens");
  assert.deepEqual(catalogue.fieldsFor("fractions"), NO_CATALOGUE_FIELDS);
  const warnings: string[] = [];
  const missing = loadSkillCatalogue("/nonexistent.json", (msg) => warnings.push(msg));
  assert.equal(missing.state, "unavailable");
  assert.deepEqual(missing.fieldsFor("ccss-math.K.CC.A.1"), NO_CATALOGUE_FIELDS);
  assert.deepEqual(warnings, ["skill_catalogue_unavailable"]);
});

test(
  "GET /mastery: catalogue skill keys get readable fields, topic keys get nulls, legacy fields unchanged; /dashboard matches",
  { skip: SKIP },
  async () => {
    const Fastify = (await import("fastify")).default;
    const { provisionTestDatabase } = await import("@aivo/db");
    const { initKeys, signJWT } = await import("@aivo/security");
    const { registerEngagementRoutes } = await import("../src/routes/engagement.js");
    await initKeys();
    const { db, teardown } = await provisionTestDatabase();
    const app = Fastify({ logger: false });
    (app as any).db = db;
    await registerEngagementRoutes(app);
    await app.ready();

    const { tenants, users, learners, brainStates } = await import("@aivo/db");
    const stamp = Date.now();
    try {
      const [tenant] = await db.insert(tenants).values({ name: `bkf2-${stamp}`, type: "B2C_FAMILY" } as any).returning();
      const [parent] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "bkf2-parent", role: "PARENT", email: `bkf2-parent-${stamp}@test.local` } as any)
        .returning();
      const [learnerUser] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "bkf2-kid", role: "LEARNER", email: `bkf2-kid-${stamp}@test.local` } as any)
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "BKF2 Kid" } as any)
        .returning();
      await db.insert(brainStates).values({
        tenantId: tenant.id,
        learnerId: learner.id,
        masteryLevels: {
          math: { "ccss-math.K.CC.A.1": 0.9, fractions: 40 },
          ela: { "ccss-ela.3.L.4a": 64 },
          science: 0.5,
        },
        approvalStatus: "approved",
      } as any);

      const token = await signJWT(
        { sub: parent.id, role: "PARENT", tenantId: tenant.id, email: `bkf2-parent-${stamp}@test.local` },
        "10m",
      );
      const read = async (path: string) => {
        const res = await app.inject({ method: "GET", url: `/api/family/learners/${learner.id}/${path}`, headers: { authorization: `Bearer ${token}` } });
        assert.equal(res.statusCode, 200, res.body);
        return res.json() as any;
      };
      const body = await read("mastery");
      assert.equal(body.skillCatalogue, "available");

      const counting = body.skills.find((s: any) => s.skill === "ccss-math.K.CC.A.1");
      // e0147b6eb (PR-02): rows also carry the canonical-subject flag, the
      // pct proficiency band and the grade alignment ("unmapped": this
      // learner has no enrolled grade to align against).
      assert.deepEqual(counting, {
        skill: "ccss-math.K.CC.A.1",
        subject: "math",
        subjectMapped: true,
        pct: 90,
        level: "advanced",
        proficiencyBand: "strong",
        gradeAlignment: "unmapped",
        label: "Count to 100 by ones and tens",
        catalogueSubject: "math",
        subDomain: "counting-cardinality",
        gradeBand: "K",
        frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.A.1", label: "Count to 100 by ones and by tens." }],
      });
      // The legacy bucket stays `ela`; the catalogue names the skill's subject.
      const context = body.skills.find((s: any) => s.skill === "ccss-ela.3.L.4a");
      assert.equal(context.subject, "ela");
      assert.equal(context.catalogueSubject, "reading");
      assert.equal(context.label, "Context clues at grade 3");
      assert.equal(context.subDomain, "vocabulary");

      const topic = body.skills.find((s: any) => s.skill === "fractions");
      assert.deepEqual(topic, {
        skill: "fractions", subject: "math", subjectMapped: true, pct: 40, level: "building",
        proficiencyBand: "developing", gradeAlignment: "unmapped",
        label: null, catalogueSubject: null, subDomain: null, gradeBand: null, frameworkRefs: null,
      });

      // Aggregates are untouched: math (90 + 40) / 2, ela 64, science 50.
      assert.deepEqual(
        body.bySubject.map((s: any) => [s.subject, s.pct]).sort(),
        [["ela", 64], ["math", 65], ["science", 50]],
      );
      assert.equal(body.overallPct, Math.round((90 + 40 + 64 + 50) / 4));

      const dashboard = await read("dashboard");
      assert.deepEqual(dashboard.mastery, body);
    } finally {
      await app.close();
      await teardown();
    }
  },
);
