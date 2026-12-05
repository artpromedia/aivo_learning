/**
 * CC6 (audit U1, U2): a Lesson Shell lesson that teaches a class unit's
 * objective carries the teacher's uploaded material to generation.
 *
 * Pins:
 *   - the flag: nothing is fetched unless LEARNING_TEACHER_MATERIAL is `on`;
 *   - which lessons get material: a unit target with no binding or a bound
 *     one; never a bridge or an unbound practice lesson, never a non-UUID
 *     unit;
 *   - the fetch: DV1's route with the tenant and objective, the internal key,
 *     malformed excerpts dropped and the set capped; any failure is no
 *     material;
 *   - the grounding key: unchanged when there is no material, different for
 *     different material; `curriculum_context.teacher_material` carries the
 *     wire items;
 *   - end to end: a generated Lesson Shell lesson for a bound class
 *     objective sends the excerpts to ai-svc.
 *
 * The end-to-end case is skipped when DATABASE_URL is unset (fails under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { teacherMaterialContentHash, teacherMaterialWire } from "@aivo/aivo-intelligence-contracts";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { fetchTeacherMaterial, teacherMaterialEnabled, teacherMaterialRequestFor } from "../src/services/teacher-material.js";
import { curriculumContextFor, scriptGroundingKey } from "../src/services/lesson-script-generator.js";
import { GENERATED_LESSONS_FLAG_ENV, GENERATED_LESSONS_KILL_ENV, LESSON_SCRIPT_MODE_ENV } from "../src/services/lesson-script-mode.js";

const SKIP = dbSuiteSkip();
const UNIT = "33333333-3333-4333-8333-333333333333";
const OBJECTIVE = "44444444-4444-4444-8444-444444444444";
const TENANT = "77777777-7777-4777-8777-777777777777";
const ON_ENV = { LEARNING_TEACHER_MATERIAL: "on", FAMILY_SVC_URL: "http://family.test/", INTERNAL_SERVICE_KEY: "test-key" } as NodeJS.ProcessEnv;

function excerpt(kind: string, text: string, extra: Record<string, unknown> = {}) {
  return {
    kind,
    text,
    anchor: { documentId: "doc-1", page: 4, section: "Worked example 2" },
    unitId: UNIT,
    objectiveId: OBJECTIVE,
    contentHash: teacherMaterialContentHash(text),
    ...extra,
  };
}

const contract = (binding: Record<string, unknown> | null, unitId: string | null = UNIT, objectiveId: string | null = OBJECTIVE) =>
  ({ curriculum: { unitId, objectiveId, objectiveBinding: binding } }) as any;

test("the material is off unless LEARNING_TEACHER_MATERIAL is on", async () => {
  assert.equal(teacherMaterialEnabled({}), false);
  assert.equal(teacherMaterialEnabled({ LEARNING_TEACHER_MATERIAL: "true" }), false);
  assert.equal(teacherMaterialEnabled({ LEARNING_TEACHER_MATERIAL: "on" }), true);
  let called = false;
  const out = await fetchTeacherMaterial({
    tenantId: TENANT,
    contract: contract(null),
    env: { ...ON_ENV, LEARNING_TEACHER_MATERIAL: "off" },
    fetchImpl: (async () => {
      called = true;
      return new Response("{}");
    }) as typeof fetch,
  });
  assert.deepEqual(out, []);
  assert.equal(called, false);
});

test("only a lesson that teaches the unit objective gets material", () => {
  assert.deepEqual(teacherMaterialRequestFor(contract(null)), { unitId: UNIT, objectiveId: OBJECTIVE }, "the resolver's unit target");
  assert.deepEqual(
    teacherMaterialRequestFor(contract({ state: "bound", objectiveId: "55555555-5555-4555-8555-555555555555" })),
    { unitId: UNIT, objectiveId: "55555555-5555-4555-8555-555555555555" },
    "a bound class objective asks for that objective",
  );
  assert.equal(teacherMaterialRequestFor(contract({ state: "bridge", objectiveId: OBJECTIVE })), null, "a bridge does not teach the objective");
  assert.equal(teacherMaterialRequestFor(contract({ state: "unbound", objectiveId: OBJECTIVE })), null, "practice only");
  assert.equal(teacherMaterialRequestFor(contract(null, null)), null, "no class unit");
  assert.equal(teacherMaterialRequestFor(contract(null, "unit-7")), null, "a catalogue unit label is not a unit id");
  assert.deepEqual(teacherMaterialRequestFor(contract(null, UNIT, "obj-7")), { unitId: UNIT, objectiveId: null }, "the unit's material when the objective has no id");
  assert.equal(teacherMaterialRequestFor(null), null);
});

test("the fetch asks DV1's route with the internal key, drops malformed excerpts and caps the set", async () => {
  const seen: Array<{ url: string; key: string | null }> = [];
  const long = "x".repeat(1500);
  const out = await fetchTeacherMaterial({
    tenantId: TENANT,
    contract: contract(null),
    env: ON_ENV,
    fetchImpl: (async (url: string, init?: RequestInit) => {
      seen.push({ url, key: (init?.headers as Record<string, string>)["x-internal-key"] ?? null });
      return new Response(
        JSON.stringify({
          unitId: UNIT,
          objectiveId: OBJECTIVE,
          sourceVersionId: null,
          degradedReason: null,
          excerpts: [
            excerpt("worked_example", "Step 1: find the unit rate."),
            excerpt("vocabulary", "ratio, rate, unit rate"),
            excerpt("not_a_kind", "dropped"),
            { ...excerpt("passage", "no hash"), contentHash: "nope" },
            excerpt("passage", long),
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch,
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0]!.url, `http://family.test/api/family/internal/curriculum/units/${UNIT}/material?tenantId=${TENANT}&objectiveId=${OBJECTIVE}`);
  assert.equal(seen[0]!.key, "test-key");
  assert.deepEqual(out.map((e) => e.kind), ["worked_example", "vocabulary", "passage"]);
  assert.equal(out[2]!.text.length, 1200, "an excerpt is capped");
  assert.equal(out[2]!.contentHash, teacherMaterialContentHash(out[2]!.text), "the hash names what is sent");
});

test("any failure is no material", async () => {
  const run = (impl: typeof fetch, env: NodeJS.ProcessEnv = ON_ENV) => fetchTeacherMaterial({ tenantId: TENANT, contract: contract(null), env, fetchImpl: impl });
  assert.deepEqual(await run((async () => new Response("{}", { status: 404 })) as typeof fetch), []);
  assert.deepEqual(await run((async () => new Response("not json", { status: 200 })) as typeof fetch), []);
  assert.deepEqual(await run((async () => { throw new Error("connect refused"); }) as typeof fetch), []);
  const never = (async () => { throw new Error("must not be called"); }) as typeof fetch;
  assert.deepEqual(await run(never, { ...ON_ENV, FAMILY_SVC_URL: "" }), [], "no family-svc URL");
  assert.deepEqual(await run(never, { LEARNING_TEACHER_MATERIAL: "on", FAMILY_SVC_URL: "http://family.test" }), [], "no internal key");
});

test("the grounding key changes with the material and only with it; the context carries the wire items", () => {
  const base = {
    tutorSlug: "nova",
    subject: "math",
    skillCode: "ccss-math.6.RP.A.3",
    topic: "Unit rates",
    gradeTarget: "6",
    deliveryLevel: "6",
    locale: "en",
    functioningLevel: "STANDARD",
    accessPlanClass: "standard",
  } as any;
  const a = [excerpt("worked_example", "Step 1: find the unit rate.")] as any;
  const b = [excerpt("worked_example", "Step 1: find the unit price.")] as any;
  assert.equal(scriptGroundingKey({ ...base, teacherMaterial: [] }), scriptGroundingKey(base), "no material keeps the key");
  assert.notEqual(scriptGroundingKey({ ...base, teacherMaterial: a }), scriptGroundingKey(base));
  assert.notEqual(scriptGroundingKey({ ...base, teacherMaterial: a }), scriptGroundingKey({ ...base, teacherMaterial: b }));
  assert.equal(scriptGroundingKey({ ...base, teacherMaterial: a }), scriptGroundingKey({ ...base, teacherMaterial: [...a] }));

  const withContract = {
    ...base,
    instructionContract: {
      contractVersion: "v",
      digest: "d",
      curriculum: { authority: "teacher", curriculumVersionId: null, curriculumDigest: null, unitId: UNIT, unitTitle: "Ratios", objectiveId: OBJECTIVE, standardCodes: [], framework: null, targetGrade: "6", objectiveGradeBand: "6", targetStatus: "resolved", objectiveBinding: null },
      skills: { targetSkill: null, bridgeSkills: [] },
      sequence: { objectives: [] },
      access: {},
      language: {},
      sources: { pinned: [], required: false },
    },
  } as any;
  assert.equal(curriculumContextFor(withContract)?.teacher_material, undefined);
  assert.deepEqual(curriculumContextFor({ ...withContract, teacherMaterial: a })?.teacher_material, teacherMaterialWire(a));
});

/* ------------------------------ end to end ------------------------------- */

const SAVED: Record<string, string | undefined> = {};
const TOUCHED = ["LEARNING_TEACHER_MATERIAL", "FAMILY_SVC_URL", "INTERNAL_SERVICE_KEY", LESSON_SCRIPT_MODE_ENV, GENERATED_LESSONS_FLAG_ENV, GENERATED_LESSONS_KILL_ENV, "AIVO_LESSON_RESERVE_REFILL"];
const realFetch = globalThis.fetch;
let h: any;

before(async () => {
  if (SKIP) return;
  for (const key of TOUCHED) SAVED[key] = process.env[key];
  const { bootHarness } = await import("./helpers/k12-7-harness.js");
  h = await bootHarness();
});

after(async () => {
  globalThis.fetch = realFetch;
  for (const key of TOUCHED) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
  if (SKIP) return;
  const reserve = await import("../src/services/lesson-reserve.js");
  await reserve.reserveIdle();
  await h?.close();
});

test("[stub generation] a generated lesson for a bound class objective sends the teacher's material to ai-svc", { skip: SKIP, timeout: 180_000 }, async () => {
  const { seedFamily } = await import("./helpers/k12-7-harness.js");
  const { stubLessonForWireBody } = await import("./helpers/c9-stub-lesson.js");
  const runner = await import("../src/services/lesson-reserve-runner.js");
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_required";
  process.env[GENERATED_LESSONS_FLAG_ENV] = "true";
  delete process.env[GENERATED_LESSONS_KILL_ENV];
  process.env.AIVO_LESSON_RESERVE_REFILL = "off";
  process.env.LEARNING_TEACHER_MATERIAL = "on";
  process.env.FAMILY_SVC_URL = "http://family.test";
  process.env.INTERNAL_SERVICE_KEY = "test-key";

  const fam = await seedFamily(h, { label: "cc6", grade: "6", deliveryLevel: "6" });
  await h.db.update(h.dbm.learnerProfiles).set({ baselineCompletedAt: new Date() } as any).where(h.orm.eq(h.dbm.learnerProfiles.learnerId, fam.learnerId));
  const material = [excerpt("worked_example", "Step 1: find the unit rate."), excerpt("vocabulary", "ratio, rate, unit rate")];
  const materialAsks: string[] = [];
  const generateContexts: any[] = [];
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (url.includes("/api/ai/generate")) {
      const body = JSON.parse(init?.body ?? "{}");
      generateContexts.push(body.curriculum_context ?? null);
      return new Response(
        JSON.stringify({
          content: JSON.stringify(stubLessonForWireBody(body)),
          model: "stub-generation", prompt_tokens: 10, completion_tokens: 200,
          quality_score: 0.95, quality_gate_passed: true, quality_gate_log: { gates: [] },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.startsWith("http://family.test/api/family/internal/curriculum/units/")) {
      materialAsks.push(url);
      return new Response(JSON.stringify({ unitId: UNIT, objectiveId: OBJECTIVE, excerpts: material, sourceVersionId: null, degradedReason: null }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.includes("/curriculum-context")) {
      return new Response(
        JSON.stringify({
          learnerId: fam.learnerId,
          tenantId: fam.tenantId,
          subject: "math",
          schoolingMode: "in_school",
          deliveryMode: "school_sync",
          curriculumSource: "teacher_uploaded_plan",
          curriculumSourceId: "asg-cc6",
          curriculumVersionId: "22222222-2222-4222-8222-222222222222",
          sourceStatus: "published",
          gradeLevel: "6",
          activeUnit: "Ratios & unit rates",
          activeUnitId: UNIT,
          timezone: "America/Chicago",
          resolutionState: "resolved",
          resolverVersion: "curriculum-resolver/2",
          standards: ["6.RP.A.2"],
          objectiveDetails: [
            {
              id: OBJECTIVE,
              text: "Use ratio reasoning to solve unit-rate problems.",
              requirement: "required",
              standardCodes: ["6.RP.A.2"],
              skillRefs: ["ccss-math.6.RP.A.3"],
              mappingStatus: "confirmed",
            },
          ],
          provenance: {
            schoolingMode: "in_school",
            deliveryMode: "school_sync",
            curriculumSource: "teacher_uploaded_plan",
            gradeLevel: "6",
            unitId: UNIT,
            objectiveIds: [OBJECTIVE],
            curriculumVersionId: "22222222-2222-4222-8222-222222222222",
            assignmentId: "asg-cc6",
            degradationReason: null,
          },
          degradationReason: null,
          fallbackUsed: false,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;

  const r = await runner.driveShellReserveFill(h.app, h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: "nova", trigger: "nightly" });
  assert.equal(r.statusCode, 200, JSON.stringify(r));
  assert.ok(r.filled > 0, JSON.stringify(r));
  assert.ok(materialAsks.length > 0, "the material was asked for");
  assert.ok(materialAsks[0]!.includes(`tenantId=${fam.tenantId}`));
  const withMaterial = generateContexts.filter((ctx) => Array.isArray(ctx?.teacher_material));
  assert.ok(withMaterial.length > 0, `a generation carried teacher_material (${JSON.stringify(generateContexts.map((c) => c?.classObjective?.binding ?? null))})`);
  assert.deepEqual(withMaterial[0].teacher_material, teacherMaterialWire(material as any));
});
