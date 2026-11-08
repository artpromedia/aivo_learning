/**
 * K12-5 PreK repair — runtime binding tests (generalised by B09 to all 14
 * tutors).
 *
 * For every catalog tutor: a PRE_K learner must resolve a PRE_K-labelled
 * pack ahead of the K-2 fallback, a K learner must never be handed the
 * PreK pack as if it were kindergarten content, the real objective-bound
 * planner must compose a full loop for every PreK skill the pack teaches
 * at every level the tutor declares, D02 availability must lead with the
 * PRE_K source, and the seeded ledger must say that no K-2 slice is still
 * PreK-via-fallback. Honesty is also asserted: every k12w5 graph is still
 * draft (not servable) and every tutor's `coverageMatrix.PRE_K` is still
 * `scaffold`.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import Fastify from "fastify";
import { getSeededPack, PREK_ORIENTATION_TAG, type ContentPack } from "@aivo/content-pack";
import { getSeedGraph, isServableGraph, PREK_OBSERVATION_LEVELS } from "@aivo/skill-graphs";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { composeLearningPlan, graphsForDefinition } from "../src/agent/planner.js";
import { getTutorDefinition, listTutorDefinitions } from "../src/modes/registry.js";
import { resolvePlanContentPacks } from "../src/routes/learningPlan.js";
import { registerTutorAvailabilityRoutes } from "../src/routes/tutorAvailability.js";

const DENY = { AIVO_DRAFT_TUTOR_CONTENT: "deny" } as const;
const NOW = () => new Date("2026-11-08T00:00:00Z");

/** The PRE_K-labelled pack(s) each tutor registers, in `defaultContentPackRefs` order. */
function prekPacksOf(tutorKey: string): ContentPack[] {
  const def = getTutorDefinition(tutorKey)!;
  return def.defaultContentPackRefs
    .map((id) => getSeededPack(id))
    .filter((pack): pack is ContentPack => pack !== undefined && pack.gradeBand === "PRE_K");
}

/** Packs authored on a K12-5 repair graph (Echo's `speech-early-fall-2026` predates the contract). */
function isK12w5(pack: ContentPack): boolean {
  return pack.skillGraphRefs.some((ref) => ref.startsWith("k12w5-prek-"));
}

describe("K12-5 PreK binding (all tutors)", () => {
  const tutors = listTutorDefinitions();

  it("every one of the 14 tutors registers at least one PRE_K-labelled pack, and Compass registers one per PreK graph subject", () => {
    assert.equal(tutors.length, 14);
    for (const [key] of tutors) {
      assert.ok(prekPacksOf(key).length >= 1, `${key} has no PRE_K-labelled default pack`);
    }
    const compass = prekPacksOf("compass");
    assert.deepEqual(compass.map((p) => p.subject).sort(), ["executive_function", "life_skills"]);
  });

  for (const [tutorKey, def] of tutors) {
    describe(tutorKey, () => {
      const prekPacks = prekPacksOf(tutorKey);

      it("a PRE_K learner resolves the PRE_K-labelled pack(s) first, then the K-2 fallback", () => {
        const candidates = resolvePlanContentPacks(tutorKey, undefined, "PRE_K", DENY);
        assert.ok(candidates.length > prekPacks.length, "the K-2 fallback is still offered after the exact match");
        for (let i = 0; i < prekPacks.length; i += 1) {
          assert.equal(candidates[i]!.pack.gradeBand, "PRE_K", `${tutorKey} candidate ${i} must be PRE_K`);
          assert.equal(candidates[i]!.source, `default:${candidates[i]!.pack.id}`);
        }
        assert.equal(candidates[0]!.pack.id, prekPacks[0]!.id, "the first registered PRE_K pack leads");
        // After the exact tier come the K-2 group defaults (never PRE_K); a
        // tutor's starter pack (Echo's is PRE_K-labelled) trails them all.
        for (const candidate of candidates.slice(prekPacks.length)) {
          if (candidate.source === "starter") continue;
          assert.notEqual(candidate.pack.gradeBand, "PRE_K", `${tutorKey}: ${candidate.pack.id} is a second PRE_K default`);
        }
      });

      it("a K learner is never handed the PreK pack as kindergarten content", () => {
        const candidates = resolvePlanContentPacks(tutorKey, undefined, "K", DENY);
        assert.equal(candidates[0]!.pack.gradeBand, "K", `${tutorKey}: exact-grade K pack leads`);
        for (const prek of prekPacks) {
          const found = candidates.find((c) => c.pack.id === prek.id);
          assert.ok(found, `${prek.id} remains reachable as an in-group bridge`);
          assert.equal(found!.pack.gradeBand, "PRE_K", "its label is never rewritten to K");
          assert.ok(candidates.indexOf(found!) > 0);
        }
      });

      it("the PreK pack teaches only PreK-graph skills, the tutor declares that graph, and nothing claims review", () => {
        for (const pack of prekPacks) {
          for (const ref of pack.skillGraphRefs) {
            const graph = getSeedGraph(ref)!;
            assert.ok(graph, `${pack.id} graph ${ref}`);
            assert.ok(graphsForDefinition(def).some((g) => g.id === ref), `${tutorKey} skillGraphRefs must include ${ref}`);
            const ids = new Set(graph.skills.map((s) => s.id));
            for (const activity of pack.activities) {
              assert.ok(ids.has(activity.skillId), `${activity.id} teaches ${activity.skillId}, which is not a ${ref} skill`);
              assert.equal(graph.skills.find((s) => s.id === activity.skillId)!.gradeBand, "PRE_K");
            }
            // Honesty: a k12w5 graph is still draft (not servable).
            if (ref.startsWith("k12w5-prek-")) assert.equal(isServableGraph(graph), false, `${ref} must stay draft until specialist review`);
          }
        }
        assert.equal(def.coverageMatrix?.PRE_K, "scaffold", `${tutorKey} PRE_K must stay scaffold`);
      });

      it("the real planner composes a full loop for every PreK skill at every level the tutor declares", () => {
        const pedagogyPack = getPedagogyPack(tutorKey)!;
        assert.ok(pedagogyPack, `${tutorKey} pedagogy pack`);
        for (const pack of prekPacks.filter(isK12w5)) {
          const skills = [...new Set(pack.activities.map((a) => a.skillId))];
          assert.equal(skills.length, 3, `${pack.id} teaches three skills`);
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
                tutorKey: tutorKey as never, def, pedagogyPack, contentPack: pack, adaptiveState,
                tenantId: "t", learnerId: "l", tutorProfileVersion: "v",
                allowScaffold: true, objectiveSkillIds: [skillId], draftSupplement: null,
                now: NOW, idFactory: () => "id",
              });
              assert.deepEqual(plan.objective.skillIds, [skillId], `${pack.id} ${level}/${skillId}`);
              const phases = new Set(plan.segments.filter((s) => s.skillId === skillId).map((s) => s.phase));
              for (const phase of ["concept", "worked_example", "guided_practice", "independent_practice", "application", "transfer", "reflection"]) {
                assert.ok(phases.has(phase as never), `${pack.id} ${level}/${skillId} lacks ${phase}: ${[...phases].join(",")}`);
              }
              // Every segment cites only activities of the objective skill.
              for (const segment of plan.segments.filter((s) => s.objectiveRole === "target")) {
                assert.equal(segment.skillId, skillId);
                assert.ok(segment.activityRefs.length > 0, `${segment.segmentId} cites content`);
              }
            }
          }
          // The planner refuses to plan PRE_K as production content: scaffold is env-gated.
          const level = def.functioningLevels[0]!;
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: "PRE_K", functioning_level_profile: { level } },
            functioningLevel: level,
            def,
            aiPersonalizationConsent: false,
            now: NOW,
          });
          assert.throws(
            () => composeLearningPlan({
              tutorKey: tutorKey as never, def, pedagogyPack, contentPack: pack, adaptiveState,
              tenantId: "t", learnerId: "l", tutorProfileVersion: "v",
              objectiveSkillIds: [skills[0]!], draftSupplement: null, now: NOW, idFactory: () => "id",
            }),
            /band_not_authored|scaffold/,
            `${pack.id}: PRE_K must not plan without the scaffold opt-in`,
          );
        }
      });

      it("PreK summative and formative rubrics record the observation ladder, not a quiz score, and the pack opens with an orientation probe", () => {
        const expected = ["Independent", "Prompted", "Partner-assisted", "Not observed"];
        for (const pack of prekPacks.filter(isK12w5)) {
          assert.ok(pack.activities[0]!.tags?.includes(PREK_ORIENTATION_TAG), `${pack.id} opens with the orientation probe`);
          const checked = pack.activities.filter((a) => a.phase === "summative" || a.phase === "formative_check");
          assert.ok(checked.length >= 6, `${pack.id} has ${checked.length} checks`);
          for (const activity of checked) {
            const ladder = activity.rubric?.criteria.find((c) => c.id === "observation");
            assert.ok(ladder, `${activity.id} needs an observation criterion`);
            assert.deepEqual(ladder!.levels.map((l) => l.label), expected);
            assert.equal(ladder!.levels.length, PREK_OBSERVATION_LEVELS.length);
            const notObserved = ladder!.levels.find((l) => l.label === "Not observed")!;
            assert.match(notObserved.descriptor, /never as failure/);
          }
        }
      });

      it("D02 availability reports a PRE_K pack as the leading default source for preK", async () => {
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
          const response = await app.inject({ method: "GET", url: `/api/tutors/${tutorKey}/availability?gradeBand=preK` });
          assert.equal(response.statusCode, 200, response.body);
          const content = response.json().content;
          assert.equal(content.state, "available");
          assert.equal(content.sources[0], `default:${prekPacks[0]!.id}`);
        } finally {
          if (prior === undefined) delete process.env.AIVO_DRAFT_TUTOR_CONTENT;
          else process.env.AIVO_DRAFT_TUTOR_CONTENT = prior;
          await app.close();
        }
      });
    });
  }

  it("the seeded ledger shows no K-2 slice still PreK-via-fallback", () => {
    const ledger = JSON.parse(
      readFileSync(new URL("../../../docs/curriculum/k12-4/coverage-ledger.json", import.meta.url), "utf8"),
    ) as { summary: Record<string, number>; slices: Array<{ tutorKey: string; bandGroup: string; status: string; grades: Array<{ gradeBand: string; exactPackIds: string[] }> }> };
    const k2 = ledger.slices.filter((s) => s.bandGroup === "K-2");
    assert.equal(k2.length, 14);
    for (const slice of k2) {
      const prek = slice.grades.find((g) => g.gradeBand === "PRE_K")!;
      const expected = prek.exactPackIds.length > 0 ? "covered" : "covered_except_prek";
      assert.equal(slice.status, expected, `${slice.tutorKey} K-2`);
      assert.equal(slice.status, "covered", `${slice.tutorKey} K-2 must have a PRE_K-labelled pack`);
      assert.deepEqual(prek.exactPackIds, prekPacksOf(slice.tutorKey).map((p) => p.id), `${slice.tutorKey} PRE_K exactPackIds`);
    }
    assert.equal(ledger.summary.covered_except_prek ?? 0, 0);
    assert.equal(k2.filter((s) => s.status === "covered").length, 14);
  });
});
