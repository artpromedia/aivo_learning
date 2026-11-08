import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import Fastify from "fastify";
import {
  GRADE_BAND_GROUPS,
  gradeBandGroupOf,
  normalizeExtendedGradeBand,
  type GradeBandGroup,
} from "@aivo/scoring";
import { getSeededPack } from "@aivo/content-pack";
import { getTutorDefinition, listTutorDefinitions } from "../src/modes/registry.js";
import { resolvePlanContentPacks } from "../src/routes/learningPlan.js";
import { registerTutorAvailabilityRoutes } from "../src/routes/tutorAvailability.js";

type GradeCoverage = {
  gradeBand: string;
  packIds: string[];
  exactPackIds: string[];
  starterPackIds: string[];
};

type CoverageSlice = {
  tutorKey: string;
  bandGroup: GradeBandGroup;
  status: "covered" | "covered_except_prek" | "starter_only" | "missing";
  grades: GradeCoverage[];
};

const BAND_CODE: Record<GradeBandGroup, string> = {
  "K-2": "k2",
  "3-5": "g35",
  "6-8": "g68",
  "9-12": "g912",
};
const SCHOOL_GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

const ledger = JSON.parse(
  readFileSync(new URL("../../../docs/curriculum/k12-4/coverage-ledger.json", import.meta.url), "utf8"),
) as { schemaVersion: number; summary: Record<string, number>; slices: CoverageSlice[] };

function expectedContent(grade: GradeCoverage | undefined) {
  if (!grade) return { state: "unsupported_band", sources: [] };
  if (grade.packIds.length) {
    return { state: "available", sources: grade.packIds.map((id) => `default:${id}`) };
  }
  if (grade.starterPackIds.length) {
    return { state: "starter_floor_only", sources: ["starter"] };
  }
  return { state: "unavailable", sources: [] };
}

it("K12-4 ledger matches seed-only D02 availability for every declared tutor grade", async (t) => {
  assert.equal(ledger.schemaVersion, 2);
  assert.deepEqual(
    ledger.slices.map(({ tutorKey, bandGroup }) => `${tutorKey}/${bandGroup}`).sort(),
    listTutorDefinitions()
      .flatMap(([key]) => GRADE_BAND_GROUPS.map((group) => `${key}/${group}`))
      .sort(),
    "the ledger must contain every tutor and band group exactly once",
  );

  // Exercise the real route and pack resolvers with an empty CMS and
  // quarantine register. Content coverage in the ledger comes from code seeds.
  let quarantined: Array<{ scopeValue: string }> = [];
  const db = {
    select: (projection?: Record<string, unknown>) => ({
      from: () => Object.assign([], {
        where: async () => projection && "scopeValue" in projection ? quarantined : [],
      }),
    }),
  };
  const app = Fastify({ logger: false });
  const priorDraftPolicy = process.env.AIVO_DRAFT_TUTOR_CONTENT;
  process.env.AIVO_DRAFT_TUTOR_CONTENT = "deny";
  t.after(async () => {
    if (priorDraftPolicy === undefined) delete process.env.AIVO_DRAFT_TUTOR_CONTENT;
    else process.env.AIVO_DRAFT_TUTOR_CONTENT = priorDraftPolicy;
    await app.close();
  });
  registerTutorAvailabilityRoutes(app, db);

  async function assertAvailability(tutorKey: string, requested: string, grade?: GradeCoverage) {
    const response = await app.inject({
      method: "GET",
      url: `/api/tutors/${tutorKey}/availability?gradeBand=${encodeURIComponent(requested)}`,
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(
      response.json().content,
      expectedContent(grade),
      `${tutorKey} / ${requested} D02 content`,
    );
  }

  for (const slice of ledger.slices) {
    const { tutorKey, bandGroup, grades } = slice;
    await t.test(`${tutorKey} / ${bandGroup}`, async () => {
      const tutor = getTutorDefinition(tutorKey);
      assert.ok(tutor);
      const declaredGrades = tutor.gradeBands.filter((grade) => {
        const normalized = normalizeExtendedGradeBand(grade);
        assert.ok(normalized, `${tutorKey} declares unknown grade ${grade}`);
        return gradeBandGroupOf(normalized) === bandGroup;
      });
      assert.deepEqual(
        grades.map(({ gradeBand }) => gradeBand).sort(),
        [...declaredGrades].sort(),
        "ledger grades must match the tutor's declared scope",
      );

      const gradeStates = grades.map((grade) => expectedContent(grade).state);
      let expectedStatus: CoverageSlice["status"] = "missing";
      if (gradeStates.length && gradeStates.every((state) => state === "available")) {
        // K12-5: a K-2 pack resolving for PRE_K is access fallback, not PreK
        // coverage. The slice is covered only when a PRE_K-labelled pack exists.
        const prek = grades.find((grade) => grade.gradeBand === "PRE_K");
        expectedStatus = prek && prek.exactPackIds.length === 0 ? "covered_except_prek" : "covered";
      } else if (gradeStates.includes("starter_floor_only") && !gradeStates.includes("unavailable")) {
        expectedStatus = "starter_only";
      }
      assert.equal(slice.status, expectedStatus);
      for (const grade of grades) {
        assert.deepEqual(
          grade.exactPackIds,
          grade.packIds.filter((id) => getSeededPack(id)?.gradeBand === grade.gradeBand),
          `${tutorKey} / ${grade.gradeBand} exactPackIds are the packs labelled for that grade`,
        );
      }

      for (const grade of grades) {
        const candidates = resolvePlanContentPacks(tutorKey, undefined, grade.gradeBand, {
          AIVO_DRAFT_TUTOR_CONTENT: "deny",
        });
        assert.deepEqual(
          candidates.map(({ pack, source }) => ({ id: pack.id, source })),
          [
            ...grade.packIds.map((id) => ({ id, source: `default:${id}` })),
            ...grade.starterPackIds.map((id) => ({ id, source: "starter" })),
          ],
          `${tutorKey} / ${grade.gradeBand} plan candidates in serving order`,
        );
        await assertAvailability(tutorKey, grade.gradeBand, grade);
      }

      // Profile band codes resolve against the lowest declared school grade
      // in the group. PreK has a separate profile code and ADULT is separate.
      const firstSchoolGrade = SCHOOL_GRADES.find((grade) => declaredGrades.includes(grade));
      await assertAvailability(
        tutorKey,
        BAND_CODE[bandGroup],
        grades.find((grade) => grade.gradeBand === firstSchoolGrade),
      );
      if (bandGroup === "K-2") {
        await assertAvailability(tutorKey, "preK", grades.find((grade) => grade.gradeBand === "PRE_K"));
      }
      if (bandGroup === "9-12" && !declaredGrades.includes("ADULT")) {
        await assertAvailability(tutorKey, "ADULT");
      }
    });
  }

  await t.test("D02 distinguishes the starter floor from reviewed default coverage", async () => {
    const candidates = resolvePlanContentPacks("nova", undefined, "K", {
      AIVO_DRAFT_TUTOR_CONTENT: "deny",
    });
    const starter = candidates.find(({ source }) => source === "starter");
    assert.ok(starter, "Nova K supplies a starter pack for the quarantine test");
    quarantined = candidates.filter(({ source }) => source.startsWith("default:")).map(({ pack }) => {
      assert.ok(pack.review?.contentDigest, `${pack.id} must have a reviewed digest`);
      return { scopeValue: pack.review.contentDigest };
    });
    assert.ok(quarantined.length, "Nova K supplies reviewed defaults for the quarantine test");
    await assertAvailability("nova", "K", {
      gradeBand: "K",
      packIds: [],
      starterPackIds: [starter.pack.id],
    });
  });
});
