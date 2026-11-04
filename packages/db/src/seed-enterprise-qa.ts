/**
 * §22 enterprise QA seed — the exact local/staging fixture the spec calls for.
 *
 *   - 1 platform admin
 *   - 1 parent with 3 learners (B2C family)
 *   - 1 district + 2 schools
 *   - 5 SPED teachers, 4 learners each (a 20-learner roster)
 *   - 1 nonprofit sponsor org (+ nonprofit admin)
 *   - an active pilot, an active subscription, and an EXPIRING pilot
 *   - pending invitations (district admin + teacher)
 *   - a FAILED email event (durable outbox)
 *   - curriculum mappings at every granularity (country, state, city, ZIP,
 *     district, school)
 *
 * Idempotent: bails if the sentinel curriculum jurisdiction already exists, so
 * it is safe to re-run. Run with:
 *   DATABASE_URL=... pnpm --filter @aivo/db run db:seed:enterprise
 *
 * Passwords are a sha256 of the QA password to match the legacy demo seeds;
 * real login flows go through identity-svc. SEC-3 (red team 2026-11-04): the
 * QA password is generated per run and printed (AIVO_QA_PASSWORD pins it), and
 * the seed refuses to run outside an explicitly local environment
 * (demo-seed-guard.ts).
 */
import { createDb } from "./index.js";
import {
  tenants,
  users,
  learners,
  schools,
  staffAssignments,
  learnerTeachers,
  districtAdminInvites,
  subscriptions,
  seatPools,
  emailOutbox,
  curriculumJurisdictions,
  tenantMemberships,
} from "./schema/index.js";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import { assertDemoSeedEnvironment, demoSecret, generateDemoPassword } from "./demo-seed-guard.js";

const SENTINEL_JURISDICTION = "qa-us-default";
let QA_PASSWORD_HASH = "";
const hashToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");
const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000);

async function seedEnterpriseQa() {
  assertDemoSeedEnvironment("db:seed:enterprise");
  const qaPassword = demoSecret("AIVO_QA_PASSWORD", generateDemoPassword);
  QA_PASSWORD_HASH = crypto.createHash("sha256").update(qaPassword).digest("hex");
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[seed:enterprise] DATABASE_URL not set");
    process.exit(1);
  }
  const db = createDb(url);

  const existing = await db
    .select({ id: curriculumJurisdictions.id })
    .from(curriculumJurisdictions)
    .where(eq(curriculumJurisdictions.id, SENTINEL_JURISDICTION))
    .limit(1);
  if (existing.length > 0) {
    console.log("[seed:enterprise] already seeded (sentinel jurisdiction present) — skipping.");
    process.exit(0);
  }

  const out: Record<string, unknown> = {};

  // ── 1) Platform admin (own platform tenant) ────────────────────────────────
  const [platformTenant] = await db
    .insert(tenants)
    .values({ name: "AIVO Platform (QA)", type: "B2B_DISTRICT", settings: { qaSeed: true } } as any)
    .returning();
  const [platformAdmin] = await db
    .insert(users)
    .values({
      tenantId: platformTenant.id,
      email: "qa-platform-admin@aivo.dev",
      passwordHash: QA_PASSWORD_HASH,
      name: "QA Platform Admin",
      role: "PLATFORM_ADMIN",
      emailVerified: true,
    } as any)
    .returning();
  out.platformAdmin = platformAdmin.email;

  // ── 2) Parent with 3 learners (B2C family) ──────────────────────────────────
  const [family] = await db
    .insert(tenants)
    .values({ name: "QA Family (§22)", type: "B2C_FAMILY", licensingTier: "B2C_PARENT_PAY", settings: { qaSeed: true } } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: family.id, email: "qa-parent@aivo.dev", passwordHash: QA_PASSWORD_HASH, name: "Pat Parent", role: "PARENT", emailVerified: true } as any)
    .returning();
  for (const childName of ["Mia QA", "Leo QA", "Ava QA"]) {
    const [lu] = await db
      .insert(users)
      .values({ tenantId: family.id, name: childName, role: "LEARNER" } as any)
      .returning();
    await db.insert(learners).values({ tenantId: family.id, userId: lu.id, parentId: parent.id, name: childName } as any);
  }
  // Active subscription for the family.
  await db.insert(subscriptions).values({
    tenantId: family.id,
    userId: parent.id,
    plan: "premium",
    status: "ACTIVE",
    paymentStatus: "paid",
    currentPeriodEnd: daysFromNow(365),
  } as any);

  // ── 3) District + 2 schools + seat pool ─────────────────────────────────────
  const [district] = await db
    .insert(tenants)
    .values({ name: "QA District (§22)", type: "B2B_DISTRICT", licensingTier: "B2B_SEAT_LICENSED", seatLimit: 50, settings: { qaSeed: true } } as any)
    .returning();
  const [districtAdmin] = await db
    .insert(users)
    .values({ tenantId: district.id, email: "qa-district-admin@aivo.dev", passwordHash: QA_PASSWORD_HASH, name: "Dana District", role: "DISTRICT_ADMIN", emailVerified: true } as any)
    .returning();
  const schoolRows = await db
    .insert(schools)
    .values([
      { tenantId: district.id, name: "QA North High", city: "Riverside", state: "CA", zip: "92501", status: "active" },
      { tenantId: district.id, name: "QA West Elementary", city: "Riverside", state: "CA", zip: "92503", status: "active" },
    ] as any)
    .returning();
  await db.insert(subscriptions).values({
    tenantId: district.id,
    userId: districtAdmin.id,
    plan: "enterprise",
    status: "ACTIVE",
    paymentStatus: "paid",
    currentPeriodEnd: daysFromNow(365),
  } as any);
  await db.insert(seatPools).values({ tenantId: district.id, planId: "enterprise", total: 50, allocated: 24, used: 20 } as any);

  // ── 4) 5 SPED teachers, 4 learners each (20-learner roster) ─────────────────
  let teacherCount = 0;
  for (let t = 0; t < 5; t++) {
    const school = schoolRows[t % schoolRows.length];
    const tEmail = `qa-sped-teacher-${t + 1}@aivo.dev`;
    const [teacher] = await db
      .insert(users)
      .values({
        tenantId: district.id,
        email: tEmail,
        passwordHash: QA_PASSWORD_HASH,
        name: `SPED Teacher ${t + 1}`,
        role: "SPED_LEAD",
        schoolId: school.id,
        emailVerified: true,
      } as any)
      .returning();
    await db.insert(staffAssignments).values({ userId: teacher.id, schoolId: school.id, roleAtSchool: "sped_lead" } as any);
    // A guardian to own this teacher's 4 learners (learners.parent_id is NOT NULL).
    const [guardian] = await db
      .insert(users)
      .values({ tenantId: district.id, email: `qa-guardian-${t + 1}@aivo.dev`, passwordHash: QA_PASSWORD_HASH, name: `Guardian ${t + 1}`, role: "PARENT" } as any)
      .returning();
    for (let l = 0; l < 4; l++) {
      const name = `Roster Learner ${t + 1}-${l + 1}`;
      const [lu] = await db.insert(users).values({ tenantId: district.id, name, role: "LEARNER", schoolId: school.id } as any).returning();
      const [learner] = await db
        .insert(learners)
        .values({ tenantId: district.id, userId: lu.id, parentId: guardian.id, name } as any)
        .returning();
      // Caseload link (district-rostered, accepted).
      await db.insert(learnerTeachers).values({
        tenantId: district.id,
        learnerId: learner.id,
        teacherEmail: tEmail,
        teacherUserId: teacher.id,
        invitedBy: districtAdmin.id,
        status: "ACCEPTED",
        role: "teacher",
        source: "district",
        acceptedAt: new Date(),
      } as any);
    }
    teacherCount++;
  }
  out.spedTeachers = teacherCount;

  // ── 5) Nonprofit sponsor org + nonprofit admin ──────────────────────────────
  const [nonprofit] = await db
    .insert(tenants)
    .values({ name: "QA Nonprofit Sponsor (§22)", type: "B2B_NONPROFIT", licensingTier: "B2B_SEAT_LICENSED", seatLimit: 100, settings: { qaSeed: true, orgKind: "nonprofit" } } as any)
    .returning();
  await db
    .insert(users)
    .values({ tenantId: nonprofit.id, email: "qa-nonprofit-admin@aivo.dev", passwordHash: QA_PASSWORD_HASH, name: "Nadia Nonprofit", role: "NONPROFIT_ADMIN", emailVerified: true } as any);

  // Multi-workspace admin (DISTRICT-ADMIN multi-tenant switching): Dana District's
  // home tenant is "QA District"; this active membership also lets her operate the
  // nonprofit sponsor program. Logging in as qa-district-admin@aivo.dev surfaces a
  // workspace switcher between the two; switching re-scopes her session.
  await db
    .insert(tenantMemberships)
    .values({ userId: districtAdmin.id, tenantId: nonprofit.id, role: "DISTRICT_ADMIN", status: "active", grantedBy: platformAdmin.id } as any);

  // ── 6) Active pilot + expiring pilot ────────────────────────────────────────
  const [activePilot] = await db
    .insert(tenants)
    .values({ name: "QA Active Pilot (§22)", type: "B2B_DISTRICT", licensingTier: "B2B_SEAT_LICENSED", seatLimit: 25, settings: { qaSeed: true, orgKind: "district", pilot: { seatLimit: 25, durationDays: 180 } } } as any)
    .returning();
  const [activePilotAdmin] = await db
    .insert(users)
    .values({ tenantId: activePilot.id, email: "qa-active-pilot-admin@aivo.dev", passwordHash: QA_PASSWORD_HASH, name: "Avery Active", role: "DISTRICT_ADMIN" } as any)
    .returning();
  await db.insert(subscriptions).values({ tenantId: activePilot.id, userId: activePilotAdmin.id, plan: "enterprise", status: "ACTIVE", paymentStatus: "paid", currentPeriodEnd: daysFromNow(150) } as any);

  const [expiringPilot] = await db
    .insert(tenants)
    .values({ name: "QA Expiring Pilot (§22)", type: "B2B_DISTRICT", licensingTier: "B2B_SEAT_LICENSED", seatLimit: 25, settings: { qaSeed: true, orgKind: "district", pilot: { seatLimit: 25, durationDays: 180, expiringSoon: true } } } as any)
    .returning();
  const [expiringPilotAdmin] = await db
    .insert(users)
    .values({ tenantId: expiringPilot.id, email: "qa-expiring-pilot-admin@aivo.dev", passwordHash: QA_PASSWORD_HASH, name: "Erin Expiring", role: "DISTRICT_ADMIN" } as any)
    .returning();
  await db.insert(subscriptions).values({ tenantId: expiringPilot.id, userId: expiringPilotAdmin.id, plan: "enterprise", status: "ACTIVE", paymentStatus: "paid", currentPeriodEnd: daysFromNow(5) } as any);

  // ── 7) Pending invitations (district admin + teacher) ───────────────────────
  await db.insert(districtAdminInvites).values([
    {
      tenantId: district.id,
      email: "qa-pending-admin@aivo.dev",
      name: "Pending Admin",
      role: "DISTRICT_ADMIN",
      invitedBy: platformAdmin.id,
      tokenHash: hashToken(`qa-invite-admin-${district.id}`),
      expiresAt: daysFromNow(3),
    },
    {
      tenantId: district.id,
      email: "qa-pending-teacher@aivo.dev",
      name: "Pending Teacher",
      role: "TEACHER",
      schoolId: schoolRows[0].id,
      invitedBy: districtAdmin.id,
      tokenHash: hashToken(`qa-invite-teacher-${district.id}`),
      expiresAt: daysFromNow(3),
    },
  ] as any);

  // ── 8) Failed email event (durable outbox, dead-lettered) ───────────────────
  await db.insert(emailOutbox).values({
    sendKind: "raw",
    toEmail: "qa-parent@aivo.dev",
    subject: "Your AIVO Premium subscription is active",
    tag: "subscription_confirmation",
    status: "failed",
    attempt: 6,
    maxAttempts: 6,
    lastError: "SMTP 550 mailbox unavailable (QA seed)",
    tenantId: family.id,
    failedAt: new Date(),
  } as any);

  // ── 9) Curriculum mappings at every granularity ─────────────────────────────
  await db.insert(curriculumJurisdictions).values([
    { id: SENTINEL_JURISDICTION, name: "United States (default)", state: "", country: "US", region: null, zipCodes: [] },
    { id: "qa-us-ca", name: "California (state)", state: "CA", country: "US", region: "CA", zipCodes: [] },
    { id: "qa-us-ca-riverside-city", name: "Riverside (city)", state: "CA", country: "US", region: "Riverside", zipCodes: [] },
    { id: "qa-us-ca-92501", name: "Riverside 92501 (ZIP)", state: "CA", country: "US", region: "Riverside", zipCodes: ["92501"] },
    { id: "qa-us-ca-riverside-usd", name: "QA District (§22)", state: "CA", country: "US", region: "Riverside", zipCodes: ["92501", "92503"] },
    { id: "qa-us-ca-north-high", name: "QA North High (school)", state: "CA", country: "US", region: "Riverside", zipCodes: ["92501"] },
  ] as any);

  out.curriculumMappings = 6;
  out.schools = schoolRows.length;
  out.activePilot = activePilot.name;
  out.expiringPilot = expiringPilot.name;
  out.nonprofit = nonprofit.name;
  console.log("[seed:enterprise] §22 QA fixture seeded:", JSON.stringify(out, null, 2));
  console.log("[seed:enterprise] QA account password (this seed only):", qaPassword);
  process.exit(0);
}

seedEnterpriseQa().catch((e) => {
  console.error("[seed:enterprise] failed:", e);
  process.exit(1);
});
