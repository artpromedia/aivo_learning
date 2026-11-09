/**
 * Server-side interest loading for the lesson-context path (design handoff
 * D3, requirement 5).
 *
 * Pins the loader's honest semantics and its wiring into both planning
 * routes: stopped and still-paused interests are excluded, sensory cautions
 * come from the learner's stored sensory profile and nowhere else, a
 * caller-supplied profile is still honored, and a failed read costs the
 * learner nothing but the theming.
 *
 * No database: the loader is driven through a fake drizzle-shaped db, so this
 * file runs with or without DATABASE_URL.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { ContentPack } from "@aivo/content-pack";
import {
  learnerInterestControls,
  learnerInterestSignals,
  sensoryProfiles,
} from "@aivo/db";
import {
  excludeCautionsFromSensoryProfile,
  loadLearnerInterests,
  resolveInterestContext,
} from "../src/lib/interestLoader.js";
import { registerTutorSessionRoutes } from "../src/routes/tutorSession.js";
import { registerTutorSurfaceRoutes } from "../src/routes/tutorSurface.js";

const LEARNER_ID = "learner-1";
const NOW = new Date("2026-08-29T12:00:00.000Z");
const FRESH = new Date("2026-08-20T12:00:00.000Z").toISOString();

interface FakeTables {
  signals?: Array<Record<string, unknown>>;
  controls?: Array<Record<string, unknown>>;
  sensory?: Array<Record<string, unknown>>;
}

/**
 * Thenable query stub: the loader awaits `.where(...)` directly for controls
 * and chains `.orderBy(...).limit(...)` for signals, so the same object has
 * to answer both shapes.
 */
function rowsResult(rows: unknown[]): any {
  const p: any = Promise.resolve(rows);
  p.orderBy = () => rowsResult(rows);
  p.limit = () => rowsResult(rows);
  p.where = () => rowsResult(rows);
  return p;
}

function makeDb(tables: FakeTables): any {
  return {
    select: () => ({
      from: (table: unknown) => {
        if (table === learnerInterestSignals) return rowsResult(tables.signals ?? []);
        if (table === learnerInterestControls) return rowsResult(tables.controls ?? []);
        if (table === sensoryProfiles) return rowsResult(tables.sensory ?? []);
        return rowsResult([]);
      },
    }),
  };
}

/** A db handle that cannot serve anything, like a service booted with no DSN. */
const brokenDb: any = {
  select: () => {
    throw new Error("no database");
  },
};

describe("loadLearnerInterests", () => {
  it("maps stored signal rows onto the engine's shape", async () => {
    const loaded = await loadLearnerInterests(
      makeDb({
        signals: [
          {
            slug: "dinosaurs",
            source: "caregiver_intake",
            polarity: 1,
            confidence: 0.9,
            observedAt: new Date(FRESH),
          },
        ],
      }),
      LEARNER_ID,
      NOW,
    );

    assert.ok(loaded);
    assert.equal(loaded!.profile.learnerId, LEARNER_ID);
    assert.deepEqual(loaded!.profile.signals, [
      {
        slug: "dinosaurs",
        source: "caregiver_intake",
        polarity: 1,
        confidence: 0.9,
        observedAt: FRESH,
      },
    ]);
    assert.deepEqual(loaded!.excludeSlugs, []);
    assert.deepEqual(loaded!.excludeCautions, []);
  });

  it("narrows loose stored values instead of trusting them", async () => {
    const loaded = await loadLearnerInterests(
      makeDb({
        signals: [
          // Unrecognized source: kept at the weakest weight so an avoid
          // signal still counts, and a row with a bad timestamp is dropped.
          { slug: "trains", source: "mystery", polarity: -4, confidence: 7, observedAt: FRESH },
          { slug: "space", source: "engagement", polarity: 1, confidence: 1, observedAt: "not-a-date" },
        ],
      }),
      LEARNER_ID,
      NOW,
    );

    assert.ok(loaded);
    assert.deepEqual(loaded!.profile.signals, [
      { slug: "trains", source: "system", polarity: -1, confidence: 1, observedAt: FRESH },
    ]);
  });

  it("excludes stopped and still-paused slugs, and only those", async () => {
    const loaded = await loadLearnerInterests(
      makeDb({
        controls: [
          { slug: "dinosaurs", state: "stopped", pausedUntil: null },
          { slug: "trains", state: "paused", pausedUntil: new Date("2026-08-29T23:00:00.000Z") },
          { slug: "space", state: "paused", pausedUntil: new Date("2026-08-28T23:00:00.000Z") },
          { slug: "ocean", state: "active", pausedUntil: null },
        ],
      }),
      LEARNER_ID,
      NOW,
    );

    assert.ok(loaded);
    // An expired pause is over, and an active control excludes nothing.
    assert.deepEqual(loaded!.excludeSlugs.sort(), ["dinosaurs", "trains"]);
  });

  it("treats a paused row with no usable timestamp as no longer paused", async () => {
    const loaded = await loadLearnerInterests(
      makeDb({ controls: [{ slug: "music", state: "paused", pausedUntil: null }] }),
      LEARNER_ID,
      NOW,
    );
    assert.ok(loaded);
    assert.deepEqual(loaded!.excludeSlugs, []);
  });

  it("derives sensory cautions from the learner's stored sensory profile", async () => {
    const auditory = await loadLearnerInterests(
      makeDb({ sensory: [{ visual: "typical", auditory: "hyper" }] }),
      LEARNER_ID,
      NOW,
    );
    assert.deepEqual(auditory!.excludeCautions, ["loud_audio"]);

    const visual = await loadLearnerInterests(
      makeDb({ sensory: [{ visual: "hyper", auditory: "typical" }] }),
      LEARNER_ID,
      NOW,
    );
    assert.deepEqual(visual!.excludeCautions.sort(), ["fast_motion", "flashing"]);
  });

  it("degrades to no theming when any read fails", async () => {
    assert.equal(await loadLearnerInterests(brokenDb, LEARNER_ID, NOW), null);
    assert.equal(await loadLearnerInterests(undefined, LEARNER_ID, NOW), null);
  });
});

describe("excludeCautionsFromSensoryProfile", () => {
  it("only a hyper-reactive channel excludes anything", () => {
    assert.deepEqual(excludeCautionsFromSensoryProfile({ auditory: "hypo", visual: "typical" }), []);
    assert.deepEqual(excludeCautionsFromSensoryProfile(null), []);
    assert.deepEqual(excludeCautionsFromSensoryProfile({}), []);
    assert.deepEqual(
      excludeCautionsFromSensoryProfile({ auditory: "hyper", visual: "hyper" }).sort(),
      ["fast_motion", "flashing", "loud_audio"],
    );
  });
});

describe("resolveInterestContext", () => {
  it("honors a trusted caller profile but reapplies the stored constraints (B01/BR03)", async () => {
    const body = { learnerId: LEARNER_ID, signals: [] };
    const resolved = await resolveInterestContext(
      makeDb({
        controls: [{ slug: "trains", state: "stopped", pausedUntil: null }],
        sensory: [{ auditory: "hyper", visual: "typical" }],
      }),
      LEARNER_ID,
      body,
      { trustBodyProfile: true, now: NOW },
    );
    assert.equal(resolved.interestProfile, body);
    assert.deepEqual(resolved.themeOptions?.excludeSlugs, ["trains"]);
    assert.deepEqual(resolved.themeOptions?.excludeCautions, ["loud_audio"]);
  });

  it("refuses to serve a trusted profile when the stored constraints cannot be read", async () => {
    const body = { learnerId: LEARNER_ID, signals: [] };
    const resolved = await resolveInterestContext(brokenDb, LEARNER_ID, body, {
      trustBodyProfile: true,
      now: NOW,
    });
    assert.deepEqual(resolved, {});
  });

  it("ignores a caller profile that is not trusted and uses the stored state", async () => {
    const body = {
      learnerId: LEARNER_ID,
      signals: [
        { slug: "smuggled", source: "self_report" as const, polarity: 1 as const, confidence: 1, observedAt: FRESH },
      ],
    };
    const resolved = await resolveInterestContext(
      makeDb({
        signals: [
          { slug: "space", source: "self_report", polarity: 1, confidence: 1, observedAt: FRESH },
        ],
      }),
      LEARNER_ID,
      body,
      { now: NOW },
    );
    assert.deepEqual(resolved.interestProfile?.signals.map((s) => s.slug), ["space"]);
  });

  it("loads server-side when the body omits a profile", async () => {
    const resolved = await resolveInterestContext(
      makeDb({
        signals: [
          { slug: "space", source: "self_report", polarity: 1, confidence: 1, observedAt: FRESH },
        ],
        controls: [{ slug: "trains", state: "stopped", pausedUntil: null }],
        sensory: [{ auditory: "hyper", visual: "typical" }],
      }),
      LEARNER_ID,
      undefined,
      { now: NOW },
    );

    assert.deepEqual(resolved.interestProfile?.signals.map((s) => s.slug), ["space"]);
    assert.deepEqual(resolved.themeOptions?.excludeSlugs, ["trains"]);
    assert.deepEqual(resolved.themeOptions?.excludeCautions, ["loud_audio"]);
  });

  it("returns nothing at all when the read fails", async () => {
    assert.deepEqual(
      await resolveInterestContext(brokenDb, LEARNER_ID, undefined, { now: NOW }),
      {},
    );
  });
});

/** Pack whose display strings carry the engine's authored placeholders. */
function themablePack(skillId: string): ContentPack {
  return {
    id: "interest-pack",
    title: "Interest Pack",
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
        skillId,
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

function themeTagOf(plan: { activities: Array<{ tags?: string[] }> }): string | undefined {
  return plan.activities[0]?.tags?.find((t) => t.startsWith("themed:"));
}

// The plan route verifies family consent server-side in the caller's tenant
// scope; this non-production suite grants it through the dev allow-list.
const PLAN_TENANT = "t-interest-plan";

async function planWith(db: any, extraPayload: Record<string, unknown> = {}) {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = { sub: "service", role: "service", tenantId: PLAN_TENANT, serviceName: "web-bff" };
  });
  registerTutorSessionRoutes(app, db);
  await app.ready();
  const priorDevConsents = process.env.TUTOR_DEV_CONSENTS;
  process.env.TUTOR_DEV_CONSENTS = `${PLAN_TENANT}:${LEARNER_ID}:c1`;
  try {
    return await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      payload: {
        learnerId: LEARNER_ID,
        consentRecordId: "c1",
        contentPack: themablePack("ccss.math.k.cc.a.1"),
        maxActivities: 2,
        ...extraPayload,
      },
    });
  } finally {
    if (priorDevConsents === undefined) delete process.env.TUTOR_DEV_CONSENTS;
    else process.env.TUTOR_DEV_CONSENTS = priorDevConsents;
    await app.close();
  }
}

describe("plan + surface-beats routes load interests server-side", () => {
  const dinoSignal = {
    slug: "dinosaurs",
    source: "caregiver_intake",
    polarity: 1,
    confidence: 1,
    observedAt: new Date().toISOString(),
  };

  it("themes a plan from stored signals when the body omits interestProfile", async () => {
    const res = await planWith(makeDb({ signals: [dinoSignal] }));
    assert.equal(res.statusCode, 200);
    assert.equal(themeTagOf(res.json()), "themed:dinosaurs");
  });

  it("does not theme with a slug the learner stopped", async () => {
    const res = await planWith(
      makeDb({
        signals: [dinoSignal],
        controls: [{ slug: "dinosaurs", state: "stopped", pausedUntil: null }],
      }),
    );
    assert.equal(res.statusCode, 200);
    assert.equal(themeTagOf(res.json()), undefined);
  });

  it("does not theme from a service-supplied profile with a slug the learner stopped", async () => {
    // B01/BR03: even a trusted upstream profile cannot override the
    // learner's stored stop control — the exclusions are reapplied.
    const res = await planWith(
      makeDb({
        controls: [{ slug: "dinosaurs", state: "stopped", pausedUntil: null }],
      }),
      { interestProfile: { learnerId: LEARNER_ID, signals: [dinoSignal] } },
    );
    assert.equal(res.statusCode, 200);
    assert.equal(themeTagOf(res.json()), undefined);
  });

  it("does not theme with a caution the learner's sensory profile rules out", async () => {
    // dinosaurs carries the loud_audio caution in the seed catalog.
    const res = await planWith(
      makeDb({ signals: [dinoSignal], sensory: [{ auditory: "hyper", visual: "typical" }] }),
    );
    assert.equal(res.statusCode, 200);
    assert.equal(themeTagOf(res.json()), undefined);
  });

  it("still plans a session when the interest read fails", async () => {
    const res = await planWith(brokenDb);
    assert.equal(res.statusCode, 200);
    const plan = res.json() as { activities: Array<{ id: string; prompt: string }> };
    assert.ok(plan.activities.length > 0, "a failed interest read must never block a lesson");
    // Untouched authored copy: the placeholder is still there, unthemed.
    assert.ok(plan.activities[0].prompt.includes("{{noun}}"));
  });

  it("surface-beats loads interests through the same helper", async () => {
    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      (req as any).auth = { sub: "service", role: "service", tenantId: "", serviceName: "web-bff" };
    });
    registerTutorSurfaceRoutes(app, makeDb({ signals: [dinoSignal] }));
    await app.ready();
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/tutor/nova/surface-beats",
        payload: {
          learnerId: LEARNER_ID,
          contentPack: themablePack("ccss.math.k.cc.a.1"),
          maxActivities: 2,
        },
      });
      assert.equal(res.statusCode, 200);
      const beats = JSON.stringify(res.json());
      assert.ok(!beats.includes("{{noun}}"), "the beat copy should have been themed");
    } finally {
      await app.close();
    }
  });
});
