#!/usr/bin/env node
/**
 * Staging Synthetic Personas P1–P5 Seed & Reset Controller (INFRA-0 item 5).
 *
 * Seeds and deterministically resets the five synthetic personas defined in
 * `docs/redteam-handoff-2026-11-27.md` section 3 so acceptance steps S1–S16
 * run repeatedly against clean staging data with zero real student PII.
 *
 * Personas:
 *   P1 (family)           Spanish-speaking guardian; child in grade 7 at grade-4
 *                         math & grade-7 ELA with IEP (read_aloud, extended_time),
 *                         soccer interest, Pro trial, test-bridge consent granted.
 *                         The LJ wave adds a second P1 child (ljPersonas
 *                         p1LjMathAtGrade5): grade 7, math at grade 5, same
 *                         IEP, interest and guardian (README 6.6, Persona 1).
 *   P2 (district)         District admin, school admin, teacher with rostered
 *                         class of 30 synthetic learners, SLP with 5-learner
 *                         caseload, SPED lead, district approver.
 *   P3 (sponsored family) Foundation with Pro-tier seat pool & issued voucher;
 *                         family redeems voucher and invites caregiver.
 *   P4 (high-support)     NON_VERBAL learner with AAC symbol board & switch
 *                         access enrolled in P2's district.
 *   P5 (family leaving)   Family with 2 children that downgrades, cancels, and
 *                         deletes one child.
 *
 * Usage:
 *   STAGING_BASE_URL=https://staging.aivolearning.com \
 *   FIXTURE_AUTH_TOKEN=... \
 *   node scripts/ops/seed-staging-personas.mjs [--reset] [--dry-run]
 *
 * Full persona setup (D-02), in order:
 *   1. Platform database (tenants, users, learners, seats, classes, IEPs, voucher):
 *        DATABASE_URL=... AIVO_PERSONA_SEED_TARGET=staging STAGING_PERSONA_PASSWORD=... \
 *        pnpm --filter @aivo/identity-svc run seed:staging-personas [-- --dry-run]
 *   2. Web app database (people, guardians, consents): this script without flags.
 *   3. E2E_PERSONA_FIXTURES_JSON:
 *        STAGING_PERSONA_PASSWORD=... node scripts/ops/seed-staging-personas.mjs \
 *          --fixtures-out persona-fixtures.json --content persona-content.json --sign-in
 *      (`--dry-run --fixtures` lists what is still missing without signing in.)
 *      Add `--lj` to also require the LJ persona values (AIVO_LJ_ACCEPTANCE runs).
 *
 * Offline verification:
 *   node scripts/ops/seed-staging-personas.mjs --self-test
 */

import { LJ_P2_IDS, buildP2LjMotorAccess, validateP2LjMotorAccess } from "./seed-staging-personas-lj.mjs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const STAGING_PERSONA_IDS = Object.freeze({
  tenants: Object.freeze({
    p1Family: "a1b00000-0001-4000-8000-000000000001",
    p2District: "a1b00000-0002-4000-8000-000000000002",
    p3Foundation: "a1b00000-0003-4000-8000-000000000001",
    p3SponsorFamily: "a1b00000-0003-4000-8000-000000000002",
    p5LeavingFamily: "a1b00000-0005-4000-8000-000000000001",
  }),
  users: Object.freeze({
    p1Guardian: "a1b00001-0001-4000-8000-000000000001",
    p1LearnerUser: "a1b00001-0001-4000-8000-000000000002",
    p1Teacher: "a1b00001-0001-4000-8000-000000000003",
    p1Caregiver: "a1b00001-0001-4000-8000-000000000004",
    p2DistrictAdmin: "a1b00001-0002-4000-8000-000000000001",
    p2SchoolAdmin: "a1b00001-0002-4000-8000-000000000002",
    p2Teacher: "a1b00001-0002-4000-8000-000000000003",
    p2Slp: "a1b00001-0002-4000-8000-000000000004",
    p2SpedLead: "a1b00001-0002-4000-8000-000000000005",
    p2DistrictApprover: "a1b00001-0002-4000-8000-000000000006",
    p2DistrictGuardian: "a1b00001-0002-4000-8000-000000000007",
    p3Guardian: "a1b00001-0003-4000-8000-000000000001",
    p3SponsorAdmin: "a1b00001-0003-4000-8000-000000000002",
    p3LearnerUser: "a1b00001-0003-4000-8000-000000000003",
    p5Guardian: "a1b00001-0005-4000-8000-000000000001",
    p5ChildDeleteUser: "a1b00001-0005-4000-8000-000000000002",
    p5ChildKeepUser: "a1b00001-0005-4000-8000-000000000003",
  }),
  schools: Object.freeze({
    p2School: "a1b00004-0002-4000-8000-000000000001",
  }),
  contracts: Object.freeze({
    p2District: "a1b00007-0002-4000-8000-000000000001",
    p3Foundation: "a1b00007-0003-4000-8000-000000000001",
  }),
  classes: Object.freeze({
    p2Class5a: "a1b00002-0002-4000-8000-000000000001",
  }),
  learners: Object.freeze({
    p1Mateo: "a1b00003-0001-4000-8000-000000000001",
    p3Amina: "a1b00003-0003-4000-8000-000000000001",
    p4Student30: "a1b00003-0002-4000-8000-000000000030",
    p5ChildDelete: "a1b00003-0005-4000-8000-000000000001",
    p5ChildKeep: "a1b00003-0005-4000-8000-000000000002",
  }),
});

// ---------------------------------------------------------------------------
// LJ wave personas (docs/redteam-learner-journeys-2026-11-28/README.md 6.6).
// One key per persona; each workstream adds its own key inside this block.
// The ids use their own prefixes (a1b00011 users, a1b00013 learners) so they
// can never collide with the P1-P5 ids above.
// ---------------------------------------------------------------------------
export const LJ_PERSONA_IDS = Object.freeze({
  p1LjMathAtGrade5: Object.freeze({
    learnerId: "a1b00013-0001-4000-8000-000000000001",
    userId: "a1b00011-0001-4000-8000-000000000001",
  }),
});

/**
 * Persona 1 of the LJ wave: enrolled in grade 7, math at grade 5, ELA on
 * grade, IEP read-aloud and extended time, soccer interest, in the P1 family
 * with its Spanish-speaking guardian. The seed writes the enrolled grade only:
 * the grade-5 math level must come from the learner's own discovery, so
 * `subjectLevels` is the expectation the acceptance run checks, not a placement.
 */
function buildLjPersonas() {
  return {
    p1LjMathAtGrade5: {
      key: "p1LjMathAtGrade5",
      label: "LJ Persona 1: grade 7, math at grade 5 (README 6.6)",
      tenantId: STAGING_PERSONA_IDS.tenants.p1Family,
      guardianUserId: STAGING_PERSONA_IDS.users.p1Guardian,
      learner: {
        learnerId: LJ_PERSONA_IDS.p1LjMathAtGrade5.learnerId,
        userId: LJ_PERSONA_IDS.p1LjMathAtGrade5.userId,
        email: "p1-lj-math-grade5-learner@staging.aivo.invalid",
        slug: "persona-lj-p1-grade7-math5",
        displayName: "Lucia (Synthetic)",
        enrolledGrade: "grade_7",
        subjectLevels: { math: "grade_5", ela: "grade_7" },
        functioningLevel: "STANDARD",
        interests: ["soccer"],
        iep: { active: true, accommodations: ["read_aloud", "extended_time"] },
        thirdPartyAiConsent: true,
      },
      // What the first math lesson's served contract must show after discovery.
      expectedFirstMathLesson: { targetGrade: "7", deliveryLevel: "5", readabilityCeilingFk: 6.5 },
    },
  };
}

function validateLjPersonas(manifest) {
  const errors = [];
  const lj = manifest?.ljPersonas ?? {};
  const p1 = lj.p1LjMathAtGrade5;
  if (!p1) return ["missing LJ persona p1LjMathAtGrade5"];
  for (const [label, value] of [["learnerId", p1.learner?.learnerId], ["userId", p1.learner?.userId], ["tenantId", p1.tenantId], ["guardianUserId", p1.guardianUserId]]) {
    if (typeof value !== "string" || !UUID_RE.test(value)) errors.push(`p1LjMathAtGrade5.${label} must be a valid UUIDv4`);
  }
  if (p1.learner?.enrolledGrade !== "grade_7" || p1.learner?.subjectLevels?.math !== "grade_5" || p1.learner?.subjectLevels?.ela !== "grade_7") {
    errors.push("p1LjMathAtGrade5 must be grade_7 enrolled with grade_5 math and grade_7 ELA");
  }
  const accommodations = p1.learner?.iep?.accommodations ?? [];
  if (!p1.learner?.iep?.active || !accommodations.includes("read_aloud") || !accommodations.includes("extended_time")) {
    errors.push("p1LjMathAtGrade5 needs an active IEP with read_aloud and extended_time");
  }
  if (!(p1.learner?.interests ?? []).includes("soccer")) errors.push("p1LjMathAtGrade5 needs the soccer interest");
  if (p1.tenantId !== manifest.personas?.P1?.tenantId || p1.guardianUserId !== manifest.personas?.P1?.guardian?.userId) {
    errors.push("p1LjMathAtGrade5 belongs to the P1 family and its Spanish-speaking guardian");
  }
  // An LJ id must not reuse any P1-P5 id.
  const { ljPersonas: _lj, ...rest } = manifest ?? {};
  const taken = JSON.stringify(rest);
  for (const persona of Object.values(lj)) {
    for (const id of [persona?.learner?.learnerId, persona?.learner?.userId]) {
      if (id && taken.includes(id)) errors.push(`LJ persona id ${id} is already used by P1-P5`);
    }
  }
  return errors;
}

/** E2E_PERSONA_FIXTURES_JSON actors for the LJ personas (signed in like the others). */
function ljActorEmails(manifest) {
  const p1 = manifest.ljPersonas?.p1LjMathAtGrade5;
  return p1 ? { p1LjLearner: p1.learner.email } : {};
}

/** Seeded PersonaData values for the LJ personas (ids only; never staging content). */
function ljSeededFixtures(manifest) {
  const p1 = manifest.ljPersonas?.p1LjMathAtGrade5;
  return p1 ? { p1Lj: { learnerId: p1.learner.learnerId, expected: p1.expectedFirstMathLesson } } : {};
}

/**
 * PersonaData paths the LJ acceptance run (AIVO_LJ_ACCEPTANCE=1) needs. Not part of
 * REQUIRED_FIXTURE_PATHS, so the existing S1-S16 fixtures still build without them;
 * `--lj` makes the fixture writer require them too.
 */
export const LJ_REQUIRED_FIXTURE_PATHS = ["p1Lj.learnerId", "p1Lj.discovery", "p1Lj.mathLesson", "p1Lj.mathLoadBand", "actors.p1LjLearner"];

function p2StudentUuid(index1Based) {
  return `a1b00003-0002-4000-8000-${String(index1Based).padStart(12, "0")}`;
}

/** The sign-in user of a P2 rostered learner (roster provisioning gives every learner one). */
export function p2StudentUserUuid(index1Based) {
  return `a1b00006-0002-4000-8000-${String(index1Based).padStart(12, "0")}`;
}

/** The email-less placeholder family a P2 rostered learner gets, as identity-svc roster provisioning does. */
export function p2PlaceholderFamilyUuid(index1Based) {
  return `a1b00005-0002-4000-8000-${String(index1Based).padStart(12, "0")}`;
}

/** Every persona address is on the reserved .invalid TLD, so no mail can ever be delivered. */
export const PERSONA_EMAIL_DOMAIN = "staging.aivo.invalid";

export function buildStagingPersonasManifest() {
  const p2ClassLearners = Array.from({ length: 30 }, (_, idx) => {
    const n = String(idx + 1).padStart(2, "0");
    return {
      learnerId: p2StudentUuid(idx + 1),
      userId: p2StudentUserUuid(idx + 1),
      placeholderFamilyId: p2PlaceholderFamilyUuid(idx + 1),
      email: `p2-student-${n}@${PERSONA_EMAIL_DOMAIN}`,
      slug: `persona-p2-student-${n}`,
      displayName: `Synthetic Student ${n}`,
      enrolledGrade: "grade_5",
      functioningLevel: idx === 29 ? "NON_VERBAL" : "STANDARD",
      responseModes: idx === 29 ? ["aac_symbol_board", "switch_scan"] : ["standard"],
      slpCaseload: idx < 5,
      thirdPartyAiConsent: true,
    };
  });

  return {
    schemaVersion: "aivo.staging-personas/1",
    syntheticOnly: true,
    // Every persona tenant: the allow-list for AIVO_STAGING_SYNTHETIC_TENANTS (S15) and
    // the only tenants the platform seeder will write.
    syntheticTenants: [...Object.values(STAGING_PERSONA_IDS.tenants), LJ_P2_IDS.tenant],
    testBridgeTenants: [
      STAGING_PERSONA_IDS.tenants.p1Family,
      STAGING_PERSONA_IDS.tenants.p2District,
      STAGING_PERSONA_IDS.tenants.p3SponsorFamily,
      STAGING_PERSONA_IDS.tenants.p5LeavingFamily,
      LJ_P2_IDS.tenant,
    ],
    // LJ wave personas (seed-staging-personas-lj.mjs). p1LjMathAtGrade5 is seeded on the WS1 branch.
    learnerJourneyPersonas: {
      p2LjMotorAccess: buildP2LjMotorAccess(),
    },
    ljPersonas: buildLjPersonas(),
    personas: {
      P1: {
        id: "P1",
        label: "Spanish-speaking family (WS8 fixed persona)",
        tenantId: STAGING_PERSONA_IDS.tenants.p1Family,
        tenantSlug: "tenant-ws8-family",
        planTier: "PRO_TRIAL",
        guardian: {
          userId: STAGING_PERSONA_IDS.users.p1Guardian,
          slug: "guardian-es-1",
          email: "p1-guardian-synthetic@staging.aivo.invalid",
          locale: "es",
        },
        teacher: { userId: STAGING_PERSONA_IDS.users.p1Teacher, slug: "p1-teacher", email: "p1-teacher@staging.aivo.invalid", role: "TEACHER" },
        caregiver: { userId: STAGING_PERSONA_IDS.users.p1Caregiver, slug: "p1-caregiver", email: "p1-caregiver@staging.aivo.invalid", role: "CAREGIVER" },
        learner: {
          learnerId: STAGING_PERSONA_IDS.learners.p1Mateo,
          userId: STAGING_PERSONA_IDS.users.p1LearnerUser,
          email: "p1-learner@staging.aivo.invalid",
          slug: "persona-ws8-grade7-soccer",
          displayName: "Mateo (Synthetic)",
          enrolledGrade: "grade_7",
          subjectLevels: { math: "grade_4", ela: "grade_7" },
          functioningLevel: "STANDARD",
          interests: ["soccer"],
          iep: {
            active: true,
            accommodations: ["read_aloud", "extended_time"],
          },
          thirdPartyAiConsent: true,
        },
      },
      P2: {
        id: "P2",
        label: "District with 30-learner class, 5-learner SLP caseload, SPED lead",
        tenantId: STAGING_PERSONA_IDS.tenants.p2District,
        tenantSlug: "tenant-ws8-district",
        planTier: "DISTRICT_ENTERPRISE",
        seatsPurchased: 40,
        schoolId: STAGING_PERSONA_IDS.schools.p2School,
        schoolName: "Synthetic Elementary (P2)",
        contractId: STAGING_PERSONA_IDS.contracts.p2District,
        // The guardian of student 01; every other P2 learner has no parent on record (S11).
        districtGuardian: { userId: STAGING_PERSONA_IDS.users.p2DistrictGuardian, slug: "p2-guardian-1", email: "p2-guardian-1@staging.aivo.invalid", learnerIndex: 1 },
        staff: {
          districtAdmin: { userId: STAGING_PERSONA_IDS.users.p2DistrictAdmin, slug: "p2-district-admin", email: "p2-district-admin@staging.aivo.invalid", role: "DISTRICT_ADMIN" },
          schoolAdmin: { userId: STAGING_PERSONA_IDS.users.p2SchoolAdmin, slug: "p2-school-admin", email: "p2-school-admin@staging.aivo.invalid", role: "SCHOOL_ADMIN" },
          teacher: { userId: STAGING_PERSONA_IDS.users.p2Teacher, slug: "p2-teacher-1", email: "p2-teacher-1@staging.aivo.invalid", role: "TEACHER" },
          speechTherapist: { userId: STAGING_PERSONA_IDS.users.p2Slp, slug: "p2-slp-1", email: "p2-slp-1@staging.aivo.invalid", role: "THERAPIST" },
          spedLead: { userId: STAGING_PERSONA_IDS.users.p2SpedLead, slug: "p2-sped-lead", email: "p2-sped-lead@staging.aivo.invalid", role: "SPED_LEAD" },
          districtApprover: { userId: STAGING_PERSONA_IDS.users.p2DistrictApprover, slug: "p2-district-approver", email: "p2-district-approver@staging.aivo.invalid", role: "DISTRICT_ADMIN" },
        },
        classRoster: {
          classId: STAGING_PERSONA_IDS.classes.p2Class5a,
          slug: "p2-class-5a",
          teacherId: STAGING_PERSONA_IDS.users.p2Teacher,
          learnerCount: p2ClassLearners.length,
          learners: p2ClassLearners,
        },
        slpCaseloadCount: p2ClassLearners.filter((l) => l.slpCaseload).length,
      },
      P3: {
        id: "P3",
        label: "Sponsored family with foundation Pro-tier voucher pool",
        sponsorTenantId: STAGING_PERSONA_IDS.tenants.p3Foundation,
        sponsorTenantSlug: "tenant-p3-foundation",
        familyTenantId: STAGING_PERSONA_IDS.tenants.p3SponsorFamily,
        familyTenantSlug: "tenant-p3-sponsor-family",
        sponsorTier: "PRO",
        seatPoolSize: 25,
        contractId: STAGING_PERSONA_IDS.contracts.p3Foundation,
        // Re-seeding resets this single-use code to unredeemed, so every run can redeem it.
        voucherCode: "SYNTH-FOUNDATION-PRO-2026",
        sponsorAdmin: { userId: STAGING_PERSONA_IDS.users.p3SponsorAdmin, slug: "p3-sponsor-admin", email: "p3-sponsor-admin@staging.aivo.invalid", role: "FOUNDATION_ADMIN" },
        guardian: {
          userId: STAGING_PERSONA_IDS.users.p3Guardian,
          slug: "p3-guardian-1",
          email: "p3-guardian@staging.aivo.invalid",
          locale: "en",
        },
        caregiverInviteEmail: "p3-caregiver@staging.aivo.invalid",
        learner: {
          learnerId: STAGING_PERSONA_IDS.learners.p3Amina,
          userId: STAGING_PERSONA_IDS.users.p3LearnerUser,
          slug: "persona-p3-learner-1",
          displayName: "Amina (Synthetic)",
          enrolledGrade: "grade_6",
          functioningLevel: "STANDARD",
          thirdPartyAiConsent: true,
        },
      },
      P4: {
        id: "P4",
        label: "High-support NON_VERBAL learner with AAC & switch access in P2 district",
        tenantId: STAGING_PERSONA_IDS.tenants.p2District,
        tenantSlug: "tenant-ws8-district",
        learner: {
          learnerId: STAGING_PERSONA_IDS.learners.p4Student30,
          userId: p2StudentUserUuid(30),
          email: "p2-student-30@staging.aivo.invalid",
          slug: "persona-p2-student-30",
          displayName: "Synthetic Student 30 (P4)",
          enrolledGrade: "grade_5",
          functioningLevel: "NON_VERBAL",
          responseModes: ["aac_symbol_board", "switch_scan"],
          iep: {
            active: true,
            accommodations: ["aac_symbol_board", "switch_access", "read_aloud", "extended_time"],
          },
          thirdPartyAiConsent: true,
        },
      },
      P5: {
        id: "P5",
        label: "Family leaving (downgrade, cancel, delete one child)",
        tenantId: STAGING_PERSONA_IDS.tenants.p5LeavingFamily,
        tenantSlug: "tenant-p5-leaving-family",
        planTier: "PREMIUM",
        guardian: {
          userId: STAGING_PERSONA_IDS.users.p5Guardian,
          slug: "p5-guardian-1",
          email: "p5-guardian@staging.aivo.invalid",
          locale: "en",
        },
        learners: [
          {
            learnerId: STAGING_PERSONA_IDS.learners.p5ChildDelete,
            userId: STAGING_PERSONA_IDS.users.p5ChildDeleteUser,
            slug: "persona-p5-child-delete",
            displayName: "Synthetic Child To Delete",
            enrolledGrade: "grade_4",
            functioningLevel: "STANDARD",
            thirdPartyAiConsent: true,
          },
          {
            learnerId: STAGING_PERSONA_IDS.learners.p5ChildKeep,
            userId: STAGING_PERSONA_IDS.users.p5ChildKeepUser,
            slug: "persona-p5-child-keep",
            displayName: "Synthetic Child Kept",
            enrolledGrade: "grade_6",
            functioningLevel: "STANDARD",
            thirdPartyAiConsent: true,
          },
        ],
      },
    },
  };
}

export function validatePersonasManifest(manifest) {
  const errors = [];
  const checkUuid = (value, label) => {
    if (typeof value !== "string" || !UUID_RE.test(value)) {
      errors.push(`${label} must be a valid UUIDv4 (got ${JSON.stringify(value)})`);
    }
  };
  if (!manifest?.syntheticOnly) errors.push("manifest must set syntheticOnly=true");
  for (const tid of manifest?.testBridgeTenants ?? []) checkUuid(tid, "testBridgeTenants[]");
  for (const id of ["P1", "P2", "P3", "P4", "P5"]) {
    if (!manifest.personas?.[id]) errors.push(`missing persona ${id}`);
  }
  const p1 = manifest.personas?.P1;
  if (p1) {
    checkUuid(p1.tenantId, "P1.tenantId");
    checkUuid(p1.guardian?.userId, "P1.guardian.userId");
    checkUuid(p1.learner?.learnerId, "P1.learner.learnerId");
  }
  if (p1?.guardian?.locale !== "es") errors.push("P1 guardian locale must be es");
  if (p1?.learner?.enrolledGrade !== "grade_7" || p1?.learner?.subjectLevels?.math !== "grade_4") {
    errors.push("P1 learner must be grade_7 enrolled with grade_4 math");
  }
  const p2 = manifest.personas?.P2;
  if (p2) {
    checkUuid(p2.tenantId, "P2.tenantId");
    checkUuid(p2.classRoster?.classId, "P2.classRoster.classId");
    checkUuid(p2.classRoster?.teacherId, "P2.classRoster.teacherId");
    for (const [k, s] of Object.entries(p2.staff ?? {})) checkUuid(s?.userId, `P2.staff.${k}.userId`);
    for (const [idx, l] of (p2.classRoster?.learners ?? []).entries()) {
      checkUuid(l?.learnerId, `P2.classRoster.learners[${idx}].learnerId`);
    }
  }
  if (p2?.classRoster?.learners?.length !== 30) errors.push("P2 class roster must have exactly 30 learners");
  if (p2?.slpCaseloadCount !== 5) errors.push("P2 speech therapist caseload must have exactly 5 learners");
  const p3 = manifest.personas?.P3;
  if (p3) {
    checkUuid(p3.sponsorTenantId, "P3.sponsorTenantId");
    checkUuid(p3.familyTenantId, "P3.familyTenantId");
    checkUuid(p3.guardian?.userId, "P3.guardian.userId");
    checkUuid(p3.learner?.learnerId, "P3.learner.learnerId");
  }
  const p4 = manifest.personas?.P4;
  if (p4) {
    checkUuid(p4.tenantId, "P4.tenantId");
    checkUuid(p4.learner?.learnerId, "P4.learner.learnerId");
  }
  if (p4?.learner?.functioningLevel !== "NON_VERBAL") errors.push("P4 must be NON_VERBAL");
  if (!p4?.learner?.responseModes?.includes("aac_symbol_board") || !p4?.learner?.responseModes?.includes("switch_scan")) {
    errors.push("P4 must include aac_symbol_board and switch_scan responseModes");
  }
  const p5 = manifest.personas?.P5;
  if (p5) {
    checkUuid(p5.tenantId, "P5.tenantId");
    checkUuid(p5.guardian?.userId, "P5.guardian.userId");
    for (const [idx, l] of (p5.learners ?? []).entries()) {
      checkUuid(l?.learnerId, `P5.learners[${idx}].learnerId`);
    }
  }
  if ((p5?.learners?.length ?? 0) < 2) errors.push("P5 must have at least 2 children so one can be deleted");
  // Platform seed (D-02): sign-in users, the P2 school and the contracts need ids too.
  if (p1) {
    checkUuid(p1.learner?.userId, "P1.learner.userId");
    checkUuid(p1.teacher?.userId, "P1.teacher.userId");
    checkUuid(p1.caregiver?.userId, "P1.caregiver.userId");
  }
  if (p2) {
    checkUuid(p2.schoolId, "P2.schoolId");
    checkUuid(p2.contractId, "P2.contractId");
    checkUuid(p2.districtGuardian?.userId, "P2.districtGuardian.userId");
    for (const [idx, l] of (p2.classRoster?.learners ?? []).entries()) {
      checkUuid(l?.userId, `P2.classRoster.learners[${idx}].userId`);
      checkUuid(l?.placeholderFamilyId, `P2.classRoster.learners[${idx}].placeholderFamilyId`);
    }
  }
  if (p3) {
    checkUuid(p3.contractId, "P3.contractId");
    checkUuid(p3.sponsorAdmin?.userId, "P3.sponsorAdmin.userId");
    checkUuid(p3.learner?.userId, "P3.learner.userId");
  }
  if (p4) checkUuid(p4.learner?.userId, "P4.learner.userId");
  for (const [idx, l] of (p5?.learners ?? []).entries()) checkUuid(l?.userId, `P5.learners[${idx}].userId`);
  // LJ wave Persona 2 (B-01, B-02, B-13), and its tenant must be a synthetic one.
  const p2Lj = manifest?.learnerJourneyPersonas?.p2LjMotorAccess;
  errors.push(...validateP2LjMotorAccess(p2Lj));
  if (p2Lj && !(manifest?.syntheticTenants ?? []).includes(p2Lj.tenantId)) errors.push("p2LjMotorAccess tenant must be listed in syntheticTenants");
  errors.push(...validateLjPersonas(manifest));
  for (const tid of manifest?.syntheticTenants ?? []) checkUuid(tid, "syntheticTenants[]");
  if ((manifest?.syntheticTenants ?? []).length === 0) errors.push("manifest must list syntheticTenants");
  // No persona address may be deliverable.
  const emails = JSON.stringify(manifest).match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/g) ?? [];
  for (const email of emails) {
    if (!email.endsWith(`@${PERSONA_EMAIL_DOMAIN}`)) errors.push(`persona email ${email} is not on @${PERSONA_EMAIL_DOMAIN}`);
  }
  return errors;
}

/**
 * E2E_PERSONA_FIXTURES_JSON (D-02): the actors `e2e/persona/fixtures.ts` signs in as,
 * and the seeded user each one is.
 */
export function personaActorEmails(manifest) {
  const { P1, P2, P3, P4, P5 } = manifest.personas;
  return {
    p1Parent: P1.guardian.email,
    p1Learner: P1.learner.email,
    p1Teacher: P1.teacher.email,
    p1Caregiver: P1.caregiver.email,
    district: P2.staff.districtAdmin.email,
    school: P2.staff.schoolAdmin.email,
    teacher: P2.staff.teacher.email,
    spedLead: P2.staff.spedLead.email,
    therapist: P2.staff.speechTherapist.email,
    districtGuardian: P2.districtGuardian.email,
    districtApprover: P2.staff.districtApprover.email,
    p4: P4.learner.email,
    p3Parent: P3.guardian.email,
    sponsor: P3.sponsorAdmin.email,
    p5Parent: P5.guardian.email,
  };
}

/** Every actor the fixture writer signs in: P1-P5 plus the LJ personas. */
export function allPersonaActorEmails(manifest) {
  return { ...personaActorEmails(manifest), ...ljActorEmails(manifest) };
}

/** Every path `PersonaData` (e2e/persona/fixtures.ts) requires. */
const REQUIRED_FIXTURE_PATHS = [
  "timedOnboarding.email", "timedOnboarding.password", "timedOnboarding.emailCode", "timedOnboarding.actions",
  "p1.signupEmail", "p1.signupPassword", "p1.emailCode", "p1.learnerId", "p1.discovery", "p1.lesson", "p1.wrongWork",
  "p1.revisedWork", "p1.masteryLessons", "p1.offlineLessons", "p1.explainer", "p1.difficultyTitle", "p1.placementTitle",
  "p1.followUpLesson", "p1.approvedLevel", "p1.lessonSteps",
  "p2.learnerId", "p2.schoolName", "p2.districtInvite", "p2.newPassword", "p2.rosterCsv", "p2.teacherEmail",
  "p2.teacherPassword", "p2.emailCode", "p2.assignment.classroomId", "p2.assignment.skillCode", "p2.assignment.standard",
  "p2.assignment.learnerId", "p2.assignment.subject", "p2.badge", "p2.goal", "p2.meetingId", "p2.prescriptionId",
  "p3.learnerId", "p3.caregiverEmail", "p3.voucher", "p3.sponsorHome",
  "p4.stageLesson", "p4.lesson", "p4.scanSequence",
  "p5.learnerId", "p5.siblingId",
];

function getPath(obj, path) {
  return path.split(".").reduce((v, k) => (v == null ? undefined : v[k]), obj);
}

function mergeDeep(base, extra) {
  if (Array.isArray(base) || Array.isArray(extra) || typeof base !== "object" || typeof extra !== "object" || !base || !extra) {
    return extra === undefined ? base : extra;
  }
  const out = { ...base };
  for (const [k, v] of Object.entries(extra)) out[k] = k in base ? mergeDeep(base[k], v) : v;
  return out;
}

/**
 * Build PersonaData from the seeded manifest. Ids come from the manifest. Session state
 * comes only from a real sign-in (`sessions`). Content that exists only once staging has
 * generated it (discovery prompts, lesson names, captions, IEP meeting ids) comes only from
 * `content`; nothing here invents it. Seeded ids win over the content file.
 */
export function buildPersonaFixtures(manifest, { sessions = {}, content = {}, password } = {}) {
  const { P1, P2, P3, P5 } = manifest.personas;
  const student01 = P2.classRoster.learners[0];
  const seeded = {
    actors: Object.fromEntries(Object.keys(allPersonaActorEmails(manifest)).map((a) => [a, sessions[a]]).filter(([, v]) => v)),
    p1: { learnerId: P1.learner.learnerId },
    p2: {
      learnerId: student01.learnerId,
      schoolName: P2.schoolName,
      teacherEmail: P2.staff.teacher.email,
      ...(password ? { teacherPassword: password } : {}),
      assignment: { classroomId: P2.classRoster.classId, learnerId: student01.learnerId },
    },
    p3: { learnerId: P3.learner.learnerId, caregiverEmail: P3.caregiverInviteEmail, voucher: P3.voucherCode },
    p5: { learnerId: P5.learners[0].learnerId, siblingId: P5.learners[1].learnerId },
    ...ljSeededFixtures(manifest),
  };
  return mergeDeep(content, seeded);
}

/**
 * Required PersonaData paths that are absent, including actors with no signed-in cookies.
 * The LJ persona paths (and their actors) count only with `{ lj: true }`.
 */
export function missingFixturePaths(data, manifest, { lj = false } = {}) {
  const absent = (p) => {
    const v = getPath(data, p);
    return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
  };
  const missing = REQUIRED_FIXTURE_PATHS.filter(absent);
  for (const actor of Object.keys(personaActorEmails(manifest))) {
    if (!data.actors?.[actor]?.cookies?.length) missing.push(`actors.${actor}`);
  }
  if (lj) {
    for (const p of LJ_REQUIRED_FIXTURE_PATHS) {
      if (p.startsWith("actors.") ? !data.actors?.[p.slice(7)]?.cookies?.length : absent(p)) missing.push(p);
    }
  }
  return missing;
}

/**
 * Sign each actor in through the web sign-in form and keep its Playwright storage state.
 * Fails for an actor whose sign-in needs an email code (Clerk); supply that actor's state
 * with --sessions instead.
 */
export async function signInPersonaActors({ baseUrl, manifest, password, only }) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const sessions = {};
  const failures = [];
  try {
    for (const [actor, email] of Object.entries(allPersonaActorEmails(manifest))) {
      if (only && !only.includes(actor)) continue;
      const context = await browser.newContext({ baseURL: baseUrl });
      const page = await context.newPage();
      try {
        await page.goto("/signin");
        if (await page.getByTestId("auth-clerk-start-screen").isVisible().catch(() => false)) {
          throw new Error("sign-in needs an email code (Clerk)");
        }
        await page.locator('input[name="email"]').fill(email);
        await page.locator('input[name="password"]').fill(password);
        await page.locator('button[type="submit"]').click();
        await page.waitForURL((url) => !/\/(?:signin|signup)(?:[/?#]|$)/.test(url.pathname), { timeout: 30_000 });
        sessions[actor] = await context.storageState();
      } catch (err) {
        failures.push(`${actor}: ${err?.message ?? err}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  return { sessions, failures };
}

async function applyToStaging({ baseUrl, authToken, reset, dryRun, manifest }) {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/api/__test__/personas/${reset ? "reset" : "seed"}`;
  if (dryRun) {
    console.log(JSON.stringify({ mode: "dry-run", endpoint, manifest }, null, 2));
    return;
  }
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-fixture-auth": authToken,
    },
    body: JSON.stringify(manifest),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Staging persona ${reset ? "reset" : "seed"} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  console.log(`Staging personas ${reset ? "reset" : "seed"} succeeded (${res.status})`);
}

function argValue(argv, flag) {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function readJsonFile(path) {
  const { readFile } = await import("node:fs/promises");
  return JSON.parse(await readFile(path, "utf8"));
}

/**
 * --fixtures-out FILE: write E2E_PERSONA_FIXTURES_JSON (mode 0600; it holds session cookies).
 *   --content FILE   content that exists only on staging (lessons, prompts, captions, ids)
 *   --sessions FILE  Playwright storage states keyed by actor, for actors signed in elsewhere
 *   --sign-in        sign the remaining actors in at STAGING_BASE_URL with STAGING_PERSONA_PASSWORD
 * With --dry-run nothing signs in and nothing is written; the report lists what is missing.
 */
async function writeFixtures({ argv, manifest, baseUrl, dryRun }) {
  const out = argValue(argv, "--fixtures-out");
  const contentPath = argValue(argv, "--content");
  const sessionsPath = argValue(argv, "--sessions");
  const password = process.env.STAGING_PERSONA_PASSWORD ?? "";
  const content = contentPath ? await readJsonFile(contentPath) : {};
  let sessions = sessionsPath ? await readJsonFile(sessionsPath) : {};
  let signInFailures = [];
  if (argv.includes("--sign-in") && !dryRun) {
    if (password.length < 16) throw new Error("STAGING_PERSONA_PASSWORD (16+ characters) is required for --sign-in");
    const remaining = Object.keys(allPersonaActorEmails(manifest)).filter((a) => !sessions[a]?.cookies?.length);
    const signed = await signInPersonaActors({ baseUrl, manifest, password, only: remaining });
    sessions = { ...sessions, ...signed.sessions };
    signInFailures = signed.failures;
  }
  const data = buildPersonaFixtures(manifest, { sessions, content, password: password || undefined });
  const missing = missingFixturePaths(data, manifest, { lj: argv.includes("--lj") });
  const report = { mode: dryRun ? "dry-run" : "write", out: out ?? null, missing, signInFailures };
  if (dryRun) {
    console.log(JSON.stringify({ ...report, fixtures: { ...data, actors: Object.keys(data.actors) } }, null, 2));
    return;
  }
  if (missing.length > 0) {
    console.error(JSON.stringify(report, null, 2));
    throw new Error(`E2E_PERSONA_FIXTURES_JSON is incomplete: ${missing.length} required value(s) missing`);
  }
  const { writeFile } = await import("node:fs/promises");
  await writeFile(out, JSON.stringify(data), { mode: 0o600 });
  console.log(`Wrote E2E_PERSONA_FIXTURES_JSON to ${out} (${Object.keys(data.actors).length} actors)`);
}

async function main() {
  const argv = process.argv.slice(2);
  const args = new Set(argv);
  const manifest = buildStagingPersonasManifest();
  const errors = validatePersonasManifest(manifest);
  if (errors.length > 0) {
    console.error("Persona manifest validation FAILED:", errors);
    process.exit(1);
  }
  if (args.has("--self-test")) {
    console.log(
      `seed-staging-personas --self-test PASSED (P1-P5 valid; P2 roster=${manifest.personas.P2.classRoster.learnerCount}, SLP caseload=${manifest.personas.P2.slpCaseloadCount}, bridgeTenants=${manifest.testBridgeTenants.length})`,
    );
    return;
  }
  const dryRun = args.has("--dry-run");
  const reset = args.has("--reset");
  const baseUrl = process.env.STAGING_BASE_URL ?? "https://staging.aivolearning.com";
  if (args.has("--fixtures-out") || (dryRun && args.has("--fixtures"))) {
    await writeFixtures({ argv, manifest, baseUrl, dryRun });
    return;
  }
  const authToken = process.env.FIXTURE_AUTH_TOKEN ?? "";
  if (!dryRun && !authToken) {
    console.error("FIXTURE_AUTH_TOKEN is required unless --dry-run or --self-test is set.");
    process.exit(2);
  }
  await applyToStaging({ baseUrl, authToken, reset, dryRun, manifest });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
