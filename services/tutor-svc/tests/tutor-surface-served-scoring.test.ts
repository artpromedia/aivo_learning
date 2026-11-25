/**
 * F13 follow-up — the surface-beats route persists the SERVER-HELD scoring
 * truth (tutor_served_surfaces) for every scorable surface it serves.
 *
 * `POST /api/tutor/surface-submit` mints a scoring receipt only against a
 * spec found in that table, so what lands here is the whole answer key a
 * receipt can ever be computed from:
 *
 *   - server-held packs (starter/seeded) → one row per scorable surface,
 *     spec derived from the reviewed activity's own answer key;
 *   - a caller-supplied contentPack is a client-chosen answer key → NOTHING
 *     is persisted, so its surfaces can never mint receipts;
 *   - non-scorable activity kinds (narration, free-form voice)
 *     produce no spec at all; drag_drop and match produce pair-by-pair specs
 *     with authored zone names.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { learners, tutorServedSurfaces } from "@aivo/db";
import { SEEDED_PACKS } from "@aivo/content-pack";
import { scoreSurfaceResponse } from "@aivo/scoring";
import type { SessionPlan } from "@aivo/tutor-runtime";
import { registerTutorSurfaceRoutes } from "../src/routes/tutorSurface.js";
import { buildTutorSurfaceBeats, deriveServedSurfaceScoring } from "../src/lib/tutorSurfaceResponseNormalizer.js";
import { getStarterContentPack, STARTER_CONTENT_PACKS } from "../src/content-packs/index.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";

function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) =>
      Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

function makeFakeDb(servedInserts: Record<string, unknown>[][]) {
  return {
    select(_projection?: unknown) {
      return {
        from(table: unknown) {
          if (table === learners) {
            return rowChain(() => [{ id: LEARNER, tenantId: TENANT }]);
          }
          return rowChain(() => []);
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: Record<string, unknown> | Record<string, unknown>[]) {
          if (table === tutorServedSurfaces) {
            servedInserts.push(Array.isArray(v) ? v : [v]);
          }
          return { returning: () => Promise.resolve([]) };
        },
      };
    },
    // The discovery release gate reads this learner as unmanaged (no registry row).
    execute: withUnmanagedDiscovery(async () => { throw new Error("unexpected execute in fixture"); }),
  };
}

function makeApp(servedInserts: Record<string, unknown>[][]): FastifyInstance {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" };
  });
  registerTutorSurfaceRoutes(app, makeFakeDb(servedInserts));
  return app;
}

describe("deriveServedSurfaceScoring — specs come from the activity's own answer key", () => {
  const plan = {
    tutorId: "nova",
    learnerId: LEARNER,
    functioningLevel: "STANDARD",
    rationale: [],
    activities: [
      {
        id: "act-mc",
        title: "Count",
        skillId: "s1",
        type: "multiple_choice",
        prompt: "How many?",
        difficulty: "core",
        choices: [
          { id: "c-wrong", label: "2" },
          { id: "c-right", label: "3", correct: true },
        ],
      },
      {
        id: "act-voice",
        title: "Say it",
        skillId: "s1",
        type: "voice",
        prompt: "Say three",
        difficulty: "core",
        expectedAnswer: "three",
      },
      {
        id: "act-voice-free",
        title: "Explain",
        skillId: "s1",
        type: "voice",
        prompt: "Explain your thinking",
        difficulty: "core",
        freeForm: true,
        expectedAnswer: "anything",
      },
      {
        id: "act-draw",
        title: "Draw",
        skillId: "s1",
        type: "draw",
        prompt: "Show it",
        difficulty: "core",
      },
      {
        id: "act-narration",
        title: "Story",
        skillId: "s1",
        type: "narration",
        prompt: "Once upon a time",
        difficulty: "core",
      },
    ],
  } as unknown as SessionPlan;

  it("derives exact specs from correct choices / expectedAnswer, process for draw, nothing else", () => {
    const served = deriveServedSurfaceScoring(plan);
    assert.deepEqual(served, [
      // PF04: each served spec names the activity it came from, so the
      // receipt minted on it can be verified against a plan segment.
      { surfaceId: "act-mc-surface", activityId: "act-mc", scoring: { mode: "exact", correctAnswer: "c-right" } },
      { surfaceId: "act-voice-surface", activityId: "act-voice", scoring: { mode: "exact", correctAnswer: "three" } },
      { surfaceId: "act-draw-surface", activityId: "act-draw", scoring: { mode: "process" } },
    ]);
  });

  it("a multiple_choice activity with NO marked correct choice yields no spec (never a guessed key)", () => {
    const noKey = {
      ...(plan as unknown as Record<string, unknown>),
      activities: [
        {
          id: "act-nokey",
          title: "Pick",
          skillId: "s1",
          type: "multiple_choice",
          prompt: "?",
          difficulty: "core",
          choices: [{ id: "a", label: "A" }],
        },
      ],
    } as unknown as SessionPlan;
    assert.deepEqual(deriveServedSurfaceScoring(noKey), []);
  });
});

describe("POST /api/tutor/:tutorKey/surface-beats — served scoring truth persistence (F13)", () => {
  it("the genuine server-held pack flow persists one spec per scorable surface", async () => {
    const servedInserts: Record<string, unknown>[][] = [];
    const app = makeApp(servedInserts);
    // maxActivities 8 (the route default) deterministically covers nova's
    // first four skills; the third (K.CC.B.5) is authored ONLY as
    // multiple_choice, so at least one exact spec is always served —
    // per-skill activity choice is otherwise rng-driven.
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/nova/surface-beats",
      payload: { learnerId: LEARNER, maxActivities: 8 },
    });
    assert.equal(res.statusCode, 200, res.body);

    const rows = servedInserts.flat();
    assert.ok(rows.length > 0, "scorable surfaces from the starter pack were recorded");
    // Cross-check against the beats actually served: every persisted exact
    // key IS the served beat's own correct choice / expected answer — the
    // truth came from the reviewed pack, not from any request field.
    const beats = (res.json() as { beats: Array<Record<string, any>> }).beats;
    const beatBySurface = new Map(
      beats.filter((b) => b.surface?.id).map((b) => [b.surface.id as string, b]),
    );
    for (const row of rows) {
      assert.equal(row.tenantId, TENANT, "recorded under the learner's real tenant");
      assert.equal(row.learnerId, LEARNER);
      assert.equal(row.tutorKey, "nova");
      assert.ok(String(row.surfaceId).endsWith("-surface"), "the id the client echoes on submit");
      const scoring = row.scoring as { mode: string; correctAnswer?: string };
      assert.ok(
        ["exact", "process"].includes(scoring.mode),
        `server-derived mode only, got ${scoring.mode}`,
      );
      const beat = beatBySurface.get(String(row.surfaceId));
      assert.ok(beat, `spec recorded for a surface that was really served: ${row.surfaceId}`);
      if (scoring.mode === "exact") {
        const correctChoice = (beat!.interaction?.choices as Array<{ id: string; isCorrect: boolean }> | undefined)
          ?.find((c) => c.isCorrect);
        const beatKey = correctChoice?.id ?? beat!.interaction?.correctAnswer;
        assert.equal(scoring.correctAnswer, beatKey, "the served answer key, verbatim");
      }
    }
    const starter = getStarterContentPack("nova");
    assert.ok(starter, "nova starter pack exists");
  });

  it("a caller-supplied contentPack persists NOTHING — client-chosen answer keys are never receipt truth", async () => {
    const servedInserts: Record<string, unknown>[][] = [];
    const app = makeApp(servedInserts);
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/nova/surface-beats",
      payload: {
        learnerId: LEARNER,
        maxActivities: 4,
        contentPack: getStarterContentPack("nova"),
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(servedInserts.length, 0, "no served-surface rows for a caller-supplied pack");
  });
});

describe("C1: drag_drop and match authored zone labels & pair-by-pair scoring across all packs", () => {
  it("uses authored zone labels (not first card text) and derives pair-by-pair specs over all seeded and starter packs", () => {
    const allPacks = [
      ...Object.values(SEEDED_PACKS),
      ...Object.values(STARTER_CONTENT_PACKS),
    ];
    let checkedActivities = 0;
    for (const pack of allPacks) {
      const targetActivities = pack.activities.filter(
        (a) => a.type === "drag_drop" || a.type === "match",
      );
      if (targetActivities.length === 0) continue;

      const syntheticPlan = {
        tutorId: pack.subject,
        learnerId: LEARNER,
        functioningLevel: "STANDARD",
        rationale: [],
        activities: targetActivities,
      } as unknown as SessionPlan;

      const beats = buildTutorSurfaceBeats(syntheticPlan);
      const specs = deriveServedSurfaceScoring(syntheticPlan);
      const specBySurface = new Map(specs.map((s) => [s.surfaceId, s.scoring]));

      for (const activity of targetActivities) {
        checkedActivities += 1;
        const interactionBeat = beats.beats.find((b) => b.id === `${activity.id}-task`);
        assert.ok(interactionBeat, `${pack.id}/${activity.id}: missing interaction beat`);
        const choices = activity.choices ?? [];
        const hasPairs = choices.length > 0 && choices.every((c) => typeof c.value === "string" && c.value.length > 0);
        if (hasPairs) {
          const zones = interactionBeat!.interaction?.dragZones ?? [];
          assert.ok(zones.length > 0, `${pack.id}/${activity.id}: missing dragZones`);
          for (const zone of zones) {
            assert.equal(
              zone.label,
              zone.id,
              `${pack.id}/${activity.id}: zone "${zone.id}" must use authored zone name, not card label "${zone.label}"`,
            );
          }
          const spec = specBySurface.get(`${activity.id}-surface`);
          assert.ok(spec, `${pack.id}/${activity.id}: missing derived pair spec`);
          assert.equal(spec!.mode, "exact");
          assert.ok(spec!.correctPairs, `${pack.id}/${activity.id}: missing correctPairs`);

          const exactScore = scoreSurfaceResponse(spec!, {
            surfaceId: `${activity.id}-surface`,
            pairs: spec!.correctPairs,
          });
          assert.equal(exactScore.correct, true, `${pack.id}/${activity.id}: exact pairs must score correct`);
          assert.equal(exactScore.score, 1);

          // Mismatched pairs must not score correct=true.
          const firstKey = Object.keys(spec!.correctPairs!)[0]!;
          const badPairs = {
            ...spec!.correctPairs!,
            [firstKey]: `${spec!.correctPairs![firstKey]}__wrong`,
          };
          const wrongScore = scoreSurfaceResponse(spec!, {
            surfaceId: `${activity.id}-surface`,
            pairs: badPairs,
          });
          assert.equal(wrongScore.correct, false, `${pack.id}/${activity.id}: mismatched pairs must fail`);
        }
      }
    }
    assert.ok(checkedActivities > 0, "at least one drag_drop/match activity was verified across packs");
  });

  it("orders dragZones naturally independent of first card and preserves deterministic dragItems", () => {
    const planA = {
      tutorId: "pixel",
      learnerId: LEARNER,
      functioningLevel: "STANDARD",
      rationale: [],
      activities: [
        {
          id: "zone-order-check",
          title: "Order steps",
          skillId: "csta.depth.1.AP.12",
          type: "drag_drop",
          prompt: "Place each card",
          difficulty: "core",
          choices: [
            { id: "c3", label: "Third step", value: "3 STEP 2" },
            { id: "c1", label: "Goal card", value: "1 GOAL" },
            { id: "c2", label: "First step", value: "2 STEP 1" },
          ],
        },
      ],
    } as unknown as SessionPlan;

    const beatsA = buildTutorSurfaceBeats(planA);
    const taskA = beatsA.beats.find((b) => b.id === "zone-order-check-task");
    assert.deepEqual(
      taskA?.interaction?.dragZones?.map((z) => z.id),
      ["1 GOAL", "2 STEP 1", "3 STEP 2"],
    );
    const beatsB = buildTutorSurfaceBeats(planA);
    assert.deepEqual(
      taskA?.interaction?.dragItems?.map((d) => d.id),
      beatsB.beats.find((b) => b.id === "zone-order-check-task")?.interaction?.dragItems?.map((d) => d.id),
    );
  });
});

