/**
 * D-02: seed the P1–P5 staging personas, and the LJ wave personas
 * (`manifest.learnerJourneyPersonas`), into the PLATFORM database, the one
 * identity, billing, family, learning, brain and iep services read. (The web
 * app's own database is seeded separately by `scripts/ops/seed-staging-personas.mjs`.)
 *
 * Every id comes from the manifest, so a re-seed upserts the same rows: running
 * it again is the reset. It also undoes what an acceptance run leaves behind on
 * persona data: the P3 voucher is unredeemed again, P3's sponsored seat is
 * released, and P5's subscription is active again.
 *
 * Where the platform has a code path for a row, the seed uses it: seats come
 * from `claimEnterpriseSeatForLearner`, classroom teacher links from
 * `syncClassroomTeacherLinks`, enrolled-grade alignment from
 * `alignmentWithEnrolledGrade`.
 *
 * Safety (all enforced before any write):
 *   - AIVO_PERSONA_SEED_TARGET must be `staging` or `test`, and neither
 *     NODE_ENV nor AIVO_DEPLOY_ENV may be `production`;
 *   - the manifest must validate (UUIDs, syntheticOnly, .invalid emails);
 *   - an existing tenant with a persona id must already be marked
 *     `settings.syntheticPersona`, and an existing user with a persona id must
 *     belong to a persona tenant, so a real tenant or user is never overwritten.
 */
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import argon2 from "argon2";
import { syncClassroomTeacherLinks } from "@aivo/db";
import { PLAN_CATALOG, type PlanId } from "@aivo/billing-entitlements";
import { claimEnterpriseSeatForLearner } from "../src/lib/enterprise-seat-claim.js";
import { alignmentWithEnrolledGrade } from "../src/services/enrollment-alignment.js";
import type { PersonaLearner, StagingPersonasManifest } from "../../../scripts/ops/seed-staging-personas.mjs";

export class PersonaSeedRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PersonaSeedRefused";
  }
}

export function assertPersonaSeedAllowed(env: Record<string, string | undefined>): void {
  const target = String(env.AIVO_PERSONA_SEED_TARGET ?? "").trim().toLowerCase();
  if (target !== "staging" && target !== "test") {
    throw new PersonaSeedRefused("AIVO_PERSONA_SEED_TARGET must be set to staging (or test) to seed personas");
  }
  for (const key of ["NODE_ENV", "AIVO_DEPLOY_ENV"] as const) {
    if (String(env[key] ?? "").trim().toLowerCase() === "production") {
      throw new PersonaSeedRefused(`${key}=production: persona seeding is staging-only`);
    }
  }
}

/** "grade_7" → "7"; the platform's grade_level column holds the bare grade. */
function gradeOf(enrolledGrade: string): string {
  return enrolledGrade.replace(/^grade_/i, "");
}

function stableId(...parts: string[]): string {
  // A deterministic UUIDv4-shaped id for rows the manifest does not name (links, assignments).
  const h = createHash("sha256").update(parts.join("|")).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);
/** Raw SQL parameters must be strings: pass timestamps as ISO text and cast them. */
const ts = (d: Date | null) => (d ? d.toISOString() : null);

export interface PersonaSeedSummary {
  tenants: number;
  users: number;
  learners: number;
  p2Enrolled: number;
  p2TeacherLinks: { added: number; reactivated: number; rejected: number };
  p2SlpLinks: number;
  p2Seats: { assigned: number; failed: string[] };
  voucherReset: boolean;
  /** LJ wave persona keys written by this run (README 6.6 of the LJ review). */
  ljPersonas: string[];
}

/**
 * LJ wave personas (manifest.ljPersonas, README 6.6): extra learners inside an
 * existing persona family. Each gets a sign-in learner user, a primary-parent
 * link to that family's guardian, the family's plan, its IEP profile and its
 * interests. Only the enrolled grade is written: the functional level must
 * come from the learner's own discovery.
 */
function ljLearnerRows(manifest: StagingPersonasManifest) {
  return Object.values(manifest.ljPersonas ?? {}).map((p) => ({
    spec: p.learner,
    tenantId: p.tenantId,
    parentId: p.guardianUserId,
    schoolId: null as string | null,
    user: {
      id: p.learner.userId, tenantId: p.tenantId, email: p.learner.email ?? null, name: p.learner.displayName,
      role: "LEARNER", schoolId: null as string | null, signsIn: true,
    },
  }));
}

async function seedLjPersonaExtras(tx: any, manifest: StagingPersonasManifest) {
  for (const l of ljLearnerRows(manifest)) {
    if (l.spec.iep?.active) {
      await tx.execute(sql`INSERT INTO iep_profiles (id, learner_id, accommodations, grade_level, lifecycle_state, source)
        VALUES (${stableId("iep_profiles", l.spec.learnerId)}::uuid, ${l.spec.learnerId}::uuid, ${JSON.stringify(l.spec.iep.accommodations ?? [])}::jsonb,
          ${gradeOf(l.spec.enrolledGrade)}, 'finalised', 'staging_persona')
        ON CONFLICT (id) DO UPDATE SET accommodations = EXCLUDED.accommodations, lifecycle_state = 'finalised', updated_at = now()`);
    }
    for (const slug of l.spec.interests ?? []) {
      await tx.execute(sql`INSERT INTO learner_interest_signals (id, tenant_id, learner_id, slug, source, polarity, confidence, recorded_by)
        VALUES (${stableId("learner_interest_signals", l.spec.learnerId, slug)}::uuid, ${l.tenantId}::uuid, ${l.spec.learnerId}::uuid, ${slug},
          'caregiver_intake', 1, 1, ${l.parentId}::uuid)
        ON CONFLICT (id) DO NOTHING`);
    }
  }
}

/** The persona tenants, users and learners the seed will write, without touching the database. */
export function planPersonaSeed(manifest: StagingPersonasManifest) {
  const { P1, P2, P3, P5 } = manifest.personas;
  const p2Lj = manifest.learnerJourneyPersonas?.p2LjMotorAccess;
  const tenants = [
    { id: P1.tenantId, name: "P1 Family (Synthetic)", type: "B2C_FAMILY", persona: "P1", licensingTier: null },
    { id: P2.tenantId, name: "P2 District (Synthetic)", type: "B2B_DISTRICT", persona: "P2", licensingTier: "B2B_SEAT_LICENSED" },
    { id: P3.sponsorTenantId, name: "P3 Foundation (Synthetic)", type: "B2B_FOUNDATION", persona: "P3", licensingTier: "B2B_SEAT_LICENSED" },
    { id: P3.familyTenantId, name: "P3 Sponsored Family (Synthetic)", type: "B2C_FAMILY", persona: "P3", licensingTier: null },
    { id: P5.tenantId, name: "P5 Leaving Family (Synthetic)", type: "B2C_FAMILY", persona: "P5", licensingTier: null },
    ...(p2Lj ? [{ id: p2Lj.tenantId, name: "LJ Persona 2 Family (Synthetic)", type: "B2C_FAMILY", persona: "p2LjMotorAccess", licensingTier: null }] : []),
  ];
  type U = { id: string; tenantId: string; email: string | null; name: string; role: string; schoolId: string | null; signsIn: boolean };
  const users: U[] = [
    { id: P1.guardian.userId, tenantId: P1.tenantId, email: P1.guardian.email, name: "P1 Guardian (Synthetic)", role: "PARENT", schoolId: null, signsIn: true },
    { id: P1.learner.userId, tenantId: P1.tenantId, email: P1.learner.email ?? null, name: P1.learner.displayName, role: "LEARNER", schoolId: null, signsIn: true },
    { id: P1.teacher.userId, tenantId: P1.tenantId, email: P1.teacher.email, name: "P1 Teacher (Synthetic)", role: "TEACHER", schoolId: null, signsIn: true },
    { id: P1.caregiver.userId, tenantId: P1.tenantId, email: P1.caregiver.email, name: "P1 Caregiver (Synthetic)", role: "CAREGIVER", schoolId: null, signsIn: true },
    ...Object.entries(P2.staff).map(([key, s]) => ({
      id: s.userId, tenantId: P2.tenantId, email: s.email, name: `P2 ${key} (Synthetic)`, role: String(s.role), schoolId: P2.schoolId, signsIn: true,
    })),
    { id: P2.districtGuardian.userId, tenantId: P2.tenantId, email: P2.districtGuardian.email, name: "P2 Guardian (Synthetic)", role: "PARENT", schoolId: P2.schoolId, signsIn: true },
    ...P2.classRoster.learners.flatMap((l, idx) => [
      { id: l.userId, tenantId: P2.tenantId, email: l.email ?? null, name: l.displayName, role: "LEARNER", schoolId: P2.schoolId, signsIn: true },
      // Roster provisioning gives each learner an email-less placeholder family (no parent on record).
      ...(idx + 1 === P2.districtGuardian.learnerIndex
        ? []
        : [{ id: l.placeholderFamilyId!, tenantId: P2.tenantId, email: null, name: `${l.displayName} Family`, role: "PARENT", schoolId: P2.schoolId, signsIn: false }]),
    ]),
    { id: P3.guardian.userId, tenantId: P3.familyTenantId, email: P3.guardian.email, name: "P3 Guardian (Synthetic)", role: "PARENT", schoolId: null, signsIn: true },
    { id: P3.learner.userId, tenantId: P3.familyTenantId, email: null, name: P3.learner.displayName, role: "LEARNER", schoolId: null, signsIn: false },
    { id: P3.sponsorAdmin.userId, tenantId: P3.sponsorTenantId, email: P3.sponsorAdmin.email, name: "P3 Sponsor Admin (Synthetic)", role: "FOUNDATION_ADMIN", schoolId: null, signsIn: true },
    { id: P5.guardian.userId, tenantId: P5.tenantId, email: P5.guardian.email, name: "P5 Guardian (Synthetic)", role: "PARENT", schoolId: null, signsIn: true },
    ...P5.learners.map((l) => ({ id: l.userId, tenantId: P5.tenantId, email: null, name: l.displayName, role: "LEARNER", schoolId: null, signsIn: false })),
    ...(p2Lj
      ? [
          { id: p2Lj.guardian.userId, tenantId: p2Lj.tenantId, email: p2Lj.guardian.email, name: "LJ P2 Guardian (Synthetic)", role: "PARENT", schoolId: null, signsIn: true },
          { id: p2Lj.learner.userId, tenantId: p2Lj.tenantId, email: p2Lj.learner.email ?? null, name: p2Lj.learner.displayName, role: "LEARNER", schoolId: null, signsIn: true },
          { id: p2Lj.caregiver.userId, tenantId: p2Lj.tenantId, email: p2Lj.caregiver.email, name: "LJ P2 Grandparent Caregiver (Synthetic)", role: "CAREGIVER", schoolId: null, signsIn: true },
          { id: p2Lj.speechTherapist.userId, tenantId: p2Lj.tenantId, email: p2Lj.speechTherapist.email, name: "LJ P2 Speech-Language Pathologist (Synthetic)", role: "THERAPIST", schoolId: null, signsIn: true },
        ]
      : []),
    ...ljLearnerRows(manifest).map((l) => l.user),
  ];
  type L = { spec: PersonaLearner; tenantId: string; parentId: string; schoolId: string | null };
  const learnerRows: L[] = [
    { spec: P1.learner, tenantId: P1.tenantId, parentId: P1.guardian.userId, schoolId: null },
    ...P2.classRoster.learners.map((l, idx) => ({
      spec: l,
      tenantId: P2.tenantId,
      parentId: idx + 1 === P2.districtGuardian.learnerIndex ? P2.districtGuardian.userId : l.placeholderFamilyId!,
      schoolId: P2.schoolId,
    })),
    { spec: P3.learner, tenantId: P3.familyTenantId, parentId: P3.guardian.userId, schoolId: null },
    ...P5.learners.map((l) => ({ spec: l, tenantId: P5.tenantId, parentId: P5.guardian.userId, schoolId: null })),
    ...(p2Lj ? [{ spec: p2Lj.learner as PersonaLearner, tenantId: p2Lj.tenantId, parentId: p2Lj.guardian.userId, schoolId: null }] : []),
    ...ljLearnerRows(manifest).map(({ spec, tenantId, parentId, schoolId }) => ({ spec, tenantId, parentId, schoolId })),
  ];
  return { tenants, users, learners: learnerRows };
}

async function refuseForeignRows(tx: any, plan: ReturnType<typeof planPersonaSeed>, personaTenants: string[]) {
  const tenantIds = plan.tenants.map((t) => t.id);
  const existing = rows(
    await tx.execute(sql`SELECT id, settings FROM tenants WHERE id::text IN (${sql.join(tenantIds.map((t) => sql`${t}`), sql`, `)})`),
  );
  for (const t of existing) {
    if ((t.settings ?? {}).syntheticPersona !== true) {
      throw new PersonaSeedRefused(`tenant ${t.id} exists and is not a synthetic persona tenant; refusing to overwrite it`);
    }
  }
  const userIds = plan.users.map((u) => u.id);
  const foreignUsers = rows(
    await tx.execute(sql`SELECT id FROM users WHERE id::text IN (${sql.join(userIds.map((u) => sql`${u}`), sql`, `)})
      AND (tenant_id IS NULL OR tenant_id::text NOT IN (${sql.join(personaTenants.map((t) => sql`${t}`), sql`, `)}))`),
  );
  if (foreignUsers.length > 0) {
    throw new PersonaSeedRefused(`user ${foreignUsers[0].id} exists outside the persona tenants; refusing to overwrite it`);
  }
}

export async function seedStagingPersonasPlatform(
  db: any,
  manifest: StagingPersonasManifest,
  opts: { password: string; env: Record<string, string | undefined>; now?: Date },
): Promise<PersonaSeedSummary> {
  assertPersonaSeedAllowed(opts.env);
  if (manifest.syntheticOnly !== true) throw new PersonaSeedRefused("manifest is not marked syntheticOnly");
  if (opts.password.length < 16) throw new PersonaSeedRefused("STAGING_PERSONA_PASSWORD must be at least 16 characters");
  const now = opts.now ?? new Date();
  const { P1, P2, P3, P4, P5 } = manifest.personas;
  const plan = planPersonaSeed(manifest);
  const personaTenants = manifest.syntheticTenants;
  const passwordHash = await argon2.hash(opts.password);

  return db.transaction(async (tx: any) => {
    await refuseForeignRows(tx, plan, personaTenants);

    // 1. Tenants, marked as synthetic personas (the S15 operator requires the mark).
    for (const t of plan.tenants) {
      const settings = JSON.stringify({ syntheticPersona: true, personaId: t.persona, seededBy: "staging-personas-seed" });
      await tx.execute(sql`INSERT INTO tenants (id, name, type, settings, licensing_tier, status)
        VALUES (${t.id}::uuid, ${t.name}, ${t.type}::tenant_type, ${settings}::jsonb, ${t.licensingTier}, 'active')
        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, type = EXCLUDED.type, settings = EXCLUDED.settings,
          licensing_tier = EXCLUDED.licensing_tier, status = 'active', suspended_at = NULL, suspension_reason = NULL, updated_at = now()`);
    }

    // 2. The P2 school.
    await tx.execute(sql`INSERT INTO schools (id, tenant_id, name, status) VALUES (${P2.schoolId}::uuid, ${P2.tenantId}::uuid, ${P2.schoolName}, 'active')
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, tenant_id = EXCLUDED.tenant_id, updated_at = now()`);

    // 3. Users. Only sign-in personas get a password; placeholder families get none.
    for (const u of plan.users) {
      const hash = u.signsIn && u.email ? passwordHash : null;
      await tx.execute(sql`INSERT INTO users (id, tenant_id, email, password_hash, name, role, email_verified, school_id, provisioned_by, must_change_password, deactivated_at)
        VALUES (${u.id}::uuid, ${u.tenantId}::uuid, ${u.email}, ${hash}, ${u.name}, ${u.role}::user_role, ${u.email !== null}, ${u.schoolId}, 'staging_persona', false, NULL)
        ON CONFLICT (id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, email = EXCLUDED.email, password_hash = EXCLUDED.password_hash,
          name = EXCLUDED.name, role = EXCLUDED.role, email_verified = EXCLUDED.email_verified, school_id = EXCLUDED.school_id,
          must_change_password = false, deactivated_at = NULL, mfa_locked_until = NULL, mfa_failed_attempts = 0, updated_at = now()`);
    }

    // 4. Learners, back in their own tenant at their enrolled grade.
    for (const l of plan.learners) {
      const grade = gradeOf(l.spec.enrolledGrade);
      const alignment = JSON.stringify(alignmentWithEnrolledGrade(null, grade));
      const level = l.spec.functioningLevel ?? "STANDARD";
      const mode = (l.spec as { communicationMode?: string }).communicationMode ?? (level === "NON_VERBAL" ? "aac_device" : "verbal");
      await tx.execute(sql`INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level, functioning_level, communication_mode, school_id, curriculum_alignment)
        VALUES (${l.spec.learnerId}::uuid, ${l.tenantId}::uuid, ${l.spec.userId}::uuid, ${l.parentId}::uuid, ${l.spec.displayName}, ${grade},
          ${level}::functioning_level, ${mode}, ${l.schoolId}, ${alignment}::jsonb)
        ON CONFLICT (id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, user_id = EXCLUDED.user_id, parent_id = EXCLUDED.parent_id,
          name = EXCLUDED.name, grade_level = EXCLUDED.grade_level, functioning_level = EXCLUDED.functioning_level,
          communication_mode = EXCLUDED.communication_mode, school_id = EXCLUDED.school_id,
          curriculum_alignment = EXCLUDED.curriculum_alignment, district_released_at = NULL, updated_at = now()`);
    }

    // 5. Primary-parent links for every learner with a real guardian.
    for (const l of plan.learners) {
      const guardian = plan.users.find((u) => u.id === l.parentId);
      if (!guardian?.email) continue;
      await tx.execute(sql`INSERT INTO learner_parents (id, tenant_id, learner_id, user_id, parent_email, is_primary, source, status, accepted_at)
        VALUES (${stableId("learner_parents", l.spec.learnerId, guardian.id)}::uuid, ${l.tenantId}::uuid, ${l.spec.learnerId}::uuid, ${guardian.id}::uuid,
          ${guardian.email}, true, 'primary_parent', 'ACTIVE', ${ts(now)}::timestamptz)
        ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE', is_primary = true, revoked_at = NULL, suspended_at = NULL, updated_at = now()`);
    }

    // 6. P1's caregiver and parent-invited teacher.
    await tx.execute(sql`INSERT INTO learner_caregivers (id, tenant_id, learner_id, caregiver_email, caregiver_user_id, invited_by, status, accepted_at)
      VALUES (${stableId("learner_caregivers", P1.learner.learnerId, P1.caregiver.userId)}::uuid, ${P1.tenantId}::uuid, ${P1.learner.learnerId}::uuid,
        ${P1.caregiver.email}, ${P1.caregiver.userId}::uuid, ${P1.guardian.userId}::uuid, 'ACCEPTED', ${ts(now)}::timestamptz)
      ON CONFLICT (id) DO UPDATE SET status = 'ACCEPTED', revoked_at = NULL, suspended_at = NULL, updated_at = now()`);
    await tx.execute(sql`INSERT INTO learner_teachers (id, tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, role, accepted_at)
      VALUES (${stableId("learner_teachers", P1.learner.learnerId, P1.teacher.userId)}::uuid, ${P1.tenantId}::uuid, ${P1.learner.learnerId}::uuid,
        ${P1.teacher.email}, ${P1.teacher.userId}::uuid, ${P1.guardian.userId}::uuid, 'ACCEPTED', 'teacher', ${ts(now)}::timestamptz)
      ON CONFLICT (id) DO UPDATE SET status = 'ACCEPTED', revoked_at = NULL, suspended_at = NULL, updated_at = now()`);

    // 7. P2: staff at the school, student-data consent, seat pool and contract.
    for (const s of Object.values(P2.staff)) {
      await tx.execute(sql`INSERT INTO staff_assignments (id, user_id, school_id, role_at_school)
        VALUES (${stableId("staff_assignments", s.userId, P2.schoolId)}::uuid, ${s.userId}::uuid, ${P2.schoolId}::uuid, ${String(s.role)})
        ON CONFLICT (id) DO UPDATE SET removed_at = NULL, role_at_school = EXCLUDED.role_at_school`);
    }
    await tx.execute(sql`INSERT INTO tenant_student_data_consent (tenant_id, basis, recorded_by_user_id, evidence_ref)
      VALUES (${P2.tenantId}::uuid, 'ferpa_school_official', ${P2.staff.districtAdmin.userId}::uuid, 'staging-persona-seed')
      ON CONFLICT (tenant_id) DO UPDATE SET basis = EXCLUDED.basis, revoked_at = NULL, revoked_by_user_id = NULL, updated_at = now()`);
    const contractStart = new Date("2026-08-01T00:00:00Z");
    for (const c of [
      { tenantId: P2.tenantId, contractId: P2.contractId, planId: "enterprise", seats: P2.seatsPurchased, org: "P2 District (Synthetic)" },
      { tenantId: P3.sponsorTenantId, contractId: P3.contractId, planId: "pro", seats: P3.seatPoolSize, org: "P3 Foundation (Synthetic)" },
    ]) {
      await tx.execute(sql`INSERT INTO seat_pools (id, tenant_id, plan_id, total, allocated, used, metadata)
        VALUES (${stableId("seat_pools", c.tenantId)}::uuid, ${c.tenantId}::uuid, ${c.planId}, ${c.seats}, 0, 0, '{}'::jsonb)
        ON CONFLICT (id) DO UPDATE SET plan_id = EXCLUDED.plan_id, total = EXCLUDED.total, metadata = '{}'::jsonb, updated_at = now()`);
      await tx.execute(sql`INSERT INTO enterprise_contracts (id, tenant_id, organization_name, pricing_model, seat_limit, status, starts_at)
        VALUES (${c.contractId}::uuid, ${c.tenantId}::uuid, ${c.org}, 'seat', ${c.seats}, 'active', ${ts(contractStart)}::timestamptz)
        ON CONFLICT (id) DO UPDATE SET seat_limit = EXCLUDED.seat_limit, status = 'active', ends_at = NULL, grace_ends_at = NULL, updated_at = now()`);
    }

    // 8. P2 class of 30: enrollments, then teacher links through the roster sync.
    const classLearnerIds = P2.classRoster.learners.map((l) => l.learnerId);
    await tx.execute(sql`INSERT INTO classrooms (id, school_id, tenant_id, name, grade_level, teacher_id, capacity)
      VALUES (${P2.classRoster.classId}::uuid, ${P2.schoolId}::uuid, ${P2.tenantId}::uuid, 'Synthetic Class 5A', '5', ${P2.classRoster.teacherId}::uuid, 35)
      ON CONFLICT (id) DO UPDATE SET teacher_id = EXCLUDED.teacher_id, school_id = EXCLUDED.school_id, tenant_id = EXCLUDED.tenant_id`);
    for (const learnerId of classLearnerIds) {
      await tx.execute(sql`INSERT INTO classroom_enrollments (id, classroom_id, learner_id)
        VALUES (${stableId("classroom_enrollments", P2.classRoster.classId, learnerId)}::uuid, ${P2.classRoster.classId}::uuid, ${learnerId}::uuid)
        ON CONFLICT DO NOTHING`);
    }
    await tx.execute(sql`UPDATE classroom_enrollments SET removed_at = NULL WHERE classroom_id = ${P2.classRoster.classId}::uuid`);
    const links = await syncClassroomTeacherLinks(tx, {
      tenantId: P2.tenantId,
      actorUserId: P2.staff.districtAdmin.userId,
      currentTeacherIds: [P2.classRoster.teacherId],
      currentLearnerIds: classLearnerIds,
      source: "district",
    });
    // The speech therapist's caseload (THERAPIST is not a roster teacher role, so the link is direct).
    const caseload = P2.classRoster.learners.filter((l) => l.slpCaseload);
    for (const l of caseload) {
      await tx.execute(sql`INSERT INTO learner_teachers (id, tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, role, source, accepted_at)
        VALUES (${stableId("learner_teachers", l.learnerId, P2.staff.speechTherapist.userId)}::uuid, ${P2.tenantId}::uuid, ${l.learnerId}::uuid,
          ${P2.staff.speechTherapist.email}, ${P2.staff.speechTherapist.userId}::uuid, ${P2.staff.districtAdmin.userId}::uuid, 'ACCEPTED', 'therapist', 'district', ${ts(now)}::timestamptz)
        ON CONFLICT (id) DO UPDATE SET status = 'ACCEPTED', revoked_at = NULL, suspended_at = NULL, updated_at = now()`);
    }

    // 9. P2 seats through the platform's own claim (idempotent per learner).
    const seatFailures: string[] = [];
    let seatsAssigned = 0;
    for (const l of P2.classRoster.learners) {
      const claim: any = await claimEnterpriseSeatForLearner(tx, {
        tenantId: P2.tenantId,
        learnerId: l.learnerId,
        schoolId: P2.schoolId,
        assignedBy: P2.staff.districtAdmin.userId,
        now,
      });
      if (claim.ok && !claim.skipped) seatsAssigned += 1;
      else seatFailures.push(`${l.learnerId}:${claim.ok ? "skipped" : claim.code}`);
    }

    // 10. Consumer plans: P1 on a Pro trial, both P5 children on Premium (S15 downgrades and cancels it).
    const p2Lj = manifest.learnerJourneyPersonas?.p2LjMotorAccess;
    const consumerPlans: Array<{ tenantId: string; ownerId: string; planId: PlanId; status: "TRIALING" | "ACTIVE"; learnerIds: string[] }> = [
      {
        tenantId: P1.tenantId, ownerId: P1.guardian.userId, planId: "pro", status: "TRIALING",
        learnerIds: [P1.learner.learnerId, ...ljLearnerRows(manifest).filter((l) => l.tenantId === P1.tenantId).map((l) => l.spec.learnerId)],
      },
      { tenantId: P5.tenantId, ownerId: P5.guardian.userId, planId: "premium", status: "ACTIVE", learnerIds: P5.learners.map((l) => l.learnerId) },
      ...(p2Lj ? [{ tenantId: p2Lj.tenantId, ownerId: p2Lj.guardian.userId, planId: "pro" as PlanId, status: "TRIALING" as const, learnerIds: [p2Lj.learner.learnerId] }] : []),
    ];
    const periodEnd = new Date(now.getTime() + 30 * 86_400_000);
    for (const p of consumerPlans) {
      const subscriptionId = stableId("subscriptions", p.tenantId);
      await tx.execute(sql`INSERT INTO subscriptions (id, tenant_id, user_id, plan, status, current_period_start, current_period_end, cancel_at_period_end, provider, trial_ends_at)
        VALUES (${subscriptionId}::uuid, ${p.tenantId}::uuid, ${p.ownerId}::uuid, ${p.planId}, ${p.status}::subscription_status, ${ts(now)}::timestamptz, ${ts(periodEnd)}::timestamptz, false, 'synthetic',
          ${ts(p.status === "TRIALING" ? periodEnd : null)}::timestamptz)
        ON CONFLICT (id) DO UPDATE SET plan = EXCLUDED.plan, status = EXCLUDED.status, current_period_start = EXCLUDED.current_period_start,
          current_period_end = EXCLUDED.current_period_end, cancel_at_period_end = false, canceled_at = NULL,
          trial_ends_at = EXCLUDED.trial_ends_at, updated_at = now()`);
      for (const learnerId of p.learnerIds) {
        await tx.execute(sql`INSERT INTO learner_plan_assignments (id, learner_id, account_owner_id, tenant_id, plan_id, plan_version, subscription_id, status,
            effective_at, current_period_start, current_period_end, cancel_at_period_end, sponsorship_type)
          VALUES (${stableId("learner_plan_assignments", learnerId)}::uuid, ${learnerId}::uuid, ${p.ownerId}::uuid, ${p.tenantId}::uuid, ${p.planId},
            ${PLAN_CATALOG[p.planId].version}, ${subscriptionId}::uuid, ${p.status === "TRIALING" ? "trialing" : "active"}, ${ts(now)}::timestamptz, ${ts(now)}::timestamptz, ${ts(periodEnd)}::timestamptz, false, 'consumer')
          ON CONFLICT (id) DO UPDATE SET plan_id = EXCLUDED.plan_id, plan_version = EXCLUDED.plan_version, status = EXCLUDED.status,
            current_period_start = EXCLUDED.current_period_start, current_period_end = EXCLUDED.current_period_end,
            cancel_at_period_end = false, grace_ends_at = NULL, updated_at = now()`);
      }
    }

    // 11. P3 voucher: issued exactly as billing-svc issues one, and unredeemed again on every re-seed.
    const voucherMeta = JSON.stringify({
      sponsorTenantId: P3.sponsorTenantId,
      sponsorName: "P3 Foundation (Synthetic)",
      tier: "pro",
      requireEligibilityAttestation: false,
      eligibilityPrompt: null,
      cohortName: "staging-persona",
      issuedBy: P3.sponsorAdmin.userId,
    });
    await tx.execute(sql`INSERT INTO billing_coupons (code, description, discount_pct, max_redemptions, redemptions, active, coupon_type, grants_tier,
        grants_plan, grants_seat_limit, assigned_email, max_redemptions_per_user, campaign)
      VALUES (${P3.voucherCode}, ${voucherMeta}, 100, 1, 0, true, 'SPONSOR_VOUCHER', 'SPONSOR', 'pro', 1, ${P3.guardian.email}, 1, ${P3.sponsorTenantId})
      ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description, redemptions = 0, active = true, expires_at = NULL,
        assigned_email = EXCLUDED.assigned_email, campaign = EXCLUDED.campaign`);
    await tx.execute(sql`DELETE FROM billing_coupon_redemptions WHERE code = ${P3.voucherCode}`);
    await tx.execute(sql`DELETE FROM learner_plan_assignments WHERE learner_id = ${P3.learner.learnerId}::uuid AND enterprise_contract_id = ${P3.contractId}::uuid`);
    await tx.execute(sql`DELETE FROM enterprise_seat_assignments WHERE learner_id = ${P3.learner.learnerId}::uuid AND contract_id = ${P3.contractId}::uuid`);

    // 12. IEPs. P1 (family, no school) uses the learner IEP profile; P4 (district school) the canonical plan.
    if (P1.learner.iep?.active) {
      await tx.execute(sql`INSERT INTO iep_profiles (id, learner_id, accommodations, grade_level, lifecycle_state, source)
        VALUES (${stableId("iep_profiles", P1.learner.learnerId)}::uuid, ${P1.learner.learnerId}::uuid, ${JSON.stringify(P1.learner.iep.accommodations ?? [])}::jsonb,
          ${gradeOf(P1.learner.enrolledGrade)}, 'finalised', 'staging_persona')
        ON CONFLICT (id) DO UPDATE SET accommodations = EXCLUDED.accommodations, lifecycle_state = 'finalised', updated_at = now()`);
    }
    if (P4.learner.iep?.active) {
      const planId = stableId("sped_iep_plans", P4.learner.learnerId);
      const versionId = stableId("sped_iep_versions", P4.learner.learnerId, "1");
      const accommodations = P4.learner.iep.accommodations ?? [];
      const contentHash = createHash("sha256").update(JSON.stringify({ accommodations })).digest("hex");
      await tx.execute(sql`INSERT INTO sped_iep_plans (id, tenant_id, district_id, school_id, learner_id, lifecycle_state, effective_start, source)
        VALUES (${planId}::uuid, ${P4.tenantId}::uuid, ${P4.tenantId}::uuid, ${P2.schoolId}::uuid, ${P4.learner.learnerId}::uuid, 'active', ${ts(now)}::timestamptz, 'staging_persona')
        ON CONFLICT (id) DO UPDATE SET lifecycle_state = 'active', updated_at = now()`);
      await tx.execute(sql`INSERT INTO sped_iep_versions (id, tenant_id, district_id, school_id, learner_id, plan_id, version_number, state, content_hash, reason, activated_at, effective_start, source)
        VALUES (${versionId}::uuid, ${P4.tenantId}::uuid, ${P4.tenantId}::uuid, ${P2.schoolId}::uuid, ${P4.learner.learnerId}::uuid, ${planId}::uuid, 1, 'active',
          ${contentHash}, 'staging persona seed', ${ts(now)}::timestamptz, ${ts(now)}::timestamptz, 'staging_persona')
        ON CONFLICT (id) DO UPDATE SET state = 'active', content_hash = EXCLUDED.content_hash, superseded_at = NULL, updated_at = now()`);
      await tx.execute(sql`UPDATE sped_iep_plans SET active_version_id = ${versionId}::uuid WHERE id = ${planId}::uuid`);
      for (const name of accommodations) {
        await tx.execute(sql`INSERT INTO sped_accommodations (id, tenant_id, district_id, school_id, learner_id, plan_id, version_id, name, description, source)
          VALUES (${stableId("sped_accommodations", versionId, name)}::uuid, ${P4.tenantId}::uuid, ${P4.tenantId}::uuid, ${P2.schoolId}::uuid,
            ${P4.learner.learnerId}::uuid, ${planId}::uuid, ${versionId}::uuid, ${name}, ${name.replace(/_/g, " ")}, 'staging_persona')
          ON CONFLICT (id) DO NOTHING`);
      }
    }

    // 13. P1 interests, as a caregiver-reported positive signal.
    for (const slug of P1.learner.interests ?? []) {
      await tx.execute(sql`INSERT INTO learner_interest_signals (id, tenant_id, learner_id, slug, source, polarity, confidence, recorded_by)
        VALUES (${stableId("learner_interest_signals", P1.learner.learnerId, slug)}::uuid, ${P1.tenantId}::uuid, ${P1.learner.learnerId}::uuid, ${slug},
          'caregiver_intake', 1, 1, ${P1.guardian.userId}::uuid)
        ON CONFLICT (id) DO NOTHING`);
    }

    // 14. LJ Persona 2 (B-01, B-02, B-13): a non-parent caregiver, a parent-invited SLP and an IEP
    // profile. Her intake answers are not seeded: the acceptance journeys enter them through the forms.
    if (p2Lj) {
      const learnerId = p2Lj.learner.learnerId;
      await tx.execute(sql`INSERT INTO learner_caregivers (id, tenant_id, learner_id, caregiver_email, caregiver_user_id, invited_by, relationship, status, accepted_at)
        VALUES (${stableId("learner_caregivers", learnerId, p2Lj.caregiver.userId)}::uuid, ${p2Lj.tenantId}::uuid, ${learnerId}::uuid,
          ${p2Lj.caregiver.email}, ${p2Lj.caregiver.userId}::uuid, ${p2Lj.guardian.userId}::uuid, ${p2Lj.caregiver.relationship}, 'ACCEPTED', ${ts(now)}::timestamptz)
        ON CONFLICT (id) DO UPDATE SET relationship = EXCLUDED.relationship, status = 'ACCEPTED', revoked_at = NULL, suspended_at = NULL, updated_at = now()`);
      await tx.execute(sql`INSERT INTO learner_therapists (id, tenant_id, learner_id, therapist_email, therapist_user_id, invited_by, specialty, status, accepted_at)
        VALUES (${stableId("learner_therapists", learnerId, p2Lj.speechTherapist.userId)}::uuid, ${p2Lj.tenantId}::uuid, ${learnerId}::uuid,
          ${p2Lj.speechTherapist.email}, ${p2Lj.speechTherapist.userId}::uuid, ${p2Lj.guardian.userId}::uuid, ${p2Lj.speechTherapist.specialty}, 'ACCEPTED', ${ts(now)}::timestamptz)
        ON CONFLICT (id) DO UPDATE SET specialty = EXCLUDED.specialty, status = 'ACCEPTED', revoked_at = NULL, suspended_at = NULL, updated_at = now()`);
      if (p2Lj.learner.iep?.active) {
        await tx.execute(sql`INSERT INTO iep_profiles (id, learner_id, accommodations, grade_level, lifecycle_state, source)
          VALUES (${stableId("iep_profiles", learnerId)}::uuid, ${learnerId}::uuid, ${JSON.stringify(p2Lj.learner.iep.accommodations ?? [])}::jsonb,
            ${gradeOf(p2Lj.learner.enrolledGrade)}, 'finalised', 'staging_persona')
          ON CONFLICT (id) DO UPDATE SET accommodations = EXCLUDED.accommodations, lifecycle_state = 'finalised', updated_at = now()`);
      }
    }
    // 15. LJ wave personas (ljPersonas, WS1): IEP profiles and interests.
    await seedLjPersonaExtras(tx, manifest);

    const enrolled = rows(
      await tx.execute(sql`SELECT count(*)::int AS n FROM classroom_enrollments WHERE classroom_id = ${P2.classRoster.classId}::uuid AND removed_at IS NULL`),
    )[0].n;
    return {
      tenants: plan.tenants.length,
      users: plan.users.length,
      learners: plan.learners.length,
      p2Enrolled: enrolled,
      p2TeacherLinks: { added: links.added, reactivated: links.reactivated, rejected: links.rejected.length },
      p2SlpLinks: caseload.length,
      p2Seats: { assigned: seatsAssigned, failed: seatFailures },
      voucherReset: true,
      ljPersonas: p2Lj ? ["p2LjMotorAccess"] : [],
    };
  });
}
