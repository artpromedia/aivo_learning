/**
 * Repeatable completeness audit tenant seed (Stage 0 — release/completeness).
 *
 * Materializes the isolated audit tenant defined in
 * src/completeness-audit-fixture.ts without touching the shared staging CI
 * roster (scripts/ops/staging-fixture-controller.mts).
 *
 * Usage:
 *   DATABASE_URL=postgresql://... \
 *   AIVO_TEST_PASSWORD=... \
 *   AIVO_TEST_PIN=... \
 *   [CLERK_TEST_SECRET_KEY=sk_test_... CLERK_ISSUER=https://...] \
 *   pnpm --filter @aivo/db run db:seed:completeness
 *
 * Security invariants:
 *   - Refuses to execute against any production-looking database or Clerk live key.
 *   - Never prints passwords, PINs, Clerk keys, or tokens.
 *   - Fully idempotent / re-runnable.
 */
import argon2 from "argon2";
import { sql } from "drizzle-orm";
import { createDb } from "./index.js";
import {
  tenants,
  schools,
  users,
  learners,
  learnerProfiles,
  learnerPinCredentials,
  learnerParents,
  learnerCaregivers,
  learnerTherapists,
  learnerTeachers,
  verifiedParentMemberships,
  classrooms,
  classroomEnrollments,
  staffAssignments,
  schoolAdminAssignments,
  subscriptions,
  identityLinks,
  userContactMethods,
} from "./schema/index.js";
import {
  AUDIT_CLASSROOMS,
  AUDIT_IDS,
  AUDIT_LEARNERS,
  AUDIT_SCHOOLS,
  AUDIT_TENANTS,
  AUDIT_UNENTITLED_ROLES,
  AUDIT_USERS,
  type AuditUser,
} from "./completeness-audit-fixture.js";

const WORKFORCE_DEFAULT_PERMISSIONS: Record<NonNullable<AuditUser["workforceRole"]>, string[]> = {
  sys: ["staff.view", "roles.view", "assignments.view", "auditEvents.view", "settings.view", "health.view"],
  sales: ["districts.view", "schools.view", "licenses.view", "contracts.view", "trials.view", "reports.view"],
  marketing: ["consentContacts.view", "progress.view", "reports.view"],
  support: ["supportCases.view", "districts.view", "schools.view", "familyAccounts.view", "users.view", "learners.view"],
  finance: ["districts.view", "licenses.view", "contracts.view", "subscriptions.view", "invoices.view", "payments.view"],
  audit: ["staff.view", "roles.view", "assignments.view", "auditEvents.view", "reviews.view", "reports.view"],
  ops: ["districts.view", "schools.view", "health.view", "featureFlags.view", "integrations.view", "content.view"],
  privacy: ["privacyCases.view", "retention.view", "deletionRequests.view", "districts.view", "users.view"],
};

function assertNotProduction(databaseUrl: string, clerkSecret?: string, clerkIssuer?: string) {
  const lowerDb = databaseUrl.toLowerCase();
  if (
    lowerDb.includes("prod.aivolearning") ||
    lowerDb.includes("aivo_prod") ||
    lowerDb.includes("production")
  ) {
    throw new Error("Refusing to seed a production database URL.");
  }
  if (clerkSecret && clerkSecret.startsWith("sk_live_")) {
    throw new Error("Refusing to run with a live Clerk secret key (sk_live_*).");
  }
  if (clerkIssuer && /(^https?:\/\/)?clerk\.aivolearning\.com(\/|$)/i.test(clerkIssuer)) {
    throw new Error("Refusing to run against production Clerk issuer.");
  }
}

interface ClerkUserSummary {
  id: string;
  email_addresses?: Array<{ id: string; email_address: string }>;
}

async function ensureClerkUser(
  clerkSecret: string,
  user: AuditUser,
  password: string,
): Promise<{ clerkUserId: string; emailIdentifierId: string | null; created: boolean }> {
  const headers = {
    Authorization: `Bearer ${clerkSecret}`,
    "Content-Type": "application/json",
    "User-Agent": "aivo-completeness-seed",
  };
  const lookupUrl = `https://api.clerk.com/v1/users?email_address=${encodeURIComponent(user.email)}`;
  const lookupRes = await fetch(lookupUrl, { headers });
  if (!lookupRes.ok) {
    throw new Error(`Clerk lookup failed for ${user.email}: HTTP ${lookupRes.status}`);
  }
  const existing = (await lookupRes.json()) as ClerkUserSummary[];
  const found = existing.find((candidate) =>
    candidate.email_addresses?.some(
      (e) => e.email_address.toLowerCase() === user.email.toLowerCase(),
    ),
  );
  if (found) {
    // Ensure password and external_id are synced to the test password and AIVO UUID
    const patchRes = await fetch(`https://api.clerk.com/v1/users/${found.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        external_id: user.id,
        password,
        skip_password_checks: true,
      }),
    });
    if (!patchRes.ok) {
      throw new Error(`Clerk update failed for ${user.email}: HTTP ${patchRes.status}`);
    }
    const emailRow = found.email_addresses?.find(
      (e) => e.email_address.toLowerCase() === user.email.toLowerCase(),
    );
    return { clerkUserId: found.id, emailIdentifierId: emailRow?.id ?? null, created: false };
  }

  const [firstName, ...rest] = user.name.split(" ");
  const lastName = rest.join(" ") || "Audit";
  const createRes = await fetch("https://api.clerk.com/v1/users", {
    method: "POST",
    headers,
    body: JSON.stringify({
      email_address: [user.email],
      first_name: firstName,
      last_name: lastName,
      password,
      external_id: user.id,
      skip_password_checks: true,
      skip_password_requirement: false,
    }),
  });
  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => "");
    throw new Error(
      `Clerk create failed for ${user.email}: HTTP ${createRes.status} (${errText.slice(0, 160)})`,
    );
  }
  const created = (await createRes.json()) as ClerkUserSummary;
  const emailRow = created.email_addresses?.find(
    (e) => e.email_address.toLowerCase() === user.email.toLowerCase(),
  );
  return { clerkUserId: created.id, emailIdentifierId: emailRow?.id ?? null, created: true };
}

async function seedCompletenessAudit() {
  const databaseUrl = process.env.DATABASE_URL ?? process.env.DATABASE_URL_TEST;
  const testPassword = process.env.AIVO_TEST_PASSWORD;
  const testPin = process.env.AIVO_TEST_PIN;
  const clerkSecret = process.env.CLERK_TEST_SECRET_KEY ?? process.env.CLERK_SECRET_KEY;
  const clerkIssuer = process.env.CLERK_ISSUER;
  const workforceIssuer =
    process.env.PLATFORM_SSO_ISSUER?.startsWith("https://")
      ? process.env.PLATFORM_SSO_ISSUER
      : "https://workforce.unconfigured.aivo.invalid";

  if (!databaseUrl) {
    console.error("[seed:completeness] DATABASE_URL (or DATABASE_URL_TEST) is required.");
    process.exit(1);
  }
  if (!testPassword || testPassword.length < 8) {
    console.error("[seed:completeness] AIVO_TEST_PASSWORD (>= 8 chars) is required.");
    process.exit(1);
  }
  if (!testPin || !/^\d{4,6}$/.test(testPin)) {
    console.error("[seed:completeness] AIVO_TEST_PIN (4–6 digits) is required.");
    process.exit(1);
  }
  assertNotProduction(databaseUrl, clerkSecret, clerkIssuer);

  const db = createDb(databaseUrl);
  const passwordHash = await argon2.hash(testPassword);
  const pinHash = await argon2.hash(testPin, { type: argon2.argon2id });
  const now = new Date();
  const periodEnd = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  await db.transaction(async (tx: any) => {
    // 1. Tenants
    for (const t of Object.values(AUDIT_TENANTS)) {
      await tx
        .insert(tenants)
        .values({
          id: t.id,
          name: t.name,
          type: t.type,
          licensingTier: t.licensingTier,
          seatLimit: t.seatLimit,
          authProvider: t.authProvider,
          status: "active",
        } as any)
        .onConflictDoUpdate({
          target: tenants.id,
          set: {
            name: t.name,
            authProvider: t.authProvider,
            status: "active",
            updatedAt: now,
          } as any,
        });
    }

    // 2. Schools
    for (const s of Object.values(AUDIT_SCHOOLS)) {
      await tx
        .insert(schools)
        .values({
          id: s.id,
          tenantId: s.tenantId,
          name: s.name,
          city: s.city,
          state: s.state,
          zip: s.zip,
          principalName: s.principalName,
          principalEmail: s.principalEmail,
          status: "active",
        } as any)
        .onConflictDoNothing({ target: schools.id });
    }

    // 3. Users (all non-staff + 8 staff roles)
    for (const u of Object.values(AUDIT_USERS)) {
      await tx
        .insert(users)
        .values({
          id: u.id,
          tenantId: u.tenantId,
          email: u.email,
          name: u.name,
          role: u.role,
          schoolId: u.schoolId,
          passwordHash,
          emailVerified: true,
        } as any)
        .onConflictDoUpdate({
          target: users.id,
          set: {
            email: u.email,
            passwordHash,
            emailVerified: true,
            deactivatedAt: null,
            updatedAt: now,
          } as any,
        });
    }

    // 4. School admin durable assignment + teacher staff assignment
    await tx.execute(sql`
      INSERT INTO school_admin_assignments (tenant_id, user_id, school_id, role, assigned_by)
      SELECT ${AUDIT_TENANTS.district.id}::uuid, ${AUDIT_USERS.schoolAdmin.id}::uuid,
             ${AUDIT_SCHOOLS.cascadeElementary.id}::uuid, 'SCHOOL_ADMIN', ${AUDIT_USERS.districtAdmin.id}::uuid
      WHERE NOT EXISTS (
        SELECT 1 FROM school_admin_assignments
        WHERE user_id = ${AUDIT_USERS.schoolAdmin.id}::uuid
          AND school_id = ${AUDIT_SCHOOLS.cascadeElementary.id}::uuid
          AND removed_at IS NULL
      )
    `);

    await tx
      .insert(staffAssignments)
      .values({
        userId: AUDIT_USERS.teacher.id,
        schoolId: AUDIT_SCHOOLS.cascadeElementary.id,
        roleAtSchool: "TEACHER",
      } as any)
      .onConflictDoNothing();

    // 5. Classroom
    const cls = AUDIT_CLASSROOMS.grade2Discovery;
    await tx
      .insert(classrooms)
      .values({
        id: cls.id,
        tenantId: cls.tenantId,
        schoolId: cls.schoolId,
        name: cls.name,
        gradeLevel: cls.gradeLevel,
        subject: cls.subject,
        teacherId: AUDIT_USERS.teacher.id,
        capacity: cls.capacity,
      } as any)
      .onConflictDoNothing({ target: classrooms.id });

    // 6. Active family Premium subscription (supports 2 learners + care team)
    await tx
      .insert(subscriptions)
      .values({
        id: AUDIT_IDS.familySubscription,
        tenantId: AUDIT_TENANTS.family.id,
        userId: AUDIT_USERS.parent.id,
        plan: "premium",
        status: "ACTIVE",
        stripeStatus: "active",
        paymentStatus: "paid",
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      } as any)
      .onConflictDoNothing({ target: subscriptions.id });

    // 7. Two learners (K-5 + 9-12), PIN credentials, profiles, and care-team links
    for (const learner of Object.values(AUDIT_LEARNERS)) {
      await tx
        .insert(learners)
        .values({
          id: learner.id,
          tenantId: learner.tenantId,
          userId: learner.userId,
          parentId: learner.parentId,
          schoolId: learner.schoolId,
          name: learner.name,
          dateOfBirth: learner.dateOfBirth,
          gradeLevel: learner.gradeLevel,
          gradeSource: "parent_selected",
          schoolingMode: learner.schoolingMode,
          country: learner.country,
          region: learner.region,
          zipCode: learner.zipCode,
        } as any)
        .onConflictDoNothing({ target: learners.id });

      await tx
        .insert(learnerPinCredentials)
        .values({
          learnerUserId: learner.userId,
          pinHash,
          pinSetAt: now,
          failedAttempts: 0,
          failedLastAt: null,
          lockedUntil: null,
          updatedAt: now,
        } as any)
        .onConflictDoUpdate({
          target: learnerPinCredentials.learnerUserId,
          set: {
            pinHash,
            pinSetAt: now,
            failedAttempts: 0,
            failedLastAt: null,
            lockedUntil: null,
            updatedAt: now,
          } as any,
        });

      await tx.execute(sql`
        INSERT INTO learner_profiles (tenant_id, learner_id)
        SELECT ${learner.tenantId}::uuid, ${learner.id}::uuid
        WHERE NOT EXISTS (SELECT 1 FROM learner_profiles WHERE learner_id = ${learner.id}::uuid)
      `);

      // Primary parent in learner_parents + verified_parent_memberships
      await tx
        .insert(learnerParents)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          userId: AUDIT_USERS.parent.id,
          parentEmail: AUDIT_USERS.parent.email,
          isPrimary: true,
          source: "primary_parent",
          status: "ACTIVE",
          acceptedAt: now,
          countsTowardPlan: true,
          planIdAtCreation: "premium",
        } as any)
        .onConflictDoNothing();

      await tx
        .insert(verifiedParentMemberships)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          userId: AUDIT_USERS.parent.id,
          source: "family",
          authorityBasis: "family_onboarding",
          status: "active",
          verifiedAt: now,
          grantedBy: AUDIT_USERS.parent.id,
        } as any)
        .onConflictDoNothing();

      // Second parent (co-parent) in learner_parents + verified_parent_memberships
      await tx
        .insert(learnerParents)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          userId: AUDIT_USERS.secondParent.id,
          parentEmail: AUDIT_USERS.secondParent.email,
          isPrimary: false,
          source: "family_invitation",
          status: "ACTIVE",
          invitedBy: AUDIT_USERS.parent.id,
          acceptedAt: now,
          countsTowardPlan: true,
          planIdAtCreation: "premium",
        } as any)
        .onConflictDoNothing();

      await tx
        .insert(verifiedParentMemberships)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          userId: AUDIT_USERS.secondParent.id,
          source: "family",
          authorityBasis: "verified_parent_promotion",
          status: "active",
          verifiedAt: now,
          grantedBy: AUDIT_USERS.parent.id,
        } as any)
        .onConflictDoNothing();

      // Caregiver
      await tx
        .insert(learnerCaregivers)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          caregiverEmail: AUDIT_USERS.caregiver.email,
          caregiverUserId: AUDIT_USERS.caregiver.id,
          invitedBy: AUDIT_USERS.parent.id,
          relationship: "grandparent",
          status: "ACTIVE",
          acceptedAt: now,
          source: "parent_invited",
          countsTowardPlan: true,
          planIdAtCreation: "premium",
        } as any)
        .onConflictDoNothing();

      // Therapist (no unique constraint on learner_therapists — guard via WHERE NOT EXISTS)
      await tx.execute(sql`
        INSERT INTO learner_therapists (
          tenant_id, learner_id, therapist_email, therapist_user_id,
          invited_by, specialty, credentials, status, accepted_at, source, counts_toward_plan, plan_id_at_creation
        )
        SELECT
          ${learner.tenantId}::uuid, ${learner.id}::uuid, ${AUDIT_USERS.therapist.email},
          ${AUDIT_USERS.therapist.id}::uuid, ${AUDIT_USERS.parent.id}::uuid,
          'speech_language', 'CCC-SLP', 'ACTIVE', now(), 'parent_invited', true, 'premium'
        WHERE NOT EXISTS (
          SELECT 1 FROM learner_therapists
          WHERE learner_id = ${learner.id}::uuid
            AND therapist_user_id = ${AUDIT_USERS.therapist.id}::uuid
            AND status = 'ACTIVE'
        )
      `);
    }

    // 8. Teacher linked to elementary learner + classroom enrollment
    await tx
      .insert(classroomEnrollments)
      .values({
        classroomId: cls.id,
        learnerId: AUDIT_LEARNERS.elementary.id,
      } as any)
      .onConflictDoNothing();

    await tx
      .insert(learnerTeachers)
      .values({
        tenantId: AUDIT_TENANTS.family.id,
        learnerId: AUDIT_LEARNERS.elementary.id,
        teacherEmail: AUDIT_USERS.teacher.email,
        teacherUserId: AUDIT_USERS.teacher.id,
        invitedBy: AUDIT_USERS.parent.id,
        status: "ACTIVE",
        role: "teacher",
        source: "district",
        classroomId: cls.id,
        acceptedAt: now,
        countsTowardPlan: false,
      } as any)
      .onConflictDoNothing();

    // 9. Eight workforce staff identities & assignments (SSO remains gated on real IdP)
    const allAuditUsers: readonly AuditUser[] = Object.values(AUDIT_USERS);
    for (const u of allAuditUsers) {
      if (!u.workforceRole) continue;
      const subject = `cmp-workforce-${u.workforceRole}`;
      await tx.execute(sql`
        INSERT INTO workforce_identities (staff_id, issuer, subject, verified_at)
        VALUES (${u.id}::uuid, ${workforceIssuer}, ${subject}, now())
        ON CONFLICT (staff_id) DO NOTHING
      `);
      const permsCsv = WORKFORCE_DEFAULT_PERMISSIONS[u.workforceRole].join(",");
      await tx.execute(sql`
        INSERT INTO workforce_assignments (staff_id, role_id, kind, scope_keys, permissions, starts_at)
        SELECT ${u.id}::uuid, ${u.workforceRole}, 'permanent', ARRAY['global:read']::text[],
               string_to_array(${permsCsv}, ','), now()
        WHERE NOT EXISTS (
          SELECT 1 FROM workforce_assignments
          WHERE staff_id = ${u.id}::uuid AND role_id = ${u.workforceRole} AND revoked_at IS NULL
        )
      `);
    }
  });

  // 10. Optional Clerk test-instance synchronization & identity_links
  const allAuditUsers: readonly AuditUser[] = Object.values(AUDIT_USERS);
  let clerkLinked = 0;
  let clerkCreated = 0;
  if (clerkSecret && clerkIssuer) {
    const cleanIssuer = clerkIssuer.replace(/\/$/, "");
    for (const u of allAuditUsers) {
      if (!u.clerkManaged) continue;
      const synced = await ensureClerkUser(clerkSecret, u, testPassword);
      if (synced.created) clerkCreated += 1;
      await db
        .insert(identityLinks)
        .values({
          userId: u.id,
          tenantId: u.tenantId,
          provider: "clerk",
          issuer: cleanIssuer,
          externalId: synced.clerkUserId,
          status: "active",
          migrationSource: "manual",
          email: u.email,
          emailVerified: true,
          displayName: u.name,
        } as any)
        .onConflictDoUpdate({
          target: [identityLinks.userId, identityLinks.provider],
          set: {
            issuer: cleanIssuer,
            externalId: synced.clerkUserId,
            status: "active",
            email: u.email,
            emailVerified: true,
            updatedAt: now,
          } as any,
        });

      await db
        .insert(userContactMethods)
        .values({
          userId: u.id,
          type: "email",
          valueNormalized: u.email.toLowerCase(),
          verifiedAt: now,
          isPrimary: true,
          clerkIdentifierId: synced.emailIdentifierId,
          source: "clerk",
        } as any)
        .onConflictDoNothing();
      clerkLinked += 1;
    }
  }

  // 11. Optional apps/web DB mirror (for /api/auth/learner-profiles device pairing
  //     and /signin/learner chooser when apps/web uses a separate Postgres DB).
  const webDbUrl = process.env.WEB_DATABASE_URL;
  let webLearnersMirrored = 0;
  if (webDbUrl) {
    assertNotProduction(webDbUrl);
    const webDb = createDb(webDbUrl);
    const hasLearnersTable = await webDb.execute(
      sql`SELECT to_regclass('public.learners') AS reg`,
    );
    const regRow = Array.isArray(hasLearnersTable) ? hasLearnersTable[0] : (hasLearnersTable as any).rows?.[0];
    if (regRow?.reg) {
      await webDb.execute(sql`
        INSERT INTO tenants (id, name, type, plan)
        VALUES (${AUDIT_TENANTS.family.id}, ${AUDIT_TENANTS.family.name}, 'family', 'premium')
        ON CONFLICT (id) DO NOTHING
      `);
      for (const learner of Object.values(AUDIT_LEARNERS)) {
        const [firstName, ...rest] = learner.name.split(" ");
        const lastName = rest.join(" ") || "Rivera";
        const guardianCsv = `${AUDIT_USERS.parent.id},${AUDIT_USERS.secondParent.id}`;
        await webDb.execute(sql`
          INSERT INTO learners (
            id, tenant_id, first_name, last_name, grade, guardian_ids,
            stage_pin_set_at, date_of_birth, grade_source, schooling_mode, postal_code, country
          )
          VALUES (
            ${learner.id}, ${learner.tenantId}, ${firstName}, ${lastName}, ${learner.gradeLevel},
            string_to_array(${guardianCsv}, ','), now(), ${learner.dateOfBirth}::date,
            'parent_selected', ${learner.schoolingMode}, ${learner.zipCode}, ${learner.country}
          )
          ON CONFLICT (id) DO UPDATE SET
            guardian_ids = EXCLUDED.guardian_ids,
            stage_pin_set_at = COALESCE(learners.stage_pin_set_at, now())
        `);
        webLearnersMirrored += 1;
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        seeded: true,
        tenants: Object.keys(AUDIT_TENANTS).length,
        schools: Object.keys(AUDIT_SCHOOLS).length,
        classrooms: Object.keys(AUDIT_CLASSROOMS).length,
        users: Object.keys(AUDIT_USERS).length,
        learners: Object.keys(AUDIT_LEARNERS).length,
        workforceStaffRoles: allAuditUsers.filter((u) => u.workforceRole).length,
        unentitledRolesRecorded: Object.keys(AUDIT_UNENTITLED_ROLES),
        clerkSynced: Boolean(clerkSecret && clerkIssuer),
        clerkLinked,
        clerkCreated,
        webLearnersMirrored,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

seedCompletenessAudit().catch((err) => {
  console.error("[seed:completeness] failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
