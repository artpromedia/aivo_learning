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
 * Offline verification:
 *   node scripts/ops/seed-staging-personas.mjs --self-test
 */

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
    p2DistrictAdmin: "a1b00001-0002-4000-8000-000000000001",
    p2SchoolAdmin: "a1b00001-0002-4000-8000-000000000002",
    p2Teacher: "a1b00001-0002-4000-8000-000000000003",
    p2Slp: "a1b00001-0002-4000-8000-000000000004",
    p2SpedLead: "a1b00001-0002-4000-8000-000000000005",
    p3Guardian: "a1b00001-0003-4000-8000-000000000001",
    p5Guardian: "a1b00001-0005-4000-8000-000000000001",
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

function p2StudentUuid(index1Based) {
  return `a1b00003-0002-4000-8000-${String(index1Based).padStart(12, "0")}`;
}

export function buildStagingPersonasManifest() {
  const p2ClassLearners = Array.from({ length: 30 }, (_, idx) => {
    const n = String(idx + 1).padStart(2, "0");
    return {
      learnerId: p2StudentUuid(idx + 1),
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
    testBridgeTenants: [
      STAGING_PERSONA_IDS.tenants.p1Family,
      STAGING_PERSONA_IDS.tenants.p2District,
      STAGING_PERSONA_IDS.tenants.p3SponsorFamily,
      STAGING_PERSONA_IDS.tenants.p5LeavingFamily,
    ],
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
        learner: {
          learnerId: STAGING_PERSONA_IDS.learners.p1Mateo,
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
        staff: {
          districtAdmin: { userId: STAGING_PERSONA_IDS.users.p2DistrictAdmin, slug: "p2-district-admin", email: "p2-district-admin@staging.aivo.invalid", role: "DISTRICT_ADMIN" },
          schoolAdmin: { userId: STAGING_PERSONA_IDS.users.p2SchoolAdmin, slug: "p2-school-admin", email: "p2-school-admin@staging.aivo.invalid", role: "SCHOOL_ADMIN" },
          teacher: { userId: STAGING_PERSONA_IDS.users.p2Teacher, slug: "p2-teacher-1", email: "p2-teacher-1@staging.aivo.invalid", role: "TEACHER" },
          speechTherapist: { userId: STAGING_PERSONA_IDS.users.p2Slp, slug: "p2-slp-1", email: "p2-slp-1@staging.aivo.invalid", role: "THERAPIST" },
          spedLead: { userId: STAGING_PERSONA_IDS.users.p2SpedLead, slug: "p2-sped-lead", email: "p2-sped-lead@staging.aivo.invalid", role: "CASE_MANAGER" },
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
        voucherCode: "SYNTH-FOUNDATION-PRO-2026",
        guardian: {
          userId: STAGING_PERSONA_IDS.users.p3Guardian,
          slug: "p3-guardian-1",
          email: "p3-guardian@staging.aivo.invalid",
          locale: "en",
        },
        caregiverInviteEmail: "p3-caregiver@staging.aivo.invalid",
        learner: {
          learnerId: STAGING_PERSONA_IDS.learners.p3Amina,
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
            slug: "persona-p5-child-delete",
            displayName: "Synthetic Child To Delete",
            enrolledGrade: "grade_4",
            functioningLevel: "STANDARD",
            thirdPartyAiConsent: true,
          },
          {
            learnerId: STAGING_PERSONA_IDS.learners.p5ChildKeep,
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
  return errors;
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

async function main() {
  const args = new Set(process.argv.slice(2));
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
