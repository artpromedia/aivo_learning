import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import type { ContentPack } from "@aivo/content-pack";
import { registerTutorSessionRoutes } from "../src/routes/tutorSession.js";

// B05: a request pack must bind to the tutor's own subject (the route now
// refuses a pack from another subject), so each case names its tutor's.
function makePack(skillId: string, subject = "math"): ContentPack {
  return {
    id: "test-pack",
    title: "Test Pack",
    version: "1.0.0",
    schemaVersion: 1,
    subject,
    gradeBand: "K",
    skillGraphRefs: ["ccss-math-k"],
    publisher: { name: "AIVO" },
    license: "Proprietary",
    publishedAt: "2026-01-01T00:00:00Z",
    assets: [],
    activities: [
      {
        id: "a1",
        title: "Tap one",
        skillId,
        type: "tap",
        prompt: "Tap once.",
        difficulty: "intro",
        choices: [{ id: "ok", label: "OK", correct: true }],
        adaptations: { functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"] },
      },
      {
        id: "a2",
        title: "Tap one core",
        skillId,
        type: "multiple_choice",
        prompt: "Which is one?",
        difficulty: "core",
        choices: [
          { id: "1", label: "1", correct: true },
          { id: "2", label: "2", correct: false },
        ],
      },
    ],
  };
}

// The caller's tenant scope, sent the way the real auth hook reads it.
const ROUTE_TENANT = { "x-tenant-id": "t-route" };

describe("tutor-svc generic plan route", () => {
  let app: FastifyInstance;
  let priorDevConsents: string | undefined;
  before(async () => {
    // Consent is verified server-side in the caller's tenant scope; the
    // non-production dev allow-list grants it for learner l1 in t-route.
    priorDevConsents = process.env.TUTOR_DEV_CONSENTS;
    process.env.TUTOR_DEV_CONSENTS = "t-route:l1:c1";
    app = Fastify({ logger: false });
    // Stub auth: the route's scope helper gates on req.auth. Test uses a
    // service-token caller whose tenant scope is x-tenant-id (as in
    // lib/tenant.ts) so existing assertions on plan output remain valid.
    app.addHook("onRequest", async (req) => {
      const tenantHeader = req.headers["x-tenant-id"];
      (req as any).auth = {
        sub: "service",
        role: "service",
        tenantId: typeof tenantHeader === "string" ? tenantHeader.trim() : "",
        serviceName: "web-bff",
      };
    });
    // db is unused for service-token callers (loadAuthorizedLearner is
    // skipped); pass {} so the loadAuthorizedLearner import stays unused.
    registerTutorSessionRoutes(app, {} as any);
    await app.ready();
  });

  after(async () => {
    if (priorDevConsents === undefined) delete process.env.TUTOR_DEV_CONSENTS;
    else process.env.TUTOR_DEV_CONSENTS = priorDevConsents;
    await app.close();
  });

  it("GET /api/tutors lists every catalog tutor", async () => {
    const res = await app.inject({ method: "GET", url: "/api/tutors" });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { tutors: Array<{ key: string }> };
    const keys = body.tutors.map((t) => t.key).sort();
    // 14 catalog tutors (Nova + 13).
    assert.equal(keys.length, 14);
    for (const required of [
      "nova",
      "sage",
      "spark",
      "chrono",
      "pixel",
      "echo",
      "harmony",
      "atlas",
      "cadence",
      "vigor",
      "lingua",
      "forge",
      "compass",
      "muse",
    ]) {
      assert.ok(keys.includes(required), `catalog missing "${required}"`);
    }
  });

  it("GET /api/tutors/:key returns the definition", async () => {
    const res = await app.inject({ method: "GET", url: "/api/tutors/sage" });
    assert.equal(res.statusCode, 200);
    const def = res.json() as { persona: { id: string }; subjects: string[] };
    assert.equal(def.persona.id, "sage");
    assert.deepEqual(def.subjects, ["ela", "writing"]);
  });

  it("GET /api/tutors/lingua carries the typed supported-language inventory; other tutors do not", async () => {
    const res = await app.inject({ method: "GET", url: "/api/tutors/lingua" });
    assert.equal(res.statusCode, 200);
    const body = res.json() as {
      persona: { id: string };
      worldLanguages?: {
        schemaVersion: number;
        offered: string[];
        candidates: string[];
        proficiencyClaims: Array<{ code: string; band: string; claim: string; packIds: string[] }>;
        prek: { status: string; packIds: string[]; proficiencyClaim: string; graphStatus: string };
        languages: Array<{ code: string; programDecision: string; bands: Record<string, { status: string; packIds: string[] }> }>;
      };
    };
    assert.equal(body.persona.id, "lingua");
    assert.ok(body.worldLanguages, "lingua metadata must carry the inventory");
    assert.equal(body.worldLanguages.schemaVersion, 1);
    // Spanish is the only offered language; every other row is an explicit not_authored candidate.
    assert.deepEqual(body.worldLanguages.offered, ["es"]);
    assert.ok(body.worldLanguages.candidates.length >= 1);
    for (const language of body.worldLanguages.languages) {
      for (const [band, cell] of Object.entries(language.bands)) {
        if (band === "PRE_K") assert.equal(cell.status, "exposure_language_agnostic");
        else if (language.code === "es") assert.equal(cell.status, "authored");
        else assert.equal(cell.status, "not_authored", `${language.code}/${band}`);
      }
    }
    // The only proficiency claim anywhere is Spanish novice-low at 6-8.
    assert.deepEqual(body.worldLanguages.proficiencyClaims, [
      { code: "es", band: "6-8", claim: "actfl_novice_low", packIds: ["world-languages-novice-low-fall-2026"] },
    ]);
    // PreK is language-agnostic exposure on the reviewed PreK graph and claims no level.
    assert.equal(body.worldLanguages.prek.proficiencyClaim, "pre_novice_exposure");
    assert.equal(body.worldLanguages.prek.graphStatus, "reviewed");
    assert.deepEqual(body.worldLanguages.prek.packIds, ["world-languages-prek-fall-2026", "world-languages-prek-protocols-fall-2026"]);
    // The inventory is Lingua's alone.
    const sage = await app.inject({ method: "GET", url: "/api/tutors/sage" });
    assert.equal((sage.json() as { worldLanguages?: unknown }).worldLanguages, undefined);
  });

  it("GET /api/tutors/:key 404s on unknown tutor", async () => {
    const res = await app.inject({ method: "GET", url: "/api/tutors/not-a-tutor" });
    assert.equal(res.statusCode, 404);
  });

  it("POST /api/tutors/:key/plan rejects when learnerId missing", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      payload: { contentPack: makePack("ccss.math.k.cc.a.1") },
    });
    assert.equal(res.statusCode, 400);
  });

  it("POST /api/tutors/:key/plan enforces consent gate when policy requires it", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/harmony/plan",
      payload: {
        learnerId: "l1",
        contentPack: makePack("casel.k2.self_awareness.feelings", "sel"),
      },
    });
    assert.equal(res.statusCode, 403);
    const body = res.json() as { code: string };
    assert.equal(body.code, "consent_missing");
  });

  it("POST /api/tutors/:key/plan returns a SessionPlan when inputs are valid", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      headers: ROUTE_TENANT,
      payload: {
        learnerId: "l1",
        consentRecordId: "c1",
        contentPack: makePack("ccss.math.k.cc.a.1"),
        masteryRecords: [],
        recentOutcomes: [],
        maxActivities: 4,
      },
    });
    assert.equal(res.statusCode, 200);
    const plan = res.json() as {
      tutorDefinitionId: string;
      learnerId: string;
      activities: Array<{ id: string }>;
      aiSvcPersonaKey: string;
    };
    assert.equal(plan.tutorDefinitionId, "math-coach@1.0.0");
    assert.equal(plan.learnerId, "l1");
    assert.equal(plan.aiSvcPersonaKey, "ADDON_TUTOR_MATH");
    assert.ok(plan.activities.length > 0);
  });

  it("POST /api/tutors/:key/plan negotiates unsupported functioning levels", async () => {
    // Lingua does NOT declare PRE_SYMBOLIC; the negotiator should
    // step down and the runtime should still produce a plan.
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/lingua/plan",
      headers: ROUTE_TENANT,
      payload: {
        learnerId: "l1",
        consentRecordId: "c1",
        functioningLevel: "PRE_SYMBOLIC",
        contentPack: {
          ...makePack("actfl.nl.com.greet"),
          subject: "world_languages",
          gradeBand: "6",
          skillGraphRefs: ["actfl-world-languages-novice-low"],
        },
      },
    });
    assert.equal(res.statusCode, 200);
    const plan = res.json() as { functioningLevel: string };
    // Lingua supports STANDARD/SUPPORTED/LOW_VERBAL/NON_VERBAL — the
    // negotiator should land on NON_VERBAL (closest to PRE_SYMBOLIC).
    assert.equal(plan.functioningLevel, "NON_VERBAL");
  });

  it("POST /api/tutors/:key/plan answers 409 with unavailable when only templated variants claim the level", async () => {
    const base = makePack("actfl.nl.com.greet");
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/lingua/plan",
      headers: ROUTE_TENANT,
      payload: {
        learnerId: "l1",
        consentRecordId: "c1",
        functioningLevel: "NON_VERBAL",
        contentPack: {
          ...base,
          subject: "world_languages",
          gradeBand: "6",
          skillGraphRefs: ["actfl-world-languages-novice-low"],
          activities: base.activities.map((a) => ({
            ...a,
            adaptations: {
              functioningLevels: ["NON_VERBAL"],
              variants: { NON_VERBAL: { prompt: "Tap.", responseMode: "tap", supports: [] } },
            },
          })),
        },
      },
    });
    assert.equal(res.statusCode, 409, res.body);
    const body = res.json() as { code: string; unavailable?: unknown[] };
    assert.equal(body.code, "not_adapted_at_level");
    assert.ok(Array.isArray(body.unavailable) && body.unavailable.length > 0);
  });

  it("POST /api/tutors/:key/plan 404s on unknown tutor", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/not-a-tutor/plan",
      payload: { learnerId: "l1", contentPack: makePack("x") },
    });
    assert.equal(res.statusCode, 404);
  });

  it("POST /api/tutors/:key/plan 409s on a scaffold band by default", async () => {
    // compass declares its ADULT band as `scaffold` (no authored content yet)
    // — production env should refuse to plan a session for it. (PRE-K bands are
    // now attested `authored`, so a still-scaffold band is used here.)
    const prev = process.env.AIVO_ALLOW_SCAFFOLD_CONTENT;
    delete process.env.AIVO_ALLOW_SCAFFOLD_CONTENT;
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/tutors/compass/plan",
        headers: ROUTE_TENANT,
        payload: {
          learnerId: "l1",
          consentRecordId: "c1",
          gradeBand: "ADULT",
          contentPack: makePack("c3.5.D2.His.3", "life_skills"),
        },
      });
      assert.equal(res.statusCode, 409);
      const body = res.json() as Record<string, unknown>;
      assert.equal(body.code, "grade_band_not_production");
      assert.equal(body.authoringInProgress, true);
      assert.equal(body.gradeBand, "ADULT");
    } finally {
      if (prev !== undefined) process.env.AIVO_ALLOW_SCAFFOLD_CONTENT = prev;
    }
  });

  it("POST /api/tutors/:key/plan allows scaffold when AIVO_ALLOW_SCAFFOLD_CONTENT=true", async () => {
    const prev = process.env.AIVO_ALLOW_SCAFFOLD_CONTENT;
    process.env.AIVO_ALLOW_SCAFFOLD_CONTENT = "true";
    try {
      // compass ADULT is a scaffold band — the opt-in flag should let it plan.
      const res = await app.inject({
        method: "POST",
        url: "/api/tutors/compass/plan",
        headers: ROUTE_TENANT,
        payload: {
          learnerId: "l1",
          consentRecordId: "c1",
          gradeBand: "ADULT",
          contentPack: makePack("c3.5.D2.His.3", "life_skills"),
        },
      });
      assert.equal(res.statusCode, 200);
    } finally {
      if (prev === undefined) delete process.env.AIVO_ALLOW_SCAFFOLD_CONTENT;
      else process.env.AIVO_ALLOW_SCAFFOLD_CONTENT = prev;
    }
  });

  it("POST /api/tutors/:key/plan succeeds for an authored band without scaffold opt-in", async () => {
    // nova K is `authored` — production should serve it normally.
    const prev = process.env.AIVO_ALLOW_SCAFFOLD_CONTENT;
    delete process.env.AIVO_ALLOW_SCAFFOLD_CONTENT;
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/tutors/nova/plan",
        headers: ROUTE_TENANT,
        payload: {
          learnerId: "l1",
          consentRecordId: "c1",
          gradeBand: "K",
          contentPack: makePack("ccss-math.K.CC.A.1"),
        },
      });
      assert.equal(res.statusCode, 200);
    } finally {
      if (prev !== undefined) process.env.AIVO_ALLOW_SCAFFOLD_CONTENT = prev;
    }
  });

  it("POST /api/tutors/:key/plan ignores gradeBand when omitted (backward compat)", async () => {
    // Existing callers that don't pass gradeBand should still work —
    // the gate only fires when the field is present.
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/chrono/plan",
      headers: ROUTE_TENANT,
      payload: {
        learnerId: "l1",
        consentRecordId: "c1",
        contentPack: makePack("c3.5.D2.His.3", "social_studies"),
      },
    });
    assert.equal(res.statusCode, 200);
  });
});
