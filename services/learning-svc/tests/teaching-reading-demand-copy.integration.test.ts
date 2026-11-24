/**
 * A readable studio stays attached — real Postgres, real prepare route,
 * synthetic learners.
 *
 * Where the instruction contract is enforced, a lesson whose attached studio
 * lifts it above the learner's reading demand used to be served without the
 * studio. The prepare route now tries the studio's lower-reading-load copy
 * first and measures the whole composed lesson again. This suite reads what
 * the route persisted for the two documented lessons (grade 2 music, grade 3
 * chronology): the teaching-attachment/v1 outcome, the reading-demand
 * record, the measured readability, the contract verdict and the stored
 * studio.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import {
  STUDIO_COPY_VARIANTS,
  studioCopyVariantRef,
  verifyServedContentPin,
  withStoredTeachingSegmentText,
  type ServedContentPin,
  type TeachingAttachmentOutcome,
} from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;
const realFetch = globalThis.fetch;
const priorEnv: Record<string, string | undefined> = {};
const ENV = {
  AIVO_LESSON_SCRIPT_MODE: "authored_only",
  AIVO_FEATURE_STUDIO_PRACTICE_LESSONS: "false",
  AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT: "enforce",
} as const;

interface Family { tenantId: string; learnerId: string; parentToken: string }

async function seedFamily(grade: string, readingAccessLevel?: string): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, learnerAdaptiveProfiles } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `reading-copy-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `rc-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `rc-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: grade } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {}, functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [], curriculumAlignment: { grade_band: grade, delivery_level: grade }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  await db.insert(learnerAdaptiveProfiles).values({
    tenantId: t.id, learnerId: learner.id, profileVersion: 1, enrolledGrade: grade, targetCurriculumGrade: grade,
    accessProfile: readingAccessLevel ? { readingAccessLevel } : {}, cognitiveProfile: {}, reviewStatus: "approved", accommodations: [],
  } as any);
  return { tenantId: t.id, learnerId: learner.id, parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function prepare(fam: Family, tutorSlug: string) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug },
  });
  const body = res.json();
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const row = body.sessionId ? (await db.select().from(lessonSessions).where(eq(lessonSessions.id, body.sessionId)))[0] : null;
  const gate = (row?.qualityGateResult ?? null) as {
    teachingAttachment?: TeachingAttachmentOutcome;
    teachingReadingDemand?: { withheld: boolean; resolution: string; measuredWithStudio: number; measuredWithoutStudio: number; alternateCopy: Record<string, unknown> };
    contractConformance?: { checks: { check: string; verdict: string }[] };
    servingQualification?: { refuse: boolean; status: string };
    servedContentPin?: ServedContentPin;
  } | null;
  return { status: res.statusCode, body, row, gate };
}

before(async () => {
  if (SKIP) return;
  for (const [key, value] of Object.entries(ENV)) { priorEnv[key] = process.env[key]; process.env[key] = value; }
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
  // Authored lessons only: no outbound generation call may shape these serves.
  globalThis.fetch = (async () => { throw new Error("outbound calls are unavailable in this suite"); }) as typeof fetch;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => {
  globalThis.fetch = realFetch;
  for (const key of Object.keys(ENV)) { if (priorEnv[key] === undefined) delete process.env[key]; else process.env[key] = priorEnv[key]; }
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

const TOLERANCE = 1;
const CADENCE = "cadence.eight-count-beat.v1";
const CHRONO = "chrono.life-long-ago-vs-today.v1";
const variantOf = (tutorSlug: string) => STUDIO_COPY_VARIANTS.find((variant) => variant.tutorSlug === tutorSlug)!;
const verdictOf = (out: Awaited<ReturnType<typeof prepare>>, check: string) => out.gate?.contractConformance?.checks.find((c) => c.check === check)?.verdict;
type WireStep = { id: string; teaching?: unknown; kind: string; stage: string };
const wireSteps = (out: Awaited<ReturnType<typeof prepare>>) => (out.body.lesson as { steps: WireStep[] }).steps;

async function planRow(sessionId: string) {
  const { adaptiveLessonPlans } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(adaptiveLessonPlans).where(eq(adaptiveLessonPlans.lessonSessionId, sessionId));
  return row;
}

/** A studio served with its copy variant: attached, named, measured inside the line, stored and on the wire. */
async function assertKeptWithPlainerCopy(out: Awaited<ReturnType<typeof prepare>>, input: { tutor: string; templateId: string; demand: number; stepId: string }) {
  const where = `${input.templateId} at reading demand ${input.demand}`;
  const variant = variantOf(input.tutor);
  const limit = input.demand + TOLERANCE;
  assert.equal(out.body.status, "ready", `${where}: ${JSON.stringify(out.body).slice(0, 300)}`);
  const attachment = out.gate!.teachingAttachment!;
  // The stored outcome: still attached, for the reason composition gave, with the variant named.
  assert.equal(attachment.templateId, input.templateId, where);
  assert.equal(attachment.status, "attached", where);
  assert.equal(attachment.reason, "attached_bound_skill", where);
  assert.equal(attachment.path, "segment", where);
  assert.equal(attachment.stepId, input.stepId, where);
  assert.equal(attachment.kind, variant.kind, where);
  assert.equal(attachment.modelSkillId, variant.modelSkillId, where);
  assert.deepEqual(attachment.copyVariant, studioCopyVariantRef(variant), where);
  // The stored reading-demand record: over with the generator's words, inside with the plainer ones.
  const record = out.gate!.teachingReadingDemand!;
  assert.equal(record.withheld, false, where);
  assert.equal(record.resolution, "alternate_copy", where);
  assert.ok(record.measuredWithStudio > limit, `${where}: ${record.measuredWithStudio}`);
  assert.ok(record.measuredWithoutStudio <= limit, `${where}: ${record.measuredWithoutStudio}`);
  assert.deepEqual({ status: record.alternateCopy.status, reason: record.alternateCopy.reason, ...studioCopyVariantRef(variant) }, { status: "applied", reason: null, variantId: record.alternateCopy.variantId, version: record.alternateCopy.version, digest: record.alternateCopy.digest }, where);
  const withVariant = record.alternateCopy.measuredWithVariant as number;
  assert.ok(withVariant <= limit && (record.alternateCopy.measuredWithVariantFullCopy as number) <= limit, `${where}: ${JSON.stringify(record.alternateCopy)}`);
  // The contract check passes on that measurement, the serve is not refused, and the plan row stores it.
  assert.equal(verdictOf(out, "reading_demand"), "pass", where);
  assert.equal(out.gate!.servingQualification!.refuse, false, where);
  const plan = await planRow(out.body.sessionId);
  assert.ok(Math.abs(Number(plan.actualReadability) - withVariant) < 0.005, `${where}: plan row ${plan.actualReadability}, measured ${withVariant}`);
  assert.equal(plan.readingDemand, String(input.demand), where);

  // The learner wire carries the studio with the plainer words, and none of the words they replace.
  const step = wireSteps(out).find((candidate) => candidate.id === input.stepId)!;
  assert.ok(step.teaching, `${where}: the wire lesson has no studio on ${input.stepId}`);
  assert.deepEqual([step.stage, step.kind], ["learn", "teach"], where);
  const wire = JSON.stringify(step.teaching);
  for (const entry of variant.copy) {
    assert.ok(wire.includes(JSON.stringify(entry.to).slice(1, -1)), `${where}: missing reworded copy: ${entry.to}`);
    assert.ok(!wire.includes(JSON.stringify(entry.from).slice(1, -1)), `${where}: the generator's wording is still served: ${entry.from}`);
  }
  assert.doesNotMatch(JSON.stringify(out.body.lesson), /"correct":\s*true/, `${where}: a keyed choice is on the learner wire`);

  // The stored session: the pin names the same studio and verifies against the stored lesson.
  const pin = out.gate!.servedContentPin!;
  assert.equal(pin.teaching.kind, variant.kind, where);
  assert.equal(pin.teaching.modelSkillId, variant.modelSkillId, where);
  const shell = (out.row.sessionData as { lessonShell: { lesson: unknown; servedContentPin?: ServedContentPin; teachingSegmentText?: Record<string, string> } }).lessonShell;
  assert.deepEqual(shell.servedContentPin, pin, where);
  assert.ok(shell.teachingSegmentText?.[input.stepId]?.includes(JSON.stringify(variant.copy[0]!.to).slice(1, -1)), `${where}: the stored studio text is not the reworded one`);
  assert.deepEqual(verifyServedContentPin(withStoredTeachingSegmentText(shell.lesson as never, shell.teachingSegmentText), shell.servedContentPin), { ok: true, reason: "verified" }, where);
  return { attachment, record };
}

/** A studio withheld for its reading demand: the existing outcome, with why the plainer copy was not used. */
async function assertWithheld(out: Awaited<ReturnType<typeof prepare>>, input: { templateId: string; demand: number; stepId: string }) {
  const where = `${input.templateId} at reading demand ${input.demand}`;
  const limit = input.demand + TOLERANCE;
  assert.equal(out.body.status, "ready", `${where}: ${JSON.stringify(out.body).slice(0, 300)}`);
  const attachment = out.gate!.teachingAttachment!;
  assert.equal(attachment.templateId, input.templateId, where);
  assert.equal(attachment.status, "not_attached", where);
  assert.equal(attachment.reason, "reading_demand_exceeded", where);
  assert.deepEqual([attachment.path, attachment.stepId, attachment.kind, attachment.copyVariant ?? null], [null, null, null, null], where);
  const record = out.gate!.teachingReadingDemand!;
  assert.equal(record.withheld, true, where);
  assert.equal(record.resolution, "withheld", where);
  assert.ok(record.measuredWithStudio > limit && record.measuredWithoutStudio <= limit, `${where}: ${JSON.stringify(record)}`);
  assert.equal(verdictOf(out, "reading_demand"), "pass", where);
  const plan = await planRow(out.body.sessionId);
  assert.ok(Math.abs(Number(plan.actualReadability) - record.measuredWithoutStudio) < 0.005, where);
  assert.equal(wireSteps(out).some((step) => step.teaching), false, `${where}: a studio is on the wire`);
  assert.equal(out.gate!.servedContentPin!.teachingDigest, null, where);
  return { attachment, record };
}

test("grade 2 music: the studio stays attached, with its lower-reading-load copy", { skip: SKIP }, async () => {
  const out = await prepare(await seedFamily("2"), "cadence");
  const { attachment } = await assertKeptWithPlainerCopy(out, { tutor: "cadence", templateId: CADENCE, demand: 2, stepId: "ec4" });
  assert.deepEqual([attachment.boundRole, attachment.boundSkillId], ["target", "ncas.music.depth.2.improvise-patterns"]);
});

test("grade 3 chronology: the plainer copy is still above a grade 3 line, so the studio is withheld and the stored record says why", { skip: SKIP }, async () => {
  const out = await prepare(await seedFamily("3"), "chrono");
  const { record } = await assertWithheld(out, { templateId: CHRONO, demand: 3, stepId: "c4" });
  const variant = variantOf("chrono");
  assert.deepEqual(
    { status: record.alternateCopy.status, reason: record.alternateCopy.reason, check: record.alternateCopy.check, variantId: record.alternateCopy.variantId, digest: record.alternateCopy.digest },
    { status: "rejected", reason: "still_above_demand", check: "contract_measure", variantId: variant.variantId, digest: studioCopyVariantRef(variant).digest },
  );
  const withVariant = record.alternateCopy.measuredWithVariant as number;
  assert.ok(withVariant > 3 + TOLERANCE && withVariant < record.measuredWithStudio, JSON.stringify(record));
});

test("the same chronology lesson as a grade 4 learner's bridge: the studio stays with its plainer copy, bound to the same bridge", { skip: SKIP }, async () => {
  const out = await prepare(await seedFamily("4"), "chrono");
  const { attachment } = await assertKeptWithPlainerCopy(out, { tutor: "chrono", templateId: CHRONO, demand: 4, stepId: "c4" });
  // The bridge this serve is bound to, and the objective it returns to, are as composed.
  assert.deepEqual([attachment.boundRole, attachment.boundSkillId, attachment.modelSource], ["bridge", "c3.3.D2.His.1", "bound"]);
  assert.equal(verdictOf(out, "objective_binding"), "pass");
  assert.equal(verdictOf(out, "target_grade_credit"), "not_applicable");
  const plan = await planRow(out.body.sessionId);
  assert.equal((plan.targetStandard as { gradeBand?: string; targetGrade?: string }).targetGrade ?? (plan.targetStandard as { gradeBand?: string }).gradeBand, "4");
});

test("a grade 4 learner using a grade 3 reading support is measured against grade 3: the studio is withheld", { skip: SKIP }, async () => {
  const out = await prepare(await seedFamily("4", "3"), "chrono");
  const { attachment, record } = await assertWithheld(out, { templateId: CHRONO, demand: 3, stepId: "c4" });
  assert.deepEqual([attachment.boundRole, attachment.boundSkillId], ["bridge", "c3.3.D2.His.1"]);
  assert.equal(record.alternateCopy.reason, "still_above_demand");
});

test("where the contract is only recorded nothing changes: the generated studio is served as composed", { skip: SKIP }, async () => {
  process.env.AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT = "record";
  try {
    const out = await prepare(await seedFamily("2"), "cadence");
    assert.equal(out.body.status, "ready");
    const attachment = out.gate!.teachingAttachment!;
    assert.deepEqual([attachment.status, attachment.reason, attachment.kind, attachment.copyVariant ?? null], ["attached", "attached_bound_skill", "motif_workshop", null]);
    assert.equal(out.gate!.teachingReadingDemand ?? null, null);
    assert.equal(verdictOf(out, "reading_demand"), "fail");
    const wire = JSON.stringify(wireSteps(out).find((step) => step.id === "ec4")!.teaching);
    for (const entry of variantOf("cadence").copy) assert.ok(wire.includes(JSON.stringify(entry.from).slice(1, -1)), entry.from);
  } finally {
    process.env.AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT = ENV.AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT;
  }
});
