import { createDb } from "./index.js";
import {
  tenants, users, learners, learnerTeachers, iepProfiles, iepGoals,
  learnerStreaks, learnerBadges, learnerMilestones, brainStates, lessonSessions, learnerTherapists, subscriptions, therapyGoals, therapySessions,
} from "./schema/index.js";
import { and, eq } from "drizzle-orm";
import argon2 from "argon2";
import { encryptSecret } from "@aivo/security";
import {
  assertDemoSeedEnvironment,
  demoSecret,
  generateDemoPassword,
  generateTotpSecret,
} from "./demo-seed-guard.js";

/**
 * Fixed demo identifiers for the secure "View As" (impersonation) flow. The school-admin and an
 * adult subject share `DEMO_SCHOOL_ID` so the RBAC matrix (school_admin → in-school teacher/parent)
 * is satisfied.
 *
 * SEC-3 (red team 2026-11-04): the step-up TOTP secret is no longer a fixed value committed here —
 * each run enrols a fresh random base32 secret and prints it with its otpauth URL (set
 * AIVO_DEMO_TOTP_SECRET to pin one for a reproducible local run).
 */
const DEMO_SCHOOL_ID = "5ca00100-0000-4000-8000-000000000001";

/**
 * Demo seed: creates one parent account with three learners — one per tier
 * (K-5 Soft Meadow, 6-8 Study Treehouse, 9-12 Focus Studio) — so the new
 * tier badge surfacing can be exercised end-to-end. Also rewrites the
 * platform-admin password (which the base seed wrote with SHA-256) using
 * argon2, so it actually works against the production login flow.
 *
 * Idempotent: safe to re-run; existing rows are updated in place.
 */
async function seedDemo() {
  // SEC-3: demo accounts only in an explicitly local environment.
  assertDemoSeedEnvironment("db:seed:demo");
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL not set");
    process.exit(1);
  }
  const db = createDb(url);

  // Kept fixed (local dev only, behind the guard above): scripts/dev-stack.sh prints it and
  // scripts/e2e-smoke.sh signs in as parent@demo.aivo with it.
  const PASSWORD = "Demo123!";
  const passwordHash = await argon2.hash(PASSWORD);
  const DEMO_TOTP_SECRET = demoSecret("AIVO_DEMO_TOTP_SECRET", generateTotpSecret);
  const DEMO_TOTP_OTPAUTH =
    `otpauth://totp/AIVO%20Learning:admin@demo.aivo?secret=${DEMO_TOTP_SECRET}` +
    `&issuer=AIVO%20Learning&algorithm=SHA1&digits=6&period=30`;

  // 1. Fix admin password (base seed used SHA-256, login uses argon2). SEC-3: generated per run,
  //    not the old fixed one (AIVO_DEMO_ADMIN_PASSWORD pins it).
  const adminEmail = "admin@aivo.dev";
  const adminPassword = demoSecret("AIVO_DEMO_ADMIN_PASSWORD", generateDemoPassword);
  const adminAdminPasswordHash = await argon2.hash(adminPassword);
  await db
    .update(users)
    .set({ passwordHash: adminAdminPasswordHash })
    .where(eq(users.email, adminEmail));
  console.log(`✓ admin@aivo.dev password rehashed with argon2 (login: ${adminPassword})`);

  // 2. Demo family tenant.
  let demoTenantId: string;
  const existingTenant = await db
    .select()
    .from(tenants)
    .where(eq(tenants.name, "Demo Family"))
    .limit(1);
  if (existingTenant.length > 0) {
    demoTenantId = existingTenant[0].id;
  } else {
    const [t] = await db
      .insert(tenants)
      .values({ name: "Demo Family", type: "B2C_FAMILY" })
      .returning();
    demoTenantId = t.id;
  }
  console.log(`✓ Demo Family tenant: ${demoTenantId}`);

  // 3. Parent user.
  const parentEmail = "parent@demo.aivo";
  let parentId: string;
  const existingParent = await db.select().from(users).where(eq(users.email, parentEmail)).limit(1);
  if (existingParent.length > 0) {
    parentId = existingParent[0].id;
    // schoolId makes the parent an in-school subject the demo school-admin may impersonate (RBAC).
    await db.update(users).set({ passwordHash, emailVerified: true, schoolId: DEMO_SCHOOL_ID }).where(eq(users.id, parentId));
  } else {
    const [p] = await db
      .insert(users)
      .values({
        tenantId: demoTenantId,
        email: parentEmail,
        passwordHash,
        name: "Demo Parent",
        role: "PARENT",
        emailVerified: true,
        schoolId: DEMO_SCHOOL_ID,
      })
      .returning();
    parentId = p.id;
  }
  console.log(`✓ parent@demo.aivo (Demo Parent) — ${parentId}`);
  // Demo subscription (no Stripe) so billing change/cancel work end-to-end.
  {
    const existingSub = await db.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.tenantId, demoTenantId)).limit(1);
    if (existingSub.length === 0) {
      await db.insert(subscriptions).values({ tenantId: demoTenantId, userId: parentId, plan: "family", status: "ACTIVE" as any, stripeStatus: "active" } as any);
    }
  }

  // 4. Three learners — one per tier. Each learner needs its own LEARNER user record.
  const TIER_LEARNERS = [
    { gradeLevel: "3", name: "Mia (K-5)", email: "mia@demo.aivo", tier: "Soft Meadow" },
    { gradeLevel: "7", name: "Leo (6-8)", email: "leo@demo.aivo", tier: "Study Treehouse" },
    { gradeLevel: "11", name: "Ava (9-12)", email: "ava@demo.aivo", tier: "Focus Studio" },
  ];

  for (const l of TIER_LEARNERS) {
    // (a) Learner user account
    let learnerUserId: string;
    const existingUser = await db.select().from(users).where(eq(users.email, l.email)).limit(1);
    if (existingUser.length > 0) {
      learnerUserId = existingUser[0].id;
      await db
        .update(users)
        .set({ passwordHash, emailVerified: true })
        .where(eq(users.id, learnerUserId));
    } else {
      const [u] = await db
        .insert(users)
        .values({
          tenantId: demoTenantId,
          email: l.email,
          passwordHash,
          name: l.name,
          role: "LEARNER",
          emailVerified: true,
        })
        .returning();
      learnerUserId = u.id;
    }

    // (b) Learner record
    const existingLearner = await db
      .select()
      .from(learners)
      .where(eq(learners.userId, learnerUserId))
      .limit(1);
    let learnerRecordId: string;
    if (existingLearner.length > 0) {
      learnerRecordId = existingLearner[0].id;
      await db
        .update(learners)
        .set({ gradeLevel: l.gradeLevel, name: l.name, parentId })
        .where(eq(learners.id, learnerRecordId));
    } else {
      const [lr] = await db
        .insert(learners)
        .values({
          tenantId: demoTenantId,
          userId: learnerUserId,
          parentId,
          name: l.name,
          gradeLevel: l.gradeLevel,
          functioningLevel: "STANDARD",
        })
        .returning();
      learnerRecordId = lr.id;
    }

    // (c) IEP profile + goals, so the parent's IEP/progress surfaces render real data.
    const hasProfile = await db
      .select({ id: iepProfiles.id })
      .from(iepProfiles)
      .where(eq(iepProfiles.learnerId, learnerRecordId))
      .limit(1);
    if (hasProfile.length === 0) {
      await db.insert(iepProfiles).values({
        learnerId: learnerRecordId,
        gradeLevel: l.gradeLevel,
        disabilityCategories: ["Specific Learning Disability"],
        accommodations: ["Extended time on assessments", "Frequent check-ins", "Text-to-speech support"],
      });
    }
    const hasGoals = await db
      .select({ id: iepGoals.id })
      .from(iepGoals)
      .where(eq(iepGoals.learnerId, learnerRecordId))
      .limit(1);
    if (hasGoals.length === 0) {
      await db.insert(iepGoals).values([
        { learnerId: learnerRecordId, goalText: "Decode and read grade-level text with 90% accuracy", domain: "Reading", baseline: "62% accuracy", targetCriteria: "90% accuracy across 3 sessions", status: "active" },
        { learnerId: learnerRecordId, goalText: "Solve two-step word problems independently", domain: "Mathematics", baseline: "2 of 10 correct", targetCriteria: "8 of 10 across 3 sessions", status: "active" },
        { learnerId: learnerRecordId, goalText: "Use a coping strategy when frustrated", domain: "Social-Emotional", baseline: "1 prompt per use", targetCriteria: "Independent use", status: "active" },
      ]);
    }
    // (d) Engagement: streak + badges + a week of lesson milestones, so the parent dashboard's
    //     engagement summary (/api/family/learners/{id}/engagement) renders real activity.
    const hasStreak = await db
      .select({ learnerId: learnerStreaks.learnerId })
      .from(learnerStreaks)
      .where(eq(learnerStreaks.learnerId, learnerRecordId))
      .limit(1);
    if (hasStreak.length === 0) {
      await db.insert(learnerStreaks).values({ learnerId: learnerRecordId, currentStreak: 5, longestStreak: 12, lastActiveDate: new Date().toISOString().slice(0, 10) });
      await db.insert(learnerBadges).values([
        { learnerId: learnerRecordId, badgeKey: "first_lesson" },
        { learnerId: learnerRecordId, badgeKey: "week_streak" },
        { learnerId: learnerRecordId, badgeKey: "math_explorer" },
      ]);
      // Lessons across the last 7 days (active most days incl. today → drives week[] + lessonsToday).
      const activeDayOffsets = [0, 0, 1, 2, 4, 5, 6];
      await db.insert(learnerMilestones).values(
        activeDayOffsets.map((off, i) => ({
          learnerId: learnerRecordId,
          type: "lesson",
          title: `Completed a ${off === 0 ? "math" : "reading"} lesson`,
          description: "Auto-seeded demo activity",
          createdAt: new Date(Date.now() - off * 86_400_000 - i * 3_600_000),
        })),
      );
    }
    // (e) Brain state mastery levels (subject → skill → %), so the parent's mastery map is real.
    const hasBrain = await db
      .select({ id: brainStates.id })
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerRecordId))
      .limit(1);
    if (hasBrain.length === 0) {
      await db.insert(brainStates).values({
        tenantId: demoTenantId,
        learnerId: learnerRecordId,
        approvalStatus: "approved",
        masteryLevels: {
          math: { "Addition & Subtraction": 82, Fractions: 64, "Word Problems": 58 },
          ela: { "Reading Comprehension": 88, Vocabulary: 79, Writing: 71 },
          science: { "Life Science": 66, "Earth Science": 54 },
          sel: { "Self-Regulation": 90, Collaboration: 84 },
        },
        sensoryProfile: { pattern: "Sensory seeker", sensitivities: ["Loud noise", "Bright light"] },
        activeAccommodations: ["Movement breaks", "Noise-cancelling headphones", "Visual schedule"],
        activeTutors: ["Nova"],
        functioningLevelProfile: {
          attention: { focusWindowMin: 12, breakStyle: "Movement break", movementHelps: true },
          modalities: ["Visual", "Hands-on"],
          motivators: ["Space themes", "Earning stars"],
          superpowers: ["Pattern spotting", "Creative problem solving"],
          supportAreas: ["Sustained reading", "Transitions between tasks"],
        },
      });
    }
    // (f) Lesson sessions, so the learner's lesson history (listLessonRuns) is real.
    const hasLessons = await db
      .select({ id: lessonSessions.id })
      .from(lessonSessions)
      .where(eq(lessonSessions.learnerId, learnerRecordId))
      .limit(1);
    if (hasLessons.length === 0) {
      const day = 86_400_000;
      await db.insert(lessonSessions).values([
        { tenantId: demoTenantId, learnerId: learnerRecordId, tutorSku: "ADDON_TUTOR_MATH", subject: "Mathematics", status: "COMPLETED", startedAt: new Date(Date.now() - 2 * day), completedAt: new Date(Date.now() - 2 * day + 1_800_000) },
        { tenantId: demoTenantId, learnerId: learnerRecordId, tutorSku: "ADDON_TUTOR_ELA", subject: "English Language Arts", status: "COMPLETED", startedAt: new Date(Date.now() - day), completedAt: new Date(Date.now() - day + 1_500_000) },
        { tenantId: demoTenantId, learnerId: learnerRecordId, tutorSku: "ADDON_TUTOR_SCIENCE", subject: "Science", status: "IN_PROGRESS", startedAt: new Date(Date.now() - 3_600_000) },
      ]);
    }
    console.log(`  ↳ ${l.email} grade=${l.gradeLevel} → ${l.tier} (+IEP, +engagement, +mastery, +lessons)`);
  }

  // 5. Demo TEACHER inside a B2B school tenant, accepted onto the K-5 demo
  //    learner. The IEP authoring flow gates writes on a TEACHER role plus
  //    an ACCEPTED learnerTeachers link, so without this fixture the
  //    Playwright authoring spec couldn't run against the dev DB.
  let schoolTenantId: string;
  const existingSchool = await db
    .select()
    .from(tenants)
    .where(eq(tenants.name, "Demo School"))
    .limit(1);
  if (existingSchool.length > 0) {
    schoolTenantId = existingSchool[0].id;
  } else {
    const [t] = await db
      .insert(tenants)
      .values({
        name: "Demo School",
        type: "B2B_DISTRICT" as any,
      })
      .returning();
    schoolTenantId = t.id;
  }
  console.log(`✓ Demo School tenant: ${schoolTenantId}`);

  const teacherEmail = "teacher@demo.aivo";
  let teacherId: string;
  const existingTeacher = await db
    .select()
    .from(users)
    .where(eq(users.email, teacherEmail))
    .limit(1);
  if (existingTeacher.length > 0) {
    teacherId = existingTeacher[0].id;
    await db
      .update(users)
      .set({
        passwordHash,
        role: "TEACHER" as any,
        tenantId: schoolTenantId,
        emailVerified: true,
      })
      .where(eq(users.id, teacherId));
  } else {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: schoolTenantId,
        email: teacherEmail,
        passwordHash,
        name: "Demo Teacher",
        role: "TEACHER" as any,
        emailVerified: true,
      })
      .returning();
    teacherId = u.id;
  }
  console.log(`✓ teacher@demo.aivo (Demo Teacher) — ${teacherId}`);

  // Pick the K-5 demo learner (Mia) for the assignment so the seeded teacher
  // has an obvious target. Lookup is by email/name pair to stay idempotent.
  const [miaUser] = await db.select().from(users).where(eq(users.email, "mia@demo.aivo")).limit(1);
  if (miaUser) {
    const [miaLearner] = await db
      .select()
      .from(learners)
      .where(eq(learners.userId, miaUser.id))
      .limit(1);
    if (miaLearner) {
      const [existingLink] = await db
        .select()
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.learnerId, miaLearner.id),
            eq(learnerTeachers.teacherUserId, teacherId),
          ),
        )
        .limit(1);
      if (existingLink) {
        if (existingLink.status !== "ACCEPTED") {
          await db
            .update(learnerTeachers)
            .set({
              status: "ACCEPTED",
              acceptedAt: new Date(),
            })
            .where(eq(learnerTeachers.id, existingLink.id));
        }
      } else {
        await db.insert(learnerTeachers).values({
          tenantId: demoTenantId,
          learnerId: miaLearner.id,
          teacherEmail,
          teacherUserId: teacherId,
          invitedBy: parentId,
          status: "ACCEPTED",
          acceptedAt: new Date(),
        } as any);
      }
      console.log(`  ↳ Demo Teacher accepted onto Mia (${miaLearner.id})`);
    }
  }


  // 6. Demo THERAPIST, accepted onto Mia (caseload).
  const therapistEmail = "therapist@demo.aivo";
  let therapistId: string;
  const existingTherapist = await db.select().from(users).where(eq(users.email, therapistEmail)).limit(1);
  if (existingTherapist.length > 0) {
    therapistId = existingTherapist[0].id;
    await db.update(users).set({ passwordHash, role: "THERAPIST" as any, tenantId: demoTenantId, emailVerified: true }).where(eq(users.id, therapistId));
  } else {
    const [u] = await db.insert(users).values({ tenantId: demoTenantId, email: therapistEmail, passwordHash, name: "Demo Therapist", role: "THERAPIST" as any, emailVerified: true }).returning();
    therapistId = u.id;
  }
  console.log(`\u2713 therapist@demo.aivo (Demo Therapist) \u2014 ${therapistId}`);
  {
    const [mu] = await db.select().from(users).where(eq(users.email, "mia@demo.aivo")).limit(1);
    if (mu) {
      const [ml] = await db.select().from(learners).where(eq(learners.userId, mu.id)).limit(1);
      if (ml) {
        const [lk] = await db.select().from(learnerTherapists).where(and(eq(learnerTherapists.learnerId, ml.id), eq(learnerTherapists.therapistUserId, therapistId))).limit(1);
        if (!lk) {
          await db.insert(learnerTherapists).values({ tenantId: demoTenantId, learnerId: ml.id, therapistEmail, therapistUserId: therapistId, invitedBy: parentId, specialty: "Speech-Language Pathology", status: "ACCEPTED", acceptedAt: new Date() } as any);
        } else if (lk.status !== "ACCEPTED") {
          await db.update(learnerTherapists).set({ status: "ACCEPTED", acceptedAt: new Date() }).where(eq(learnerTherapists.id, lk.id));
        }
        const hasTg = await db.select({ id: therapyGoals.id }).from(therapyGoals).where(eq(therapyGoals.learnerId, ml.id)).limit(1);
        if (hasTg.length === 0) {
          await db.insert(therapyGoals).values([
            { tenantId: demoTenantId, learnerId: ml.id, goalText: "Produce /r/ sound in structured words with 80% accuracy", status: "active" },
            { tenantId: demoTenantId, learnerId: ml.id, goalText: "Use 3-step directions independently", status: "active" },
          ] as any);
          await db.insert(therapySessions).values([
            { tenantId: demoTenantId, learnerId: ml.id, sessionDate: new Date(Date.now() - 2 * 86400000) },
            { tenantId: demoTenantId, learnerId: ml.id, sessionDate: new Date(Date.now() - 9 * 86400000) },
          ] as any);
        }
        console.log(`  \u21b3 Demo Therapist accepted onto Mia (${ml.id})`);
      }
    }
  }


  // 7. Demo SCHOOL ADMIN \u2014 powers the admin console demo AND the secure "View As" flow.
  //    SCHOOL_ADMIN is not in the MFA-forced/staff-redirect set, so login via /api/auth/login is
  //    frictionless (mfaEnabled:false). A TOTP secret is still enrolled so step-up MFA (required for
  //    impersonation) uses a reproducible authenticator code rather than an emailed OTP. schoolId
  //    matches the demo parent above so the RBAC matrix permits impersonating that in-school subject.
  const adminDemoEmail = "admin@demo.aivo";
  const adminFields = {
    passwordHash,
    role: "SCHOOL_ADMIN" as any,
    tenantId: demoTenantId,
    emailVerified: true,
    mfaEnabled: false,
    mfaMethod: "totp",
    totpSecretEncrypted: encryptSecret(DEMO_TOTP_SECRET),
    schoolId: DEMO_SCHOOL_ID,
  };
  const existingAdminDemo = await db.select().from(users).where(eq(users.email, adminDemoEmail)).limit(1);
  if (existingAdminDemo.length > 0) {
    await db.update(users).set(adminFields).where(eq(users.id, existingAdminDemo[0].id));
  } else {
    await db.insert(users).values({ email: adminDemoEmail, name: "Demo Admin", ...adminFields });
  }
  console.log(`\u2713 admin@demo.aivo (Demo School Admin) \u2014 TOTP step-up enrolled, schoolId ${DEMO_SCHOOL_ID}`);

  console.log(`\nAll demo accounts use password: ${PASSWORD}`);
  console.log(
    `\nSecure "View As" demo:\n` +
    `  \u2022 Sign in as admin@demo.aivo, open the Admin \u2192 Users console, click "Log in as" on Demo Parent.\n` +
    `  \u2022 Step-up asks for a TOTP code. Add this secret to an authenticator app:\n` +
    `      secret (base32): ${DEMO_TOTP_SECRET}\n` +
    `      otpauth URL:     ${DEMO_TOTP_OTPAUTH}\n` +
    `  \u2022 Enter the 6-digit code \u2192 the session swaps to Demo Parent (banner shows "Viewing as \u2026").`,
  );
  process.exit(0);
}

seedDemo().catch((e) => {
  console.error(e);
  process.exit(1);
});
