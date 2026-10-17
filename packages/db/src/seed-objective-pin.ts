/**
 * abc-design §A — objective pin setup.
 *
 * Binds ONE validated on-grade objective to a learner+domain through the
 * real published-curriculum path (source → version → unit → objective →
 * validated standard → LEARNER-scoped assignment). Idempotent: re-running
 * finds the seeded chain by its seed keys instead of duplicating rows.
 *
 *   DATABASE_URL=... pnpm --filter @aivo/db run db:seed:objective-pin -- \
 *     --learner <uuid> --domain <subject> [--grade <grade>] [--key <key>]
 */
import { createDb } from "./index.js";
import {
  curriculumAssignments,
  curriculumObjectiveStandards,
  curriculumSources,
  curriculumUnitObjectives,
  curriculumVersions,
  curriculumVersionUnits,
  learners,
} from "./schema/index.js";
import { and, eq } from "drizzle-orm";

const SEED_TAG = "seed:objective-pin";

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null;
}

const learnerId = arg("learner");
const domain = arg("domain") ?? "math";
if (!learnerId) {
  console.error("usage: db:seed:objective-pin -- --learner <uuid> [--domain <subject>] [--grade <grade>]");
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
const db = createDb(url);

const [learner] = await db
  .select({ id: learners.id, tenantId: learners.tenantId, gradeLevel: learners.gradeLevel, schoolId: learners.schoolId, createdBy: learners.parentId })
  .from(learners)
  .where(eq(learners.id, learnerId))
  .limit(1);
if (!learner) {
  console.error(`learner ${learnerId} not found`);
  process.exit(1);
}
const grade = arg("grade") ?? (learner.gradeLevel ? String(learner.gradeLevel) : null);
if (!grade) {
  console.error("learner has no grade level and --grade was not given; cannot pick an on-grade objective");
  process.exit(1);
}

// 1. Seed source (one per tenant).
let [source] = await db
  .select({ id: curriculumSources.id })
  .from(curriculumSources)
  .where(and(eq(curriculumSources.tenantId, learner.tenantId!), eq(curriculumSources.authorityRef, SEED_TAG)))
  .limit(1);
if (!source) {
  [source] = await db
    .insert(curriculumSources)
    .values({
      tenantId: learner.tenantId,
      authorityType: "platform",
      authorityName: `${SEED_TAG} authority`,
      authorityRef: SEED_TAG,
      sourceType: "manual_entry",
      verificationStatus: "verified",
    })
    .returning({ id: curriculumSources.id });
}

// 2. Published version for this tenant+domain+grade (seed-keyed by title).
const versionTitle = `${SEED_TAG} ${domain} G${grade}`;
let [version] = await db
  .select({ id: curriculumVersions.id })
  .from(curriculumVersions)
  .where(and(eq(curriculumVersions.tenantId, learner.tenantId!), eq(curriculumVersions.title, versionTitle)))
  .limit(1);
if (!version) {
  [version] = await db
    .insert(curriculumVersions)
    .values({
      sourceId: source.id,
      tenantId: learner.tenantId,
      title: versionTitle,
      subject: domain,
      gradeLevel: grade,
      status: "PUBLISHED",
      publishedAt: new Date(),
      effectiveFrom: new Date().toISOString().slice(0, 10),
      createdBy: learner.createdBy,
    })
    .returning({ id: curriculumVersions.id });
}

// 3. Unit → objective → validated standard.
let [unit] = await db
  .select({ id: curriculumVersionUnits.id })
  .from(curriculumVersionUnits)
  .where(and(eq(curriculumVersionUnits.versionId, version.id), eq(curriculumVersionUnits.title, `${SEED_TAG} unit`)))
  .limit(1);
if (!unit) {
  [unit] = await db
    .insert(curriculumVersionUnits)
    .values({ versionId: version.id, termNumber: 1, orderIndex: 1, title: `${SEED_TAG} unit`, durationWeeks: 1 })
    .returning({ id: curriculumVersionUnits.id });
}

let [objective] = await db
  .select({ id: curriculumUnitObjectives.id })
  .from(curriculumUnitObjectives)
  .where(and(eq(curriculumUnitObjectives.unitId, unit.id), eq(curriculumUnitObjectives.orderIndex, 1)))
  .limit(1);
if (!objective) {
  [objective] = await db
    .insert(curriculumUnitObjectives)
    .values({
      unitId: unit.id,
      orderIndex: 1,
      objectiveText: `${SEED_TAG}: demonstrate ${domain} proficiency at grade ${grade} on one validated objective.`,
      requirement: "required",
      cognitiveLevel: "apply",
    })
    .returning({ id: curriculumUnitObjectives.id });
}

const existingStandard = await db
  .select({ id: curriculumObjectiveStandards.id })
  .from(curriculumObjectiveStandards)
  .where(eq(curriculumObjectiveStandards.objectiveId, objective.id))
  .limit(1);
if (existingStandard.length === 0) {
  await db.insert(curriculumObjectiveStandards).values({
    objectiveId: objective.id,
    standardCode: arg("standard") ?? `${SEED_TAG}.STD.${domain}.${grade}`,
    framework: "seed",
    validationStatus: "valid",
  });
}

// 4. LEARNER-scoped assignment — the real binding the resolver reads.
const idemKey = `${SEED_TAG}|${learnerId}|${domain}`;
const [existingAssignment] = await db
  .select({ id: curriculumAssignments.id })
  .from(curriculumAssignments)
  .where(eq(curriculumAssignments.idempotencyKey, idemKey))
  .limit(1);
if (!existingAssignment) {
  await db.insert(curriculumAssignments).values({
    curriculumVersionId: version.id,
    tenantId: learner.tenantId,
    scopeType: "LEARNER",
    scopeId: learnerId,
    subject: domain,
    gradeLevel: grade,
    effectiveFrom: new Date().toISOString().slice(0, 10),
    status: "active",
    assignedBy: learner.createdBy,
    reason: `${SEED_TAG} pin — binds one validated on-grade objective for ${domain} at grade ${grade}.`,
    authorityLevel: "platform",
    idempotencyKey: idemKey,
  });
}

console.log(
  `objective-pin bound: learner ${learnerId} domain ${domain} grade ${grade} -> version ${version.id} objective ${objective.id} (idempotent)`,
);
