/**
 * Instructional LanguageContext wiring (Workstream 9).
 *
 *   1. deterministic instructional-capability matrix + explicit-fallback
 *      resolution — pure unit tests, always run;
 *   2. resolveInstructionLanguage against REAL language_profiles /
 *      organization_language_policies rows — DB-backed, skipped when
 *      DATABASE_URL is unset (same convention as
 *      tests/lesson-source-provenance.test.ts).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  applyInstructionalCapability,
  buildLanguageContext,
  DEFAULT_INSTRUCTION_LOCALE,
  fullInstructionalCapabilityMatrix,
  instructionalCapabilityFor,
  normalizeStoredLocale,
  resolveInstructionLanguage,
  resolveRequestedInstructionLocale,
} from "../src/services/language-context.js";

// ---------------------------------------------------------------------------
// 1. Pure unit tests
// ---------------------------------------------------------------------------

test("instructionalCapabilityFor: English is certified for instruction AND assessment", () => {
  const cap = instructionalCapabilityFor("en");
  assert.equal(cap.instructionalContentCertification, "certified");
  assert.equal(cap.assessmentEquivalence, "certified");
});

test("instructionalCapabilityFor: a known platform locale is interface-only, not certified", () => {
  const cap = instructionalCapabilityFor("es");
  assert.equal(cap.instructionalContentCertification, "interface-only");
  assert.equal(cap.assessmentEquivalence, "unsupported");
});

test("instructionalCapabilityFor: an unrecognized locale is unsupported across the board", () => {
  const cap = instructionalCapabilityFor("xx-not-a-real-locale");
  assert.equal(cap.instructionalContentCertification, "unsupported");
  assert.equal(cap.assessmentEquivalence, "unsupported");
  assert.equal(cap.asrCapability, "unsupported");
  assert.equal(cap.ttsCapability, "unsupported");
});

test("instructionalCapabilityFor: ASR/TTS report unavailable for every KNOWN locale (no speech integration in learning-svc's own path)", () => {
  for (const locale of ["en", "es", "ar", "hi"]) {
    const cap = instructionalCapabilityFor(locale);
    assert.equal(cap.asrCapability, "unavailable", locale);
    assert.equal(cap.ttsCapability, "unavailable", locale);
  }
});

test("fullInstructionalCapabilityMatrix: exactly one row is certified (en); nothing is fabricated", () => {
  const matrix = fullInstructionalCapabilityMatrix();
  const certified = matrix.filter((r) => r.instructionalContentCertification === "certified");
  assert.deepEqual(certified.map((r) => r.locale), ["en"]);
  assert.ok(matrix.length >= 10);
});

test("normalizeStoredLocale: normalizes BCP-47-ish tags and tolerates legacy full-name rows", () => {
  assert.equal(normalizeStoredLocale("es-MX"), "es");
  assert.equal(normalizeStoredLocale(" EN "), "en");
  assert.equal(normalizeStoredLocale("Spanish"), "es");
  assert.equal(normalizeStoredLocale("french"), "fr");
  assert.equal(normalizeStoredLocale("Klingon"), null);
  assert.equal(normalizeStoredLocale(null), null);
  assert.equal(normalizeStoredLocale(""), null);
});

test("applyInstructionalCapability: English request → no fallback", () => {
  const resolution = applyInstructionalCapability({ requestedLocale: "en", source: "learner_override" });
  assert.equal(resolution.servedLocale, "en");
  assert.equal(resolution.fallbackApplied, false);
  assert.equal(resolution.fallbackReason, null);
});

test("applyInstructionalCapability: unsupported instruction language → EXPLICIT recorded fallback, never silent", () => {
  const resolution = applyInstructionalCapability({ requestedLocale: "ar", source: "learner_override" });
  assert.equal(resolution.servedLocale, DEFAULT_INSTRUCTION_LOCALE);
  assert.equal(resolution.requestedLocale, "ar");
  assert.equal(resolution.fallbackApplied, true);
  assert.equal(resolution.fallbackReason, "instructional_content_unsupported_for_locale");
});

test("applyInstructionalCapability: no preference resolved anywhere → still an explicit (non-silent) default record", () => {
  const resolution = applyInstructionalCapability({ requestedLocale: null, source: "default" });
  assert.equal(resolution.servedLocale, "en");
  assert.equal(resolution.requestedLocale, null);
  assert.equal(resolution.fallbackApplied, true);
  assert.equal(resolution.fallbackReason, "no_instruction_language_preference_resolved");
});

test("buildLanguageContext: unsupported request produces a full context with capability states + explicit fallback fields", () => {
  const ctx = buildLanguageContext(
    applyInstructionalCapability({ requestedLocale: "zh", source: "learner_override" }),
  );
  assert.equal(ctx.instructionLanguage, "en");
  assert.equal(ctx.requestedInstructionLanguage, "zh");
  assert.equal(ctx.fallbackApplied, true);
  assert.equal(ctx.fallbackReason, "instructional_content_unsupported_for_locale");
  assert.equal(ctx.instructionalContentCertification, "certified"); // certification of the SERVED locale (en)
  assert.equal(ctx.assessmentLanguage, "en");
  assert.equal(ctx.bilingualScaffoldPolicy, "none");
  assert.equal(ctx.careTeamLanguage, null);
});

// ---------------------------------------------------------------------------
// 2. DB-backed resolution against REAL preference-authority tables
// ---------------------------------------------------------------------------

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let db: any;
let dbmod: any;
let teardown: (() => Promise<void>) | null = null;

before(async () => {
  if (SKIP) return;
  dbmod = await import("@aivo/db");
  const provisioned = await dbmod.provisionTestDatabase(process.env.DATABASE_URL!);
  db = provisioned.db;
  teardown = provisioned.teardown;
});

after(async () => {
  if (SKIP) return;
  await teardown?.();
});

async function seedTenant(stamp: string) {
  const [t] = await db.insert(dbmod.tenants).values({ name: `lang-${stamp}`, type: "B2C_FAMILY" }).returning();
  return t.id as string;
}

async function seedLearner(tenantId: string, stamp: string) {
  const [parent] = await db
    .insert(dbmod.users)
    .values({ tenantId, name: "Lang Parent", email: `lang-p-${stamp}@test.local`, role: "PARENT" })
    .returning();
  const [child] = await db
    .insert(dbmod.users)
    .values({ tenantId, name: "Lang Kid", email: `lang-l-${stamp}@test.local`, role: "LEARNER" })
    .returning();
  const [learner] = await db
    .insert(dbmod.learners)
    .values({ tenantId, userId: child.id, parentId: parent.id, name: "Lang Kid", gradeLevel: "3" })
    .returning();
  return learner.id as string;
}

test("resolveRequestedInstructionLocale: reads the learner's real language_profiles axis (learner override wins)", { skip: SKIP }, async () => {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const tenantId = await seedTenant(stamp);
  const learnerId = await seedLearner(tenantId, stamp);
  await db.insert(dbmod.languageProfiles).values({
    learnerId,
    primaryLanguage: "Spanish",
    preferredInstructionLanguage: "es",
  });
  const result = await resolveRequestedInstructionLocale(db, { learnerId, tenantId });
  assert.equal(result.requestedLocale, "es");
  assert.equal(result.source, "learner_override");
});

test("resolveRequestedInstructionLocale: legacy full-name row ('Spanish') normalizes on read", { skip: SKIP }, async () => {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const tenantId = await seedTenant(stamp);
  const learnerId = await seedLearner(tenantId, stamp);
  await db.insert(dbmod.languageProfiles).values({
    learnerId,
    primaryLanguage: "Spanish",
    preferredInstructionLanguage: "Spanish", // legacy free-text row (varchar(50))
  });
  const result = await resolveRequestedInstructionLocale(db, { learnerId, tenantId });
  assert.equal(result.requestedLocale, "es");
});

test("resolveRequestedInstructionLocale: no learner axis → falls through to the tenant's org default", { skip: SKIP }, async () => {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const tenantId = await seedTenant(stamp);
  const learnerId = await seedLearner(tenantId, stamp);
  await db.insert(dbmod.organizationLanguagePolicies).values({
    organizationId: tenantId,
    defaultLocale: "fr",
  });
  const result = await resolveRequestedInstructionLocale(db, { learnerId, tenantId });
  assert.equal(result.requestedLocale, "fr");
  assert.equal(result.source, "org_default");
});

test("resolveRequestedInstructionLocale: nothing anywhere → null, source default", { skip: SKIP }, async () => {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const tenantId = await seedTenant(stamp);
  const learnerId = await seedLearner(tenantId, stamp);
  const result = await resolveRequestedInstructionLocale(db, { learnerId, tenantId });
  assert.equal(result.requestedLocale, null);
  assert.equal(result.source, "default");
});

test("resolveInstructionLanguage: a learner whose real preference is an unsupported instruction language gets the EXPLICIT recorded English fallback, never a silent one", { skip: SKIP }, async () => {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const tenantId = await seedTenant(stamp);
  const learnerId = await seedLearner(tenantId, stamp);
  await db.insert(dbmod.languageProfiles).values({
    learnerId,
    primaryLanguage: "Arabic",
    preferredInstructionLanguage: "ar",
  });
  const resolution = await resolveInstructionLanguage(db, { learnerId, tenantId });
  assert.equal(resolution.requestedLocale, "ar");
  assert.equal(resolution.servedLocale, "en");
  assert.equal(resolution.fallbackApplied, true);
  assert.equal(resolution.fallbackReason, "instructional_content_unsupported_for_locale");
});

test("resolveInstructionLanguage: an English preference is served with NO fallback recorded", { skip: SKIP }, async () => {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const tenantId = await seedTenant(stamp);
  const learnerId = await seedLearner(tenantId, stamp);
  await db.insert(dbmod.languageProfiles).values({
    learnerId,
    primaryLanguage: "English",
    preferredInstructionLanguage: "en",
  });
  const resolution = await resolveInstructionLanguage(db, { learnerId, tenantId });
  assert.equal(resolution.servedLocale, "en");
  assert.equal(resolution.fallbackApplied, false);
  assert.equal(resolution.fallbackReason, null);
});
