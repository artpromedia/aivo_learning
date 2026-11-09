/**
 * BX06 coverage fixes (family-svc half): grade-correct deterministic mapping
 * and jurisdiction-aware standards validation.
 *
 * The BX06 coverage measurement (28 test syllabi / 131 objectives) found
 * 43 of 46 standard matches pointing at a skill of a DIFFERENT grade (a
 * grade-less fragment "NBT.A.1" matched K/2/5.NBT…) and 0% confirmed, because
 * validate-standards sent curriculum-svc a bare {country:"US"} and got 409
 * selection_required. Pins:
 *   - a grade-prefixed code maps only to skills of ITS grade (the code's
 *     grade wins over the class grade);
 *   - a grade-less fragment alone never maps without a class grade, and only
 *     to the class grade's skill with one;
 *   - a fragment next to its prefixed form maps once, to the right grade;
 *   - codes are deduped; exact framework-code matches beat near matches;
 *     no cross-subject match;
 *   - validation sends the pins the teacher's world has, from ONE tier (the
 *     teacher's school's state + ZIP; the tenant's district LEAID only when
 *     the NCES rows confirm it is that school's place), in the
 *     catalogue's exact notation, at the code's own grade band; a resolved
 *     200 marks codes valid → the published mapping is `confirmed`;
 *   - a 409 selection_required (or an unresolved 200) keeps them pending →
 *     the mapping stays `proposed` and does not steer under default policy.
 * Real Postgres for the route cases; external services stubbed at fetch.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { distributeUnitStandards } from "../src/lib/curriculum-parse.js";
import {
  dedupeStandardCodes,
  deterministicMapping,
  effectiveValidated,
  findGraphSkill,
  graphsForSubject,
  isFragmentOf,
  objectiveStandardsForMatching,
  skillsForStandardCode,
  standardCodeGrades,
  standardForMappingFromRow,
  type StandardForMapping,
} from "../src/lib/objective-mapping.js";
import { catalogueNotations, catalogueQuery } from "../src/lib/standards-validation.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);
const realFetch = globalThis.fetch;

const map = (codes: Array<{ code: string; validated: boolean }>, grade: string | null, subject = "math", text = "x") =>
  deterministicMapping({ id: "o", text, standards: codes }, { tenantId: null, subject, grade });
const ids = (m: ReturnType<typeof deterministicMapping>) => m?.skillRefs.map((r) => r.skillId) ?? null;

// ---------------------------------------------------------------------------
// Pure: grade-correct deterministic mapping
// ---------------------------------------------------------------------------

test("code grades: a code's own grade (or range) is read; fragments carry none", () => {
  assert.deepEqual(standardCodeGrades("3.NBT.A.1"), ["3"]);
  assert.deepEqual(standardCodeGrades("K.CC.A.1"), ["K"]);
  assert.deepEqual(standardCodeGrades("CCSS.MATH.CONTENT.4.NBT.B.4"), ["4"]);
  assert.deepEqual(standardCodeGrades("ccss-math.4.NBT.B.4"), ["4"]);
  assert.deepEqual(standardCodeGrades("HSA-SSE.A.1"), ["9", "10", "11", "12"]);
  assert.deepEqual(standardCodeGrades("RL.3.1"), ["3"]);
  assert.deepEqual(standardCodeGrades("RI.9-10.6"), ["9", "10"]);
  assert.deepEqual(standardCodeGrades("3-5-ETS1-1"), ["3", "4", "5"]);
  assert.deepEqual(standardCodeGrades("MS-LS1-1"), ["6", "7", "8"]);
  assert.equal(standardCodeGrades("NBT.A.1"), null);
  assert.equal(standardCodeGrades("Standard 1"), null);
  assert.equal(isFragmentOf("NBT.A.1", "3.NBT.A.1"), true);
  assert.equal(isFragmentOf("RL.1", "RL.3.1"), true);
  assert.equal(isFragmentOf("SSE.A.1", "HSA-SSE.A.1"), true);
  assert.equal(isFragmentOf("3.NBT.A.1", "NBT.A.1"), false);
  assert.equal(isFragmentOf("NBT.A.1", "NBT.A.1"), false);
  assert.deepEqual(dedupeStandardCodes(["3.NBT.A.1", "NBT.A.1", "3.nbt.a.1", "3.MD.C.7", "MD.C.7", "OA.A.1"]), [
    "3.NBT.A.1",
    "3.MD.C.7",
    "OA.A.1",
  ]);
});

test("grade-prefixed codes map only to skills of THEIR grade (the code's grade wins)", () => {
  // No class grade: each prefixed code → its own grade's skill only.
  assert.deepEqual(ids(map([{ code: "2.NBT.A.1", validated: false }], null)), ["ccss-math.2.NBT.A.1"]);
  assert.deepEqual(ids(map([{ code: "K.NBT.A.1", validated: false }], null)), ["ccss-math.K.NBT.A.1"]);
  assert.deepEqual(ids(map([{ code: "5.NBT.B.5", validated: false }], null)), ["ccss-math.5.NBT.B.5"]);
  // A class grade that disagrees never moves the code to another grade.
  assert.deepEqual(ids(map([{ code: "2.NBT.A.1", validated: true }], "5")), ["ccss-math.2.NBT.A.1"]);
  assert.deepEqual(ids(map([{ code: "5.NBT.B.5", validated: true }], "2")), ["ccss-math.5.NBT.B.5"]);
  // Since the 2026-11-06 graph promotion, grade 3 HAS an NBT.A.1 skill
  // (k12w1-math-k-8) — the code maps to ITS grade's skill, and a class grade
  // that disagrees still never moves it to another grade's cluster.
  assert.deepEqual(ids(map([{ code: "3.NBT.A.1", validated: true }], null)), ["ccss-math.3.NBT.A.1"]);
  assert.deepEqual(ids(map([{ code: "3.NBT.A.1", validated: true }], "2")), ["ccss-math.3.NBT.A.1"]);
  // A prefixed code whose grade has no graph skill anywhere still maps to
  // NOTHING — never to the same cluster in another grade.
  assert.equal(map([{ code: "3.NBT.A.9", validated: true }], null), null);
  // HS codes stay in 9–12; the dotted spelling is the same standard.
  assert.deepEqual(ids(map([{ code: "HSA-SSE.A.2", validated: false }], null)), ["ccss-math.HSA.SSE.A.2"]);
  assert.deepEqual(ids(map([{ code: "HSA.SSE.A.2", validated: false }], "4")), ["ccss-math.HSA.SSE.A.2"]);
  // Every hit of a prefixed code is at its grade.
  for (const code of ["1.NBT.B.2", "2.NBT.B.5", "4.NBT.B.4", "4.NBT.4"]) {
    const m = map([{ code, validated: false }], null);
    assert.ok(m, code);
    assert.ok(m!.skillRefs.every((r) => r.skillId.startsWith(`ccss-math.${code[0]}.`)), code);
  }
});

test("draft skills never enter objective-mapping candidates but stored references still resolve", () => {
  // The MECHANISM: no mapping candidate graph is ever draft. Since the
  // 2026-11-06 owner promotion (draft → reviewed) no checked-in graph is
  // draft, so the former draft canary (ccss-math.4.OA.A.3.modeling) now
  // resolves as reviewed and legitimately enters candidates.
  assert.ok(graphsForSubject("math").every((g) => g.status !== "draft"));
  assert.equal(findGraphSkill("ccss-math.4.OA.A.3.modeling")?.graph.status, "reviewed");
  const mapped = map([{ code: "4.OA.A.3", validated: false }], "4", "math");
  assert.ok(mapped);
  // The exact framework-code skill still wins; every ref is at grade 4.
  assert.ok(ids(mapped)!.includes("ccss-math.4.OA.A.3"), JSON.stringify(ids(mapped)));
  assert.ok(
    mapped!.skillRefs.every((r) => r.skillId.includes(".4.")),
    JSON.stringify(mapped!.skillRefs),
  );
  assert.equal(mapped?.mappingStatus, "proposed");
  // With an unknown subject the code is now AMBIGUOUS (two promoted skills
  // carry 4.OA.A.3 — the scope_conflict pair) and the deterministic mapper
  // refuses to guess rather than picking one.
  assert.equal(map([{ code: "4.OA.A.3", validated: false }], "4", "other"), null);
});

test("a grade-less fragment alone never maps without a class grade; with one, only at that grade", () => {
  assert.equal(map([{ code: "NBT.A.1", validated: true }], null), null);
  assert.equal(map([{ code: "NBT.B.5", validated: false }], null), null);
  // A fragment typed in the objective text is no different.
  assert.equal(map([], null, "math", "Students round numbers (NBT.A.1)"), null);
  // Class grade 2 → the grade-2 skill only (K.NBT.A.1 exists too and is not offered).
  assert.deepEqual(ids(map([{ code: "NBT.A.1", validated: false }], "2")), ["ccss-math.2.NBT.A.1"]);
  // Class grade 3 → its OWN NBT.A.1 skill (k12w1-math-k-8, servable since the
  // 2026-11-06 promotion) — never K's or 2's.
  assert.deepEqual(ids(map([{ code: "NBT.A.1", validated: true }], "3")), ["ccss-math.3.NBT.A.1"]);
  // A class grade with no such skill anywhere still maps to nothing.
  assert.equal(map([{ code: "NBT.A.9", validated: true }], "3"), null);
  // An unknown subject never matches a grade-less code at all.
  assert.equal(map([{ code: "NBT.A.1", validated: true }], "2", "other"), null);
});

test("a fragment next to its prefixed form maps ONCE, to the prefixed code's grade", () => {
  const m = map(
    [
      { code: "2.NBT.A.1", validated: false },
      { code: "NBT.A.1", validated: false },
    ],
    null,
  );
  assert.deepEqual(ids(m), ["ccss-math.2.NBT.A.1"]);
  assert.deepEqual(m!.matchedStandardCodes, ["2.NBT.A.1"]);
  assert.equal(m!.mappingStatus, "proposed");
  // Even with a class grade where the fragment WOULD match, it is ignored.
  const m5 = map(
    [
      { code: "5.NBT.B.5", validated: true },
      { code: "NBT.B.5", validated: true },
    ],
    "2",
  );
  assert.deepEqual(ids(m5), ["ccss-math.5.NBT.B.5"]);
  assert.deepEqual(m5!.matchedStandardCodes, ["5.NBT.B.5"]);
  // Same from the objective text.
  const fromText = map([{ code: "NBT.A.1", validated: false }], "K", "math", "Count to 100 (2.NBT.A.1)");
  assert.deepEqual(ids(fromText), ["ccss-math.2.NBT.A.1"]);
});

test("codes are deduped (a validated duplicate wins); exact framework code beats a near match; no cross-subject", () => {
  const std = objectiveStandardsForMatching({
    id: "o",
    text: "Add (4.NBT.B.4)",
    standards: [
      { code: "CCSS.MATH.CONTENT.4.NBT.B.4", validated: false },
      { code: "4.nbt.b.4", validated: true },
    ],
  });
  assert.equal(std.length, 1);
  assert.equal(std[0]!.validated, true);
  const m = map(
    [
      { code: "4.NBT.B.4", validated: false },
      { code: "CCSS.MATH.CONTENT.4.NBT.B.4", validated: true },
    ],
    "4",
  );
  assert.equal(m!.mappingStatus, "confirmed");
  assert.deepEqual(m!.matchedStandardCodes.length, 1);

  // Synthetic graph: an exact framework-code skill and an id-suffix skill.
  const graph: any = {
    id: "g",
    subject: "math",
    skills: [
      { id: "exact.node", title: "Exact", gradeBand: "4", prerequisites: [], frameworkRefs: [{ framework: "F", code: "4.NBT.B.4" }] },
      { id: "legacy.4.NBT.B.4", title: "Near", gradeBand: "4", prerequisites: [], frameworkRefs: [{ framework: "F", code: "LEG-1" }] },
      { id: "other.grade", title: "G5", gradeBand: "5", prerequisites: [], frameworkRefs: [{ framework: "F", code: "NBT.B.4" }] },
    ],
  };
  assert.deepEqual(skillsForStandardCode("4.NBT.B.4", [graph], null).map((h) => h.skill.id), ["exact.node"]);
  // A fragment's exact framework code at another grade is still refused.
  assert.deepEqual(skillsForStandardCode("NBT.B.4", [graph], "4").map((h) => h.skill.id), ["legacy.4.NBT.B.4"]);
  assert.deepEqual(skillsForStandardCode("NBT.B.4", [graph], null), []);

  // An ELA code in a math syllabus maps to nothing.
  assert.equal(map([{ code: "RL.4.1", validated: true }], "4", "math"), null);
});

test("parse: fragments next to their prefixed form are not stored; a code-only unit keeps its codes", () => {
  const dist = distributeUnitStandards({
    title: "Place value",
    learning_objectives: ["Round to the nearest 10 (3.NBT.A.1)", "Find the area of rectangles"],
    standards_addressed: ["3.NBT.A.1", "NBT.A.1", "3.MD.C.7", "MD.C.7"],
  });
  // 3.MD.C.7 is named by no objective: unit-level on both, never on the first only.
  assert.deepEqual(dist, [
    { text: "Round to the nearest 10 (3.NBT.A.1)", codes: ["3.NBT.A.1"], unitCodes: ["3.MD.C.7"] },
    { text: "Find the area of rectangles", codes: [], unitCodes: ["3.MD.C.7"] },
  ]);
  const structured = distributeUnitStandards({
    title: "U",
    objectives: [{ text: "x", standard_codes: ["4.NF.B.3", "NF.B.3"] }],
    standards_addressed: ["NF.B.3", "4.NF.B.3"],
  });
  assert.deepEqual(structured, [{ text: "x", codes: ["4.NF.B.3"] }]);
  // No objective sentence, but codes → one review-gated objective with the
  // unit's own title (no code dropped, no text invented).
  assert.deepEqual(distributeUnitStandards({ title: "Fractions", standards_addressed: ["3.NF.A.1", "NF.A.1"] }), [
    { text: "Fractions", codes: ["3.NF.A.1"] },
  ]);
  assert.deepEqual(distributeUnitStandards({ title: "Fractions" }), []);
});

test("catalogue query: exact catalogue notations at the code's own grade band; fragments only at the class grade", () => {
  assert.deepEqual(catalogueNotations("4.NBT.B.5"), ["4.NBT.B.5", "ccss.math.4.nbt.b.5"]);
  assert.deepEqual(catalogueNotations("CCSS.Math.Content.3.NF.A.1"), [
    "CCSS.Math.Content.3.NF.A.1",
    "3.NF.A.1",
    "ccss.math.3.nf.a.1",
  ]);
  assert.deepEqual(catalogueNotations("HSA-SSE.A.2"), ["HSA-SSE.A.2", "ccss.math.hsa.sse.a.2"]);
  assert.ok(catalogueNotations("RL.3.1").includes("ccss.ela.rl.3.1"));
  assert.deepEqual(catalogueQuery("5.NBT.B.5", "4")!.bands, ["5"]);
  // A range code is asked at EVERY band it names (class grade first).
  assert.deepEqual(catalogueQuery("RI.9-10.6", "10")!.bands, ["10", "9"]);
  assert.deepEqual(catalogueQuery("RI.9-10.6", null)!.bands, ["9", "10"]);
  assert.equal(catalogueQuery("NBT.A.1", null), null);
  const frag = catalogueQuery("NBT.A.1", "3")!;
  assert.deepEqual(frag.bands, ["3"]);
  assert.equal(frag.resolvedAs, "3.NBT.A.1");
  assert.ok(frag.inputs.includes("ccss.math.3.nbt.a.1"));
});

// ---------------------------------------------------------------------------
// DB-backed: validate-standards → publish
// ---------------------------------------------------------------------------

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false, bodyLimit: 32 * 1024 * 1024 });
  (app as any).db = db;
  await registerCurriculumWorkspaceRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
    globalThis.fetch = realFetch;
  };
  _shared = { app, db };
  return _shared;
}

/** NCES rows this file inserted (removed before teardown). */
const ncesInserted: { districts: string[]; zips: Array<{ zip: string; ncesId: string }> } = { districts: [], zips: [] };

/** Seed (idempotently) an NCES district + its ZIPs so the tier cross-check can confirm it. */
async function seedNces(db: any, ncesId: string, state: string, zips: string[]) {
  const s = await import("@aivo/db");
  const d = await db
    .insert(s.ncesDistricts)
    .values({ ncesId, name: `Test district ${ncesId}`, state } as any)
    .onConflictDoNothing()
    .returning({ ncesId: s.ncesDistricts.ncesId });
  if (d.length > 0) ncesInserted.districts.push(ncesId);
  for (const zip of zips) {
    const { and, eq } = await import("drizzle-orm");
    const have = await db
      .select()
      .from(s.zipNcesDistrict)
      .where(and(eq(s.zipNcesDistrict.zip, zip), eq(s.zipNcesDistrict.ncesId, ncesId)));
    if (have.length > 0) continue;
    await db.insert(s.zipNcesDistrict).values({ zip, ncesId, weight: 1, dominant: true } as any);
    ncesInserted.zips.push({ zip, ncesId });
  }
}

after(async () => {
  if (_shared && (ncesInserted.zips.length > 0 || ncesInserted.districts.length > 0)) {
    const s = await import("@aivo/db");
    const { and, eq, inArray } = await import("drizzle-orm");
    for (const z of ncesInserted.zips) {
      await _shared.db
        .delete(s.zipNcesDistrict)
        .where(and(eq(s.zipNcesDistrict.zip, z.zip), eq(s.zipNcesDistrict.ncesId, z.ncesId)));
    }
    if (ncesInserted.districts.length > 0) {
      await _shared.db.delete(s.ncesDistricts).where(inArray(s.ncesDistricts.ncesId, ncesInserted.districts));
    }
  }
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
const uniq = (p: string) => `${p}-${RUN}-${++counter}`;

async function auth(user: any, tenantId: string, role: string) {
  const { signJWT } = await import("@aivo/security");
  return { authorization: `Bearer ${await signJWT({ sub: user.id, tenantId, role, email: user.email }, "10m")}` };
}

/**
 * Tenant + teacher + learner (accepted) + a grade-4 NEEDS_REVIEW math draft.
 * `school` puts the teacher in a classroom at a school with that state/ZIP;
 * `tenantDistrict` gives the tenant a live DISTRICT-scope assignment row.
 */
async function world(
  db: any,
  objectives: Array<{ text: string; codes: Array<string | { code: string; unit: true }> }>,
  opts: { school?: { state: string; zip: string }; tenantDistrict?: string; grade?: string } = {},
) {
  const s = await import("@aivo/db");
  const [tenant] = await db.insert(s.tenants).values({ name: uniq("bx06v"), type: "B2B_DISTRICT", settings: {} } as any).returning();
  const mk = async (role: string, name: string) =>
    (
      await db
        .insert(s.users)
        .values({ tenantId: tenant.id, name, role, email: `${uniq(role.toLowerCase())}@test.local`, emailVerified: true } as any)
        .returning()
    )[0];
  const parent = await mk("PARENT", "Parent");
  const teacher = await mk("TEACHER", "Ms Rivera");
  const learnerUser = await mk("LEARNER", "Kid");
  const [learner] = await db
    .insert(s.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Kid", gradeLevel: "4" } as any)
    .returning();
  await db.insert(s.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: teacher.email,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
    source: "parent_invited",
  } as any);
  if (opts.school) {
    const [school] = await db
      .insert(s.schools)
      .values({ tenantId: tenant.id, name: uniq("school"), state: opts.school.state, zip: opts.school.zip } as any)
      .returning();
    await db
      .insert(s.classrooms)
      .values({ schoolId: school.id, tenantId: tenant.id, name: "4A", gradeLevel: "4", teacherId: teacher.id } as any);
  }
  const [source] = await db
    .insert(s.curriculumSources)
    .values({
      tenantId: tenant.id,
      authorityType: "classroom_teacher",
      authorityName: "Ms Rivera",
      authorityRef: teacher.id,
      sourceType: "teacher_upload",
      createdBy: teacher.id,
    } as any)
    .returning();
  const [version] = await db
    .insert(s.curriculumVersions)
    .values({
      sourceId: source.id,
      tenantId: tenant.id,
      title: "Grade 4 Math",
      subject: "math",
      gradeLevel: opts.grade ?? "4",
      status: "NEEDS_REVIEW",
      createdBy: teacher.id,
    } as any)
    .returning();
  if (opts.tenantDistrict) {
    // The tenant's district row: a district-adopted version assigned to the LEA.
    const [districtVersion] = await db
      .insert(s.curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId: tenant.id,
        title: "District math",
        subject: "math",
        status: "PUBLISHED",
        createdBy: teacher.id,
      } as any)
      .returning();
    await db.insert(s.curriculumAssignments).values({
      curriculumVersionId: districtVersion.id,
      tenantId: tenant.id,
      scopeType: "DISTRICT",
      scopeId: opts.tenantDistrict,
      subject: "math",
      effectiveFrom: "2026-08-01",
      status: "active",
      assignedBy: teacher.id,
      authorityLevel: "district",
    } as any);
  }
  const [unit] = await db
    .insert(s.curriculumVersionUnits)
    .values({ versionId: version.id, orderIndex: 0, title: "Operations", durationWeeks: 3 } as any)
    .returning();
  const objectiveIds: string[] = [];
  for (let i = 0; i < objectives.length; i++) {
    const [obj] = await db
      .insert(s.curriculumUnitObjectives)
      .values({ unitId: unit.id, orderIndex: i, objectiveText: objectives[i]!.text } as any)
      .returning();
    objectiveIds.push(obj.id);
    for (const c of objectives[i]!.codes) {
      const code = typeof c === "string" ? c : c.code;
      await db.insert(s.curriculumObjectiveStandards).values({
        objectiveId: obj.id,
        standardCode: code,
        validationStatus: "pending",
        ...(typeof c === "string" ? {} : { validationEvidence: { attribution: "unit" } }),
      } as any);
    }
  }
  return { tenant, teacher, learner, version, objectiveIds };
}

type ValidateStub = (body: any) => { status: number; body: unknown };

function stub(validate: ValidateStub, calls: any[]) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    const mk = (r: { status: number; body: unknown }) =>
      new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
    if (url.includes("/api/curriculum/validate")) {
      const body = JSON.parse(String(init?.body ?? "{}"));
      calls.push(body);
      return mk(validate(body));
    }
    if (url.includes("/api/ai/curriculum/map-objectives")) {
      return mk({ status: 503, body: { status: "self_hosted_unavailable", error: { code: "self_hosted_unavailable" } } });
    }
    if (url.includes("/unit-pacing")) return mk({ status: 503, body: { error: "down" } });
    return mk({ status: 200, body: { status: "sent" } });
  }) as typeof fetch;
}

/** What curriculum-svc answers for a resolved district: exact catalogue ids only. */
function resolvedCatalogue(known: Record<string, string>): ValidateStub {
  return (body) => ({
    status: 200,
    body: {
      jurisdictionDistrictId: "ca-los-angeles-unified",
      frameworkCode: "CCSS",
      resolution: { status: "resolved", authority: { authorityId: "us-ca-cde" }, graphVersion: "t" },
      matched: body.standards
        .filter((c: string) => known[c])
        .map((c: string) => ({ kind: "standard", input: c, skillId: known[c] })),
      unmatched: body.standards
        .filter((c: string) => !known[c])
        .map((c: string) => ({ kind: "standard", input: c, reason: "not_in_jurisdiction_packs" })),
      suggestions: [],
      offCurriculumCount: 0,
    },
  });
}

async function standardsOf(db: any, objectiveIds: string[]) {
  const s = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  return db.select().from(s.curriculumObjectiveStandards).where(inArray(s.curriculumObjectiveStandards.objectiveId, objectiveIds));
}

async function objectiveRow(db: any, id: string) {
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(s.curriculumUnitObjectives).where(eq(s.curriculumUnitObjectives.id, id));
  return row;
}

test("validate-standards sends the district + state pins; a resolved 200 marks codes valid → publish confirms the mapping", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(
    db,
    [
      { text: "Fluently add and subtract multi-digit whole numbers", codes: ["4.NBT.B.4", "NBT.B.4"] },
      { text: "Multiply multi-digit whole numbers", codes: ["5.NBT.B.5"] },
    ],
    { school: { state: "CA", zip: "90017" }, tenantDistrict: "0622710" },
  );
  // The tenant's district (a weaker tier than the teacher's school) is sent
  // only because the NCES rows confirm it IS the school's place.
  await seedNces(db, "0622710", "CA", ["90017"]);
  const calls: any[] = [];
  stub(resolvedCatalogue({ "ccss.math.4.nbt.b.4": "ccss.math.4.nbt.b.4", "ccss.math.5.nbt.b.5": "ccss.math.5.nbt.b.5" }), calls);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  const res = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(res.statusCode, 200, res.body);
  const out = res.json();
  assert.equal(out.catalogueAvailable, true);
  assert.equal(out.valid, 3);
  assert.equal(out.invalid, 0);
  assert.equal(out.pending, 0);
  assert.equal(out.jurisdiction.status, "resolved");
  // The school's own pins (tier 2) + the NCES-confirmed tenant district.
  assert.deepEqual(out.jurisdiction.pins, { country: "US", districtId: "0622710", region: "CA", postalCode: "90017" });
  assert.equal(out.jurisdiction.sources.districtId, "tenant_district");
  assert.equal(out.jurisdiction.sources.region, "teacher_school");
  assert.equal(out.jurisdiction.sources.postalCode, "teacher_school");

  // One call per grade band the codes name; the pins on every call; the
  // fragment is never sent (it takes its prefixed sibling's verdict).
  assert.deepEqual(calls.map((c) => c.gradeBand).sort(), ["4", "5"]);
  for (const c of calls) {
    assert.equal(c.country, "US");
    assert.equal(c.districtId, "0622710");
    assert.equal(c.region, "CA");
    assert.equal(c.postalCode, "90017");
    assert.equal(c.subject, "math");
    assert.ok(!c.standards.includes("NBT.B.4"));
  }
  assert.ok(calls.find((c) => c.gradeBand === "4").standards.includes("ccss.math.4.nbt.b.4"));

  const rows = await standardsOf(db, w.objectiveIds);
  assert.ok(rows.every((r: any) => r.validationStatus === "valid"));
  const frag = rows.find((r: any) => r.standardCode === "NBT.B.4");
  assert.equal(frag.validationEvidence.sameStandardAs, "4.NBT.B.4");

  // Valid codes → the published mapping is confirmed, each at its own grade.
  const pub = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${w.version.id}/publish`,
    headers,
    payload: { learnerIds: [w.learner.id] },
  });
  assert.equal(pub.statusCode, 200, pub.body);
  assert.equal(pub.json().mapping.summary.confirmed, 2);
  const o1 = await objectiveRow(db, w.objectiveIds[0]!);
  assert.equal(o1.mappingStatus, "confirmed");
  assert.deepEqual(o1.skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }]);
  const o2 = await objectiveRow(db, w.objectiveIds[1]!);
  assert.equal(o2.mappingStatus, "confirmed");
  assert.deepEqual(o2.skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.5.NBT.B.5" }]);
});

test("validate-standards: a resolved 200 that does not list a code marks it invalid (publish blocked)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db, [{ text: "Add", codes: ["4.NBT.B.4", "4.OA.Z.9"] }], { tenantDistrict: "0622710" });
  const calls: any[] = [];
  stub(resolvedCatalogue({ "ccss.math.4.nbt.b.4": "ccss.math.4.nbt.b.4" }), calls);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  const res = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(res.json().valid, 1);
  assert.equal(res.json().invalid, 1);
  const rows = await standardsOf(db, w.objectiveIds);
  const bad = rows.find((r: any) => r.standardCode === "4.OA.Z.9");
  assert.equal(bad.validationStatus, "invalid");
  assert.equal(bad.validationEvidence.reason, "not_in_jurisdiction_packs");
  const pub = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${w.version.id}/publish`,
    headers,
    payload: { learnerIds: [w.learner.id] },
  });
  assert.equal(pub.statusCode, 422);
  assert.equal(pub.json().code, "invalid_standards");
});

test("validate-standards: 409 selection_required keeps codes pending → mapping stays proposed and does not steer", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  // No school, no district rows: only country is known.
  const w = await world(db, [{ text: "Add multi-digit numbers", codes: ["4.NBT.B.4", "NBT.B.4"] }]);
  const calls: any[] = [];
  stub(
    () => ({
      status: 409,
      body: { detail: { status: "unresolved", reason: "selection_required", selectionRequired: true, candidates: [{ authorityId: "a" }] } },
    }),
    calls,
  );
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  const res = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(res.statusCode, 200, res.body);
  const out = res.json();
  assert.equal(out.catalogueAvailable, false);
  assert.equal(out.valid, 0);
  assert.equal(out.invalid, 0);
  assert.equal(out.pending, 2);
  assert.equal(out.jurisdiction.status, "unresolved");
  assert.equal(out.jurisdiction.reason, "selection_required");
  // Nothing was guessed: no region / postal / district on the wire.
  assert.equal(calls.length, 1);
  assert.deepEqual(Object.keys(calls[0]).sort(), ["country", "gradeBand", "standards", "subject", "topics"]);
  const rows = await standardsOf(db, w.objectiveIds);
  assert.ok(rows.every((r: any) => r.validationStatus === "pending"));

  // An unresolved 200 (district scope served, authority not pinned) is the same.
  stub(
    () => ({
      status: 200,
      body: {
        jurisdictionDistrictId: "x",
        frameworkCode: "",
        resolution: { status: "unresolved", reason: "district_multiple_frameworks", graphVersion: "t" },
        matched: [{ kind: "standard", input: "4.NBT.B.4", skillId: "ccss.math.4.nbt.b.4" }],
        unmatched: [],
        suggestions: [],
        offCurriculumCount: 0,
      },
    }),
    calls,
  );
  const again = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(again.json().catalogueAvailable, false);
  assert.equal(again.json().valid, 0);
  assert.equal(again.json().jurisdiction.reason, "district_multiple_frameworks");
  assert.ok((await standardsOf(db, w.objectiveIds)).every((r: any) => r.validationStatus === "pending"));

  // Publishing (acknowledged) maps the objective `proposed` from the
  // standard — at grade 4, once — and under the default policy it does not steer.
  stub(() => ({ status: 503, body: {} }), calls);
  const pub = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${w.version.id}/publish`,
    headers,
    payload: { learnerIds: [w.learner.id], acceptUnverifiedStandards: true },
  });
  assert.equal(pub.statusCode, 200, pub.body);
  const o = await objectiveRow(db, w.objectiveIds[0]!);
  assert.equal(o.mappingStatus, "proposed");
  assert.equal(o.mappingSource, "standard");
  assert.deepEqual(o.skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }]);
  const review = await app.inject({ method: "GET", url: `/api/teacher/curriculum/versions/${w.version.id}/mappings`, headers });
  assert.equal(review.statusCode, 200, review.body);
  assert.equal(review.json().units[0].objectives[0].steering, false);
  assert.equal(review.json().policy.proposedMappingsSteer, false);
});

test("validate-standards: the school's state + ZIP are sent; two schools in different states send no state", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db, [{ text: "Add", codes: ["4.NBT.B.4"] }], { school: { state: "CA", zip: "90017-1234" } });
  const calls: any[] = [];
  stub(resolvedCatalogue({ "4.NBT.B.4": "ccss.math.4.nbt.b.4" }), calls);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  const res = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(res.json().valid, 1);
  assert.deepEqual(res.json().jurisdiction.pins, { country: "US", region: "CA", postalCode: "90017" });
  assert.equal(calls[0].postalCode, "90017");

  // A second classroom at a school in another state: the state conflicts → left out.
  const s = await import("@aivo/db");
  const [school2] = await db
    .insert(s.schools)
    .values({ tenantId: w.tenant.id, name: uniq("school"), state: "TX", zip: "77002" } as any)
    .returning();
  await db.insert(s.classrooms).values({ schoolId: school2.id, tenantId: w.tenant.id, name: "4B", gradeLevel: "4", teacherId: w.teacher.id } as any);
  calls.length = 0;
  stub(() => ({ status: 409, body: { detail: { status: "unresolved", reason: "selection_required" } } }), calls);
  const res2 = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.deepEqual(res2.json().jurisdiction.pins, { country: "US" });
  assert.deepEqual(res2.json().jurisdiction.conflicts.sort(), ["postalCode", "region"]);
  assert.equal(calls[0].region, undefined);
  assert.equal(calls[0].postalCode, undefined);
  // The earlier verdict is untouched by an unresolved answer.
  assert.equal((await standardsOf(db, w.objectiveIds))[0].validationStatus, "valid");
});

// ---------------------------------------------------------------------------
// Review fixes: grade-bound fragment verdicts, multi-band codes, one-tier
// jurisdiction, unit-level codes
// ---------------------------------------------------------------------------

const mapStd = (standards: StandardForMapping[], grade: string | null, text = "x") =>
  deterministicMapping({ id: "o", text, standards }, { tenantId: null, subject: "math", grade });

test("a fragment's valid verdict holds only at the grade it was checked at", () => {
  // Read from a stored row: resolvedAs / gradeBand bind the verdict.
  const row = standardForMappingFromRow({
    standardCode: "NBT.A.1",
    validationStatus: "valid",
    validationEvidence: { resolvedAs: "2.NBT.A.1", gradeBand: "2", matchedInput: "2.NBT.A.1" },
  });
  assert.equal(row.validated, true);
  assert.equal(row.validatedGrade, "2");
  assert.equal(effectiveValidated(row, "2"), true);
  assert.equal(effectiveValidated(row, "K"), false);
  assert.equal(effectiveValidated(row, null), false);
  // At grade 2 → confirmed to the grade-2 skill.
  const at2 = mapStd([row], "2");
  assert.equal(at2!.mappingStatus, "confirmed");
  assert.deepEqual(ids(at2), ["ccss-math.2.NBT.A.1"]);
  // The class grade changed to K: the grade-2 verdict does not carry over —
  // at most proposed, never a confirmed grade-K mapping.
  const atK = mapStd([row], "K");
  assert.equal(atK!.mappingStatus, "proposed");
  assert.deepEqual(ids(atK), ["ccss-math.K.NBT.A.1"]);
  // A fragment marked valid with no grade evidence never confirms.
  assert.equal(mapStd([{ code: "NBT.A.1", validated: true }], "2")!.mappingStatus, "proposed");
  // A code naming its own grade keeps its verdict at any class grade.
  assert.equal(mapStd([{ code: "2.NBT.A.1", validated: true }], "K")!.mappingStatus, "confirmed");
});

test("a unit-level code only proposes, and only when the objective's own codes matched nothing", () => {
  const unit: StandardForMapping = { code: "4.NBT.B.4", validated: true, unitLevel: true };
  const alone = mapStd([unit], "4");
  assert.equal(alone!.mappingStatus, "proposed");
  assert.deepEqual(ids(alone), ["ccss-math.4.NBT.B.4"]);
  // The objective's own (unvalidated) code wins; the unit code is not added.
  const own = mapStd([unit, { code: "5.NBT.B.5", validated: false }], "4");
  assert.deepEqual(ids(own), ["ccss-math.5.NBT.B.5"]);
  // A unit-level row typed in the objective's own text is the objective's own.
  const typed = mapStd([unit], "4", "Add multi-digit numbers (4.NBT.B.4)");
  assert.equal(typed!.mappingStatus, "confirmed");
  // The parse marker is read from the stored evidence.
  assert.equal(standardForMappingFromRow({ standardCode: "4.NBT.B.4", validationStatus: "valid", validationEvidence: { attribution: "unit" } }).unitLevel, true);
});

test("catalogue query: range / HS codes at every band they name; HS-grade fragments are not rewritten", () => {
  assert.deepEqual(catalogueQuery("HSA-SSE.A.2", "10")!.bands, ["10", "9", "11", "12"]);
  assert.deepEqual(catalogueQuery("HSA-SSE.A.2", null)!.bands, ["9", "10", "11", "12"]);
  assert.deepEqual(catalogueQuery("3-5-ETS1-1", "4")!.bands, ["4", "3", "5"]);
  assert.deepEqual(catalogueQuery("1B-AP-08", "3")!.bands, ["3", "4", "5"]);
  // A fragment at an HS class grade has no "<grade>.<domain>" spelling.
  assert.equal(catalogueQuery("SSE.A.2", "10"), null);
  assert.equal(catalogueQuery("RL.1", "10"), null);
  assert.equal(catalogueQuery("RL.1", "4")!.resolvedAs, "RL.4.1");
});

/** A catalogue that files each code under ONE band (as curriculum-svc does). */
function bandedCatalogue(byBand: Record<string, Record<string, string>>): ValidateStub {
  return (body) => resolvedCatalogue(byBand[body.gradeBand] ?? {})(body);
}

test("validate-standards: an HS code at class grade 10 is valid when the catalogue files it at band 9; an HS fragment stays pending", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(
    db,
    [
      { text: "Interpret the structure of expressions", codes: ["HSA-SSE.A.2"] },
      { text: "Rewrite expressions", codes: ["SSE.A.3"] },
    ],
    { tenantDistrict: "0622710", grade: "10" },
  );
  const calls: any[] = [];
  stub(bandedCatalogue({ "9": { "ccss.math.hsa.sse.a.2": "ccss.math.hsa.sse.a.2" } }), calls);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  const res = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(res.statusCode, 200, res.body);
  const out = res.json();
  assert.equal(out.valid, 1);
  assert.equal(out.invalid, 0);
  assert.equal(out.pending, 1);
  assert.deepEqual(calls.map((c) => c.gradeBand).sort(), ["10", "11", "12", "9"]);
  // The fragment was never sent rewritten as a non-existent "10.SSE.A.3".
  for (const c of calls) assert.ok(!c.standards.some((x: string) => /^10\.SSE/i.test(x)), JSON.stringify(c.standards));
  const v = out.verdicts.find((x: any) => x.code === "SSE.A.3");
  assert.equal(v.status, "pending");
  assert.equal(v.reason, "code_not_checkable");
  const rows = await standardsOf(db, w.objectiveIds);
  assert.equal(rows.find((r: any) => r.standardCode === "HSA-SSE.A.2").validationStatus, "valid");
  assert.equal(rows.find((r: any) => r.standardCode === "HSA-SSE.A.2").validationEvidence.gradeBand, "9");
  assert.equal(rows.find((r: any) => r.standardCode === "SSE.A.3").validationStatus, "pending");

  // `invalid` only when every band resolved and none matched.
  const w2 = await world(db, [{ text: "x", codes: ["HSA-SSE.A.9"] }], { tenantDistrict: "0622710", grade: "10" });
  stub(bandedCatalogue({}), calls);
  const res2 = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w2.version.id}/validate-standards`, headers: await auth(w2.teacher, w2.tenant.id, "TEACHER") });
  assert.equal(res2.json().invalid, 1);
  // One band unresolved → pending, never invalid.
  const w3 = await world(db, [{ text: "x", codes: ["HSA-SSE.A.9"] }], { tenantDistrict: "0622710", grade: "10" });
  stub((body) => (body.gradeBand === "12" ? { status: 409, body: { detail: { status: "unresolved", reason: "selection_required" } } } : bandedCatalogue({})(body)), calls);
  const res3 = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w3.version.id}/validate-standards`, headers: await auth(w3.teacher, w3.tenant.id, "TEACHER") });
  assert.equal(res3.json().invalid, 0);
  assert.equal(res3.json().pending, 1);
});

test("validate a fragment at grade 2, change the grade to K, publish → never a confirmed grade-K mapping", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db, [{ text: "Understand place value", codes: ["NBT.A.1"] }], { tenantDistrict: "0622710", grade: "2" });
  const calls: any[] = [];
  stub(resolvedCatalogue({ "ccss.math.2.nbt.a.1": "ccss.math.2.nbt.a.1" }), calls);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  const res = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(res.json().valid, 1);
  assert.equal(calls[0].gradeBand, "2");
  let [row] = await standardsOf(db, w.objectiveIds);
  assert.equal(row.validationEvidence.resolvedAs, "2.NBT.A.1");

  // The teacher changes the grade: the fragment's verdict is re-opened.
  const patch = await app.inject({ method: "PATCH", url: `/api/teacher/curriculum/versions/${w.version.id}`, headers, payload: { gradeLevel: "K" } });
  assert.equal(patch.statusCode, 200, patch.body);
  assert.equal(patch.json().standardsReopened, 1);
  [row] = await standardsOf(db, w.objectiveIds);
  assert.equal(row.validationStatus, "pending");

  // Unacknowledged publish is refused; acknowledged, the K mapping is only proposed.
  stub(() => ({ status: 503, body: {} }), calls);
  const refused = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/publish`, headers, payload: { learnerIds: [w.learner.id] } });
  assert.equal(refused.statusCode, 422);
  assert.equal(refused.json().code, "unverified_standards");
  const pub = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${w.version.id}/publish`,
    headers,
    payload: { learnerIds: [w.learner.id], acceptUnverifiedStandards: true },
  });
  assert.equal(pub.statusCode, 200, pub.body);
  const o = await objectiveRow(db, w.objectiveIds[0]!);
  assert.notEqual(o.mappingStatus, "confirmed");
  assert.ok(o.skillRefs.every((r: any) => !r.skillId.includes(".2.")), JSON.stringify(o.skillRefs));
});

test("validate a fragment at grade 2 then publish at K WITHOUT re-opening (stale row): the verdict is grade-bound", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db, [{ text: "Understand place value", codes: ["NBT.A.1"] }], { tenantDistrict: "0622710", grade: "2" });
  const calls: any[] = [];
  stub(resolvedCatalogue({ "ccss.math.2.nbt.a.1": "ccss.math.2.nbt.a.1" }), calls);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  // Grade changed behind the route's back (e.g. a direct metadata write).
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(s.curriculumVersions).set({ gradeLevel: "K" }).where(eq(s.curriculumVersions.id, w.version.id));
  stub(() => ({ status: 503, body: {} }), calls);
  const pub = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/publish`, headers, payload: { learnerIds: [w.learner.id] } });
  assert.equal(pub.statusCode, 200, pub.body);
  const o = await objectiveRow(db, w.objectiveIds[0]!);
  assert.equal(o.mappingStatus, "proposed");
  assert.deepEqual(o.skillRefs, [{ graph: "ccss-math-k", skillId: "ccss-math.K.NBT.A.1" }]);
});

test("jurisdiction is one tier's: a TX school (tier 2) never sends a tenant's CA district (tier 3)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const caLea = `9${RUN.replace(/[^0-9]/g, "").padEnd(6, "1").slice(0, 6)}`;
  await seedNces(db, caLea, "CA", []);
  const w = await world(db, [{ text: "Add", codes: ["4.NBT.B.4"] }], { school: { state: "TX", zip: "77002" }, tenantDistrict: caLea });
  const calls: any[] = [];
  stub(resolvedCatalogue({ "4.NBT.B.4": "ccss.math.4.nbt.b.4" }), calls);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  const res = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(res.statusCode, 200, res.body);
  const j = res.json().jurisdiction;
  assert.deepEqual(j.pins, { country: "US", region: "TX", postalCode: "77002" });
  assert.equal(j.sources.region, "teacher_school");
  assert.equal(j.sources.postalCode, "teacher_school");
  assert.ok(j.conflicts.includes("districtId"));
  assert.deepEqual(j.ignored, [{ field: "districtId", value: caLea, tier: "tenant_district", reason: "contradicts_stronger_tier" }]);
  for (const c of calls) {
    assert.equal(c.districtId, undefined);
    assert.equal(c.postalCode, "77002");
    assert.equal(c.region, "TX");
  }

  // An unknown (unseeded) weaker-tier district is not mixed in either.
  const w2 = await world(db, [{ text: "Add", codes: ["4.NBT.B.4"] }], { school: { state: "TX", zip: "77002" }, tenantDistrict: "0000000" });
  calls.length = 0;
  const res2 = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w2.version.id}/validate-standards`, headers: await auth(w2.teacher, w2.tenant.id, "TEACHER") });
  assert.deepEqual(res2.json().jurisdiction.pins, { country: "US", region: "TX", postalCode: "77002" });
  assert.equal(res2.json().jurisdiction.ignored[0].reason, "unverified");
  assert.equal(calls[0].districtId, undefined);
});

test("unit-level codes: validated valid they keep their marker and only propose; a wholesale save keeps the marker", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(
    db,
    [
      { text: "Multiply a four-digit number by a one-digit number", codes: [{ code: "4.NBT.B.4", unit: true }, { code: "5.NBT.B.5", unit: true }] },
      { text: "Divide with remainders", codes: [{ code: "4.NBT.B.4", unit: true }, { code: "5.NBT.B.5", unit: true }] },
    ],
    { tenantDistrict: "0622710" },
  );
  const calls: any[] = [];
  stub(resolvedCatalogue({ "ccss.math.4.nbt.b.4": "ccss.math.4.nbt.b.4", "ccss.math.5.nbt.b.5": "ccss.math.5.nbt.b.5" }), calls);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  const res = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(res.json().valid, 4);
  const rows = await standardsOf(db, w.objectiveIds);
  assert.ok(rows.every((r: any) => r.validationStatus === "valid" && r.validationEvidence.attribution === "unit"));

  // The editor round-trips plain codes; the marker survives the same objective text.
  const detail = await app.inject({ method: "GET", url: `/api/teacher/curriculum/versions/${w.version.id}`, headers });
  assert.equal(detail.statusCode, 200, detail.body);
  const units = detail.json().units.map((u: any) => ({
    title: u.title,
    durationWeeks: u.durationWeeks,
    objectives: u.objectives.map((o: any) => ({ text: o.text, standards: o.standards.map((s: any) => s.code) })),
  }));
  units[0].objectives.push({ text: "Estimate products", standards: ["4.NBT.B.4"] });
  const put = await app.inject({ method: "PUT", url: `/api/teacher/curriculum/versions/${w.version.id}/units`, headers, payload: { units } });
  assert.equal(put.statusCode, 200, put.body);
  const saved = put.json().units[0].objectives;
  const unitLevel = (o: any) => o.standards.map((s: any) => s.validationEvidence?.attribution === "unit");
  assert.deepEqual(unitLevel(saved[0]), [true, true]);
  assert.deepEqual(unitLevel(saved[1]), [true, true]);
  // A code the teacher placed on a new objective is that objective's own.
  assert.deepEqual(unitLevel(saved[2]), [false]);

  // Validate again and publish: the two unit-level objectives only propose.
  stub(resolvedCatalogue({ "ccss.math.4.nbt.b.4": "ccss.math.4.nbt.b.4", "ccss.math.5.nbt.b.5": "ccss.math.5.nbt.b.5" }), calls);
  const again = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(again.json().valid, 5);
  const pub = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/publish`, headers, payload: { learnerIds: [w.learner.id] } });
  assert.equal(pub.statusCode, 200, pub.body);
  const objs = (await (async () => {
    const r = await app.inject({ method: "GET", url: `/api/teacher/curriculum/versions/${w.version.id}`, headers });
    return r.json().units[0].objectives;
  })()) as any[];
  assert.equal(objs[0].mappingStatus, "proposed");
  assert.equal(objs[1].mappingStatus, "proposed");
  assert.equal(objs[2].mappingStatus, "confirmed");
  assert.deepEqual(objs[2].skillRefs.map((r: any) => r.skillId), ["ccss-math.4.NBT.B.4"]);
});

test("jurisdiction, same tier: a version DISTRICT scope the NCES rows place in another state than its classroom is left out", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const caLea = `8${RUN.replace(/[^0-9]/g, "").padEnd(6, "2").slice(0, 6)}`;
  await seedNces(db, caLea, "CA", []);
  const w = await world(db, [{ text: "Add", codes: ["4.NBT.B.4"] }]);
  const s = await import("@aivo/db");
  const [school] = await db.insert(s.schools).values({ tenantId: w.tenant.id, name: uniq("school"), state: "TX", zip: "77002" } as any).returning();
  const [room] = await db
    .insert(s.classrooms)
    .values({ schoolId: school.id, tenantId: w.tenant.id, name: "4C", gradeLevel: "4", teacherId: w.teacher.id } as any)
    .returning();
  for (const [scopeType, scopeId] of [["DISTRICT", caLea], ["CLASSROOM", room.id]] as const) {
    await db.insert(s.curriculumAssignments).values({
      curriculumVersionId: w.version.id,
      tenantId: w.tenant.id,
      scopeType,
      scopeId,
      subject: "math",
      effectiveFrom: "2026-08-01",
      status: "active",
      assignedBy: w.teacher.id,
      authorityLevel: "teacher",
    } as any);
  }
  const calls: any[] = [];
  stub(resolvedCatalogue({ "4.NBT.B.4": "ccss.math.4.nbt.b.4" }), calls);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  const res = await app.inject({ method: "POST", url: `/api/teacher/curriculum/versions/${w.version.id}/validate-standards`, headers });
  assert.equal(res.statusCode, 200, res.body);
  const j = res.json().jurisdiction;
  assert.deepEqual(j.pins, { country: "US", region: "TX", postalCode: "77002" });
  assert.equal(j.sources.region, "version_assignment");
  assert.deepEqual(j.ignored, [{ field: "districtId", value: caLea, tier: "version_assignment", reason: "contradicts_region" }]);
  assert.equal(calls[0].districtId, undefined);
});
