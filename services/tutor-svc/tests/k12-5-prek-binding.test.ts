/**
 * K12-5 PreK repair — runtime binding tests.
 *
 * A PRE_K learner must resolve a PRE_K-labelled pack ahead of the K-2
 * fallback, a K learner must never be handed the PreK pack as if it were
 * kindergarten content, the real objective-bound planner must compose a
 * full loop for every PreK skill the pack teaches at every level Nova
 * declares, and the seeded ledger must show every K-2 slice covered by an
 * exact PRE_K pack now that all 14 tutors ship one.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import Fastify from "fastify";
import { getSeededPack } from "@aivo/content-pack";
import { getSeedGraph, isServableGraph, PREK_OBSERVATION_LEVELS } from "@aivo/skill-graphs";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { composeLearningPlan, graphsForDefinition } from "../src/agent/planner.js";
import { getTutorDefinition } from "../src/modes/registry.js";
import { resolvePlanContentPacks } from "../src/routes/learningPlan.js";
import { registerTutorAvailabilityRoutes } from "../src/routes/tutorAvailability.js";

const DENY = { AIVO_DRAFT_TUTOR_CONTENT: "deny" } as const;
const PREK_PACK = "math-prek-fall-2026";
const PREK_GRAPH = "k12w5-prek-math";
const NOW = () => new Date("2026-11-08T00:00:00Z");

describe("K12-5 PreK binding", () => {
  it("a PRE_K learner resolves the PRE_K-labelled Nova pack first, then the K-2 fallback", () => {
    const candidates = resolvePlanContentPacks("nova", undefined, "PRE_K", DENY);
    assert.ok(candidates.length >= 2);
    assert.equal(candidates[0]!.pack.id, PREK_PACK);
    assert.equal(candidates[0]!.pack.gradeBand, "PRE_K");
    assert.equal(candidates[0]!.source, `default:${PREK_PACK}`);
    // Every exact PRE_K pack (hand-authored, then protocol-derived) leads; the
    // K-2 fallback packs are still offered for access, but only AFTER them.
    const firstFallback = candidates.findIndex((c) => c.pack.gradeBand !== "PRE_K");
    assert.ok(firstFallback >= 2, "both PRE_K packs lead");
    assert.equal(candidates[1]!.pack.id, "math-prek-protocols-fall-2026");
    for (const candidate of candidates.slice(firstFallback)) assert.notEqual(candidate.pack.gradeBand, "PRE_K");
  });

  it("a K learner is never handed the PreK pack as kindergarten content", () => {
    const candidates = resolvePlanContentPacks("nova", undefined, "K", DENY);
    assert.equal(candidates[0]!.pack.gradeBand, "K", "exact-grade K pack leads");
    const prek = candidates.find((c) => c.pack.id === PREK_PACK);
    assert.ok(prek, "the PreK pack remains reachable as an in-group bridge");
    assert.equal(prek!.pack.gradeBand, "PRE_K", "its label is never rewritten to K");
    assert.ok(candidates.indexOf(prek!) > 0);
  });

  it("the PreK pack teaches only PreK-graph skills and Nova declares that graph", () => {
    const pack = getSeededPack(PREK_PACK)!;
    const graph = getSeedGraph(PREK_GRAPH)!;
    const ids = new Set(graph.skills.map((s) => s.id));
    for (const activity of pack.activities) {
      assert.ok(ids.has(activity.skillId), `${activity.id} teaches ${activity.skillId}, which is not a PreK-graph skill`);
      assert.equal(graph.skills.find((s) => s.id === activity.skillId)!.gradeBand, "PRE_K");
    }
    const def = getTutorDefinition("nova")!;
    assert.ok(graphsForDefinition(def).some((g) => g.id === PREK_GRAPH), "nova's skillGraphRefs include the PreK graph");
    // Owner-approved 2026-11-08: the graph is reviewed (servable) and the band is authored,
    // which `pnpm curriculum:coverage` proves from the production item bank + attestation.
    assert.equal(isServableGraph(graph), true);
    assert.equal(def.coverageMatrix?.PRE_K, "authored");
  });

  it("the real planner composes a full loop for every PreK skill at every level Nova declares", () => {
    const def = getTutorDefinition("nova")!;
    const pack = getSeededPack(PREK_PACK)!;
    const pedagogyPack = getPedagogyPack("nova")!;
    const skills = [...new Set(pack.activities.map((a) => a.skillId))];
    assert.equal(skills.length, 3);
    for (const level of def.functioningLevels) {
      const adaptiveState = buildAdaptiveStateV2({
        brainContext: { grade_band: "PRE_K", functioning_level_profile: { level } },
        functioningLevel: level,
        def,
        aiPersonalizationConsent: false,
        now: NOW,
      });
      for (const skillId of skills) {
        const plan = composeLearningPlan({
          tutorKey: "nova", def, pedagogyPack, contentPack: pack, adaptiveState,
          tenantId: "t", learnerId: "l", tutorProfileVersion: "v",
          allowScaffold: true, objectiveSkillIds: [skillId], draftSupplement: null,
          now: NOW, idFactory: () => "id",
        });
        assert.deepEqual(plan.objective.skillIds, [skillId], `${level}/${skillId}`);
        const phases = new Set(plan.segments.filter((s) => s.skillId === skillId).map((s) => s.phase));
        for (const phase of ["concept", "guided_practice", "independent_practice", "transfer", "reflection"]) {
          assert.ok(phases.has(phase as never), `${level}/${skillId} lacks ${phase}: ${[...phases].join(",")}`);
        }
      }
    }
  });

  it("PreK summative and formative rubrics record the observation ladder, not a quiz score", () => {
    const pack = getSeededPack(PREK_PACK)!;
    const checked = pack.activities.filter((a) => a.phase === "summative" || a.phase === "formative_check");
    assert.ok(checked.length >= 6);
    const expected = ["Independent", "Prompted", "Partner-assisted", "Not observed"];
    for (const activity of checked) {
      const ladder = activity.rubric?.criteria.find((c) => c.id === "observation");
      assert.ok(ladder, `${activity.id} needs an observation criterion`);
      assert.deepEqual(ladder!.levels.map((l) => l.label), expected);
      assert.equal(ladder!.levels.length, PREK_OBSERVATION_LEVELS.length);
      const notObserved = ladder!.levels.find((l) => l.label === "Not observed")!;
      assert.match(notObserved.descriptor, /never as failure/);
    }
  });

  it("D02 availability reports the PRE_K pack as the leading default source for Nova preK", async () => {
    const db = {
      select: (projection?: Record<string, unknown>) => ({
        from: () => Object.assign([], { where: async () => (projection && "scopeValue" in projection ? [] : []) }),
      }),
    };
    const app = Fastify({ logger: false });
    const prior = process.env.AIVO_DRAFT_TUTOR_CONTENT;
    process.env.AIVO_DRAFT_TUTOR_CONTENT = "deny";
    try {
      registerTutorAvailabilityRoutes(app, db);
      const response = await app.inject({ method: "GET", url: "/api/tutors/nova/availability?gradeBand=preK" });
      assert.equal(response.statusCode, 200, response.body);
      const content = response.json().content;
      assert.equal(content.state, "available");
      assert.equal(content.sources[0], `default:${PREK_PACK}`);
    } finally {
      if (prior === undefined) delete process.env.AIVO_DRAFT_TUTOR_CONTENT;
      else process.env.AIVO_DRAFT_TUTOR_CONTENT = prior;
      await app.close();
    }
  });

  it("the seeded ledger shows every K-2 slice covered by an exact PRE_K pack (no PreK-via-fallback left)", () => {
    const ledger = JSON.parse(
      readFileSync(new URL("../../../docs/curriculum/k12-4/coverage-ledger.json", import.meta.url), "utf8"),
    ) as { slices: Array<{ tutorKey: string; bandGroup: string; status: string; grades: Array<{ gradeBand: string; exactPackIds: string[] }> }> };
    const k2 = ledger.slices.filter((s) => s.bandGroup === "K-2");
    assert.equal(k2.length, 14);
    for (const slice of k2) {
      const prek = slice.grades.find((g) => g.gradeBand === "PRE_K")!;
      const expected = prek.exactPackIds.length > 0 ? "covered" : "covered_except_prek";
      assert.equal(slice.status, expected, `${slice.tutorKey} K-2`);
    }
    const nova = k2.find((s) => s.tutorKey === "nova")!;
    assert.equal(nova.status, "covered");
    assert.deepEqual(nova.grades.find((g) => g.gradeBand === "PRE_K")!.exactPackIds, [PREK_PACK, "math-prek-protocols-fall-2026"]);
    const echo = k2.find((s) => s.tutorKey === "echo")!;
    assert.equal(echo.status, "covered");
    assert.equal(k2.filter((s) => s.status === "covered_except_prek").length, 0);
    for (const slice of k2) {
      const prek = slice.grades.find((g) => g.gradeBand === "PRE_K")!;
      assert.ok(prek.exactPackIds.length > 0, `${slice.tutorKey} has an exact PRE_K pack`);
      assert.ok(prek.exactPackIds.some((id) => id.endsWith("-prek-fall-2026")), `${slice.tutorKey} ships a K12-5 PreK pack`);
    }
  });
});
