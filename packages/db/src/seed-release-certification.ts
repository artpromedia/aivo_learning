/**
 * Release-certification seed (Prompt 6, item 3) — materializes the FIXED
 * identity matrix in src/release-certification-fixture.ts:
 *
 *   4 tenants (2 districts, a nonprofit sponsor org, a platform home
 *   tenant) · 3 campuses · platform admin + 5 specialized platform roles ·
 *   district admins · a MULTI-CAMPUS principal · a principal whose only
 *   assignment is REVOKED · SPED lead · sponsor admin · teachers ·
 *   guardians · learner rosters with baseline/services truth rows.
 *
 * Every id is fixed (ce57…) so full-stack journeys and the release-evidence
 * report reference the same rows; every school id differs from its tenant
 * id by construction. Passwords are argon2 (CERT_PASSWORD) so the
 * PRODUCTION login flow works against these identities — no mocked
 * sessions on the release path.
 *
 * Idempotent: re-running deletes nothing; existing cert rows short-circuit.
 *   DATABASE_URL=… pnpm --filter @aivo/db run db:seed:cert
 */
import argon2 from "argon2";
import { eq } from "drizzle-orm";
import { createDb } from "./index.js";
import { assertIsolatedSeedTarget } from "./local-fixture-guard.js";
import {
  tenants,
  users,
  schools,
  learners,
  learnerProfiles,
  iepProfiles,
  schoolAdminAssignments,
  tenantStudentDataConsent,
} from "./schema/index.js";
import {
  CERT_ASSIGNMENTS,
  CERT_PASSWORD,
  CERT_ROSTERS,
  CERT_SCHOOLS,
  CERT_TENANTS,
  CERT_USERS,
} from "./release-certification-fixture.js";

async function seedReleaseCertification() {
  const url = process.env.DATABASE_URL;
  assertIsolatedSeedTarget("seed:cert", process.env, url);
  const db = createDb(url!);

  const sentinel = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.id, CERT_TENANTS.districtA.id))
    .limit(1);
  if (sentinel.length > 0) {
    console.log("[seed:cert] already seeded (CERT district A present) — skipping.");
    process.exit(0);
  }

  const passwordHash = await argon2.hash(CERT_PASSWORD);

  // One transaction: a half-seeded matrix would satisfy the sentinel check
  // on the next run while missing principals the journeys depend on.
  let learnerTotal = 0;
  await db.transaction(async (db: any) => {
  for (const tenant of Object.values(CERT_TENANTS)) {
    await db.insert(tenants).values({ id: tenant.id, name: tenant.name, type: tenant.type } as any);
  }
  for (const school of Object.values(CERT_SCHOOLS)) {
    if (school.id === school.tenantId) {
      throw new Error(`tenant≠school violated for ${school.name}`);
    }
    await db
      .insert(schools)
      .values({ id: school.id, tenantId: school.tenantId, name: school.name } as any);
  }
  for (const u of Object.values(CERT_USERS)) {
    await db.insert(users).values({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      tenantId: u.tenantId,
      schoolId: u.schoolId,
      passwordHash,
      emailVerified: true,
    } as any);
  }
  for (const a of CERT_ASSIGNMENTS) {
    await db.insert(schoolAdminAssignments).values({
      tenantId: a.tenantId,
      userId: a.userId,
      schoolId: a.schoolId,
      role: a.role,
      assignedBy: CERT_USERS.districtAdminA.id,
      ...(a.revoked
        ? { removedAt: new Date(), removedBy: CERT_USERS.districtAdminA.id }
        : {}),
    } as any);
  }
  await db.insert(tenantStudentDataConsent).values([
    {
      tenantId: CERT_TENANTS.districtA.id,
      basis: "ferpa_school_official",
      recordedByUserId: CERT_USERS.districtAdminA.id,
      evidenceRef: "CERT-DPA-DISTRICT-A",
    },
    {
      tenantId: CERT_TENANTS.districtB.id,
      basis: "ferpa_school_official",
      recordedByUserId: CERT_USERS.districtAdminB.id,
      evidenceRef: "CERT-DPA-DISTRICT-B",
    },
  ] as any);

  // Rosters: deterministic zero-padded names; the first N learners carry a
  // real baseline row, the first M of those a finalised IEP (the
  // "services" directory view reads these truthfully).
  const anchors: Record<string, string> = {
    auroraNorth: CERT_USERS.guardianA.id,
    auroraSouth: CERT_USERS.guardianA.id,
    borealMain: CERT_USERS.guardianB.id,
  };
  for (const [key, school] of Object.entries(CERT_SCHOOLS)) {
    const roster = CERT_ROSTERS[key as keyof typeof CERT_ROSTERS];
    const anchor = anchors[key];
    const values = Array.from({ length: roster.count }, (_, n) => ({
      tenantId: school.tenantId,
      userId: anchor,
      parentId: anchor,
      schoolId: school.id,
      name: `${roster.prefix} ${String(n).padStart(3, "0")}`,
      gradeLevel: String((n % 8) + 1),
    }));
    const inserted = (await db
      .insert(learners)
      .values(values as any)
      .returning({ id: learners.id })) as Array<{ id: string }>;
    learnerTotal += inserted.length;
    const withBaseline = inserted.slice(0, roster.withBaselineFirst);
    if (withBaseline.length > 0) {
      await db.insert(learnerProfiles).values(
        withBaseline.map((row) => ({ tenantId: school.tenantId, learnerId: row.id })) as any,
      );
    }
    for (const row of withBaseline.slice(0, roster.withServicesFirst)) {
      await db.insert(iepProfiles).values({ learnerId: row.id, lifecycleState: "finalised" } as any);
    }
  }
  });

  console.log(
    JSON.stringify(
      {
        seeded: true,
        tenants: Object.keys(CERT_TENANTS).length,
        schools: Object.keys(CERT_SCHOOLS).length,
        users: Object.keys(CERT_USERS).length,
        assignments: CERT_ASSIGNMENTS.length,
        revokedAssignments: CERT_ASSIGNMENTS.filter((a) => a.revoked).length,
        learners: learnerTotal,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

seedReleaseCertification().catch((err) => {
  console.error("[seed:cert] failed:", err);
  process.exit(1);
});
