/**
 * seed-store-capture-fixtures.mts — D19 I3 deterministic store-screenshot fixtures.
 * =============================================================================
 * WHY: App Store & Google Play screenshots (I2/I4) must show real app screens
 * backed by deterministic, fictional data — never real children's names or
 * photos, never live production accounts, and identical on every run.
 *
 * TENANT CHOICE (documented per store-release/prompt-devin.md I3.3):
 *   Builds on the exact access/entitlement/argon2id model of
 *   scripts/ops/provision-review-accounts.mts, but uses a DEDICATED isolated
 *   tenant (`settings.seedKey = "store-capture-fixtures"`, separate from
 *   `app-store-review`). Reason: Apple/Google reviewer accounts exist in
 *   production and are mutated by store reviewers; keeping store-capture
 *   fixtures in their own non-production tenant ensures capture seeding can
 *   NEVER run against production and reviewer sessions never drift screenshot
 *   state.
 *
 * SAFETY:
 *   Hard-refuses production by name (NODE_ENV / APP_ENV / AIVO_ENV /
 *   ENVIRONMENT / VERCEL_ENV or production DATABASE_URL host/db) before
 *   opening any transaction. No override flag exists.
 *
 * RUN (tsx-runnable, idempotent & deterministic):
 *   DATABASE_URL='postgres://…' \
 *   STORE_FIXTURE_PASSWORD='<min 12 chars>' \
 *   [STORE_FIXTURE_PIN='7391'] \
 *   [CAPTURE_DATE='2026-12-14'] \
 *   pnpm exec tsx scripts/ops/seed-store-capture-fixtures.mts
 * =============================================================================
 */

import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { PLAN_CATALOG_VERSION, PLAN_CATALOG } from "../../packages/billing-entitlements/dist/plans.js";
import { LEARNER_PERMISSIONS } from "../../packages/security/dist/learner-permissions.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");
const requireFromDb = createRequire(path.join(repoRoot, "packages", "db", "package.json"));
const postgres = requireFromDb("postgres") as typeof import("postgres").default;
const argon2 = requireFromDb("argon2") as typeof import("argon2");

export const STORE_FIXTURE_SEED_KEY = "store-capture-fixtures";
export const STORE_FIXTURE_TENANT_NAME = "AIVO Store Capture Family";

const PROD_ENV_KEYS = ["NODE_ENV", "APP_ENV", "AIVO_ENV", "ENVIRONMENT", "VERCEL_ENV"] as const;
const LOCAL_OR_NONPROD_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "postgres", "db"]);

/**
 * Deterministic UUID derived from a fixed namespace key so repeated runs
 * always target the exact same primary keys.
 */
export function deterministicUuid(key: string): string {
  const hex = createHash("sha256").update(`aivo:store-capture-v1:${key}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Hard-refuse any production environment or database URL by name.
 */
export function assertNotProduction({
  databaseUrl,
  env = process.env,
}: {
  databaseUrl: string;
  env?: Record<string, string | undefined>;
}): void {
  for (const key of PROD_ENV_KEYS) {
    const val = (env[key] ?? "").trim().toLowerCase();
    if (val === "production" || val === "prod") {
      throw new Error(
        `REFUSING_PRODUCTION_SEED: ${key}=${env[key]} indicates production — store capture fixtures must never run against production.`,
      );
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error("REFUSING_PRODUCTION_SEED: DATABASE_URL is not a valid URL.");
  }

  const host = parsed.hostname.toLowerCase();
  const dbName = parsed.pathname.replace(/^\//, "").toLowerCase();
  const isLocal = LOCAL_OR_NONPROD_HOSTS.has(host);

  if (!isLocal) {
    const looksStagingOrTest = /(staging|stage|test|dev|preview|ephemeral|local)/.test(host) ||
      /(staging|stage|test|dev|preview)/.test(dbName);
    const looksProdHost =
      /(^|[.-])prod(uction)?([.-]|$)/.test(host) ||
      host === "aivolearning.com" ||
      host.endsWith(".aivolearning.com");
    const looksProdDb = /(^|[_-])prod(uction)?([_-]|$)/.test(dbName);

    if ((looksProdHost || looksProdDb) && !looksStagingOrTest) {
      throw new Error(
        `REFUSING_PRODUCTION_SEED: DATABASE_URL target "${host}/${dbName}" matches production — refusing to seed store capture fixtures.`,
      );
    }
  }
}

function isoOffset(captureDate: string, daysDelta: number, hhmmss = "15:00:00"): string {
  const base = new Date(`${captureDate}T${hhmmss}Z`);
  if (Number.isNaN(base.getTime())) {
    throw new Error(`Invalid CAPTURE_DATE "${captureDate}" (expected YYYY-MM-DD).`);
  }
  base.setUTCDate(base.getUTCDate() + daysDelta);
  return base.toISOString();
}

function dateOffset(captureDate: string, daysDelta: number): string {
  return isoOffset(captureDate, daysDelta, "00:00:00").slice(0, 10);
}

/**
 * Pure deterministic plan builder — calling with the same captureDate always
 * returns byte-identical fixture records (names, scores, dates, EN + AR copy).
 */
export function buildStoreCapturePlan(captureDate = "2026-12-14") {
  const tenantId = deterministicUuid("tenant");
  const adults = {
    parent: {
      id: deterministicUuid("user:parent"),
      email: "capture.parent@store-fixture.aivo.test",
      name: "Samira Rivera",
      role: "PARENT",
    },
    teacher: {
      id: deterministicUuid("user:teacher"),
      email: "capture.teacher@store-fixture.aivo.test",
      name: "Elena Brooks",
      role: "TEACHER",
    },
    therapist: {
      id: deterministicUuid("user:therapist"),
      email: "capture.therapist@store-fixture.aivo.test",
      name: "Omar Farooq",
      role: "THERAPIST",
    },
    caregiver: {
      id: deterministicUuid("user:caregiver"),
      email: "capture.caregiver@store-fixture.aivo.test",
      name: "Jordan Rivera",
      role: "CAREGIVER",
    },
  } as const;

  const learners = {
    en: {
      id: deterministicUuid("learner:en"),
      userId: deterministicUuid("user:learner:en"),
      name: "Maya Rivera",
      gradeLevel: "4",
      dateOfBirth: "2016-05-12",
      locale: "en",
      accessibilityPrefs: {
        readAloud: true,
        reducedMotion: true,
        lowStimulation: true,
        textScale: "large",
        dyslexiaFriendlyFont: false,
        highContrast: false,
        captioning: true,
        breaksReminderMinutes: 15,
      },
    },
    ar: {
      id: deterministicUuid("learner:ar"),
      userId: deterministicUuid("user:learner:ar"),
      name: "نادية حداد",
      gradeLevel: "4",
      dateOfBirth: "2016-09-20",
      locale: "ar",
      accessibilityPrefs: {
        readAloud: true,
        reducedMotion: true,
        lowStimulation: true,
        textScale: "standard",
        dyslexiaFriendlyFont: false,
        highContrast: false,
        captioning: true,
        breaksReminderMinutes: 15,
      },
    },
  } as const;

  const sessions = [
    {
      id: deterministicUuid("session:en:win-1"),
      learnerId: learners.en.id,
      tutorSku: "math-tutor",
      subject: "Mathematics",
      status: "COMPLETED",
      xpEarned: 60,
      durationSeconds: 720,
      startedAt: isoOffset(captureDate, -3, "16:00:00"),
      completedAt: isoOffset(captureDate, -3, "16:12:00"),
      sessionData: {
        title: "Equivalent Fractions on a Number Line",
        coach: "Aivo Cloud Coach",
        scorePercent: 90,
        locale: "en",
      },
    },
    {
      id: deterministicUuid("session:en:win-2"),
      learnerId: learners.en.id,
      tutorSku: "reading-tutor",
      subject: "Reading",
      status: "COMPLETED",
      xpEarned: 55,
      durationSeconds: 660,
      startedAt: isoOffset(captureDate, -1, "16:30:00"),
      completedAt: isoOffset(captureDate, -1, "16:41:00"),
      sessionData: {
        title: "Main Idea and Supporting Details",
        coach: "Aivo Cloud Coach",
        scorePercent: 85,
        locale: "en",
      },
    },
    {
      id: deterministicUuid("session:en:in-progress"),
      learnerId: learners.en.id,
      tutorSku: "math-tutor",
      subject: "Mathematics",
      status: "IN_PROGRESS",
      xpEarned: 25,
      durationSeconds: 300,
      startedAt: isoOffset(captureDate, 0, "14:00:00"),
      completedAt: null,
      sessionData: {
        title: "Comparing Fractions with Cloud Coach",
        coach: "Aivo Cloud Coach",
        stageIndex: 3,
        stageCount: 6,
        prompt: "Which fraction is closer to 1: 3/4 or 2/5?",
        hint: "Try placing both fractions on the number line between 0 and 1.",
        locale: "en",
      },
    },
    {
      id: deterministicUuid("session:ar:in-progress"),
      learnerId: learners.ar.id,
      tutorSku: "math-tutor",
      subject: "الرياضيات",
      status: "IN_PROGRESS",
      xpEarned: 25,
      durationSeconds: 240,
      startedAt: isoOffset(captureDate, 0, "14:15:00"),
      completedAt: null,
      sessionData: {
        title: "تعلّم الكسور مع المدرّب السحابي",
        coach: "المدرّب السحابي",
        stageIndex: 3,
        stageCount: 6,
        prompt: "أيّ كسر أقرب إلى ١: ٣/٤ أم ٢/٥؟",
        hint: "جرّب وضع الكسرين على خطّ الأعداد بين ٠ و ١.",
        locale: "ar",
      },
    },
  ] as const;

  const iepPlanId = deterministicUuid("iep:plan:en");
  const iepVersionId = deterministicUuid("iep:version:en:v1");
  const iepGoals = [
    {
      id: deterministicUuid("iep:goal:1"),
      domain: "mathematics",
      statement:
        "Given fraction strips and a number line, Maya will compare two fractions with unlike denominators with 80% accuracy across 4 of 5 weekly probes.",
      baselineStatement: "Currently compares like-denominator fractions at 55% accuracy.",
      targetStatement: "80% accuracy across 4 of 5 consecutive probes.",
      observation: {
        id: deterministicUuid("iep:obs:1"),
        sourceEventId: "store-capture-v1:obs:1",
        observedAt: isoOffset(captureDate, -2, "15:30:00"),
        valueRaw: 85,
        valueNumerator: 17,
        valueDenominator: 20,
        normalizedValue: 0.85,
        instrument: "Weekly Fraction Comparison Work Sample",
      },
    },
    {
      id: deterministicUuid("iep:goal:2"),
      domain: "reading_comprehension",
      statement:
        "Given a grade-level passage with read-aloud support, Maya will identify the main idea and two supporting details in 4 of 5 trials.",
      baselineStatement: "Identifies main idea with verbal prompting in 2 of 5 trials.",
      targetStatement: "4 of 5 independent trials with read-aloud enabled.",
      observation: {
        id: deterministicUuid("iep:obs:2"),
        sourceEventId: "store-capture-v1:obs:2",
        observedAt: isoOffset(captureDate, -1, "17:00:00"),
        valueRaw: 80,
        valueNumerator: 4,
        valueDenominator: 5,
        normalizedValue: 0.8,
        instrument: "Reading Passage Summary Sample",
      },
    },
    {
      id: deterministicUuid("iep:goal:3"),
      domain: "executive_function",
      statement:
        "Using a visual checklist and quiet break timer, Maya will complete multi-step independent practice tasks in 4 of 5 sessions.",
      baselineStatement: "Completes 2 of 5 multi-step tasks without adult redirection.",
      targetStatement: "4 of 5 multi-step tasks completed with visual checklist.",
      observation: {
        id: deterministicUuid("iep:obs:3"),
        sourceEventId: "store-capture-v1:obs:3",
        observedAt: isoOffset(captureDate, -4, "15:00:00"),
        valueRaw: 80,
        valueNumerator: 4,
        valueDenominator: 5,
        normalizedValue: 0.8,
        instrument: "Classroom Checklist Observation",
      },
    },
  ] as const;

  const homework = {
    id: deterministicUuid("homework:en:1"),
    learnerId: learners.en.id,
    subject: "Mathematics",
    homeworkMode: "SUPPORTED",
    status: "READY",
    extractedText: "Problem 1: Maya baked 3/4 of a tray of oat bars and shared 1/4 with her brother. How much of the tray is left?",
    extractedProblems: [
      {
        index: 1,
        question: "Maya baked 3/4 of a tray of oat bars and shared 1/4 with her brother. How much of the tray is left?",
      },
    ],
    adaptedProblems: [
      {
        index: 1,
        question: "Start with 3/4 of a tray. Take away 1/4. How many fourths are left?",
        hints: [
          "Both fractions have the same denominator (4).",
          "Subtract the numerators: 3 - 1 = 2, so 2/4 (or 1/2) is left.",
        ],
      },
    ],
    createdAt: isoOffset(captureDate, 0, "13:30:00"),
  } as const;

  const badges = [
    {
      id: deterministicUuid("badge:en:steady-pace"),
      badgeType: "store_fixture_steady_pace",
      name: "Steady Pace",
      description: "Completed 5 calm learning sessions in a row.",
      rarity: "rare",
      earnedAt: isoOffset(captureDate, -1, "16:45:00"),
    },
    {
      id: deterministicUuid("badge:en:fraction-explorer"),
      badgeType: "store_fixture_fraction_explorer",
      name: "Fraction Explorer",
      description: "Practiced equivalent fractions with Cloud Coach.",
      rarity: "common",
      earnedAt: isoOffset(captureDate, -3, "16:15:00"),
    },
  ] as const;

  const streak = {
    id: deterministicUuid("streak:en"),
    currentStreak: 5,
    longestStreak: 7,
    lastActivityDate: isoOffset(captureDate, 0, "14:00:00"),
    streakTier: "gold",
  } as const;

  return {
    captureDate,
    tenantId,
    planEffectiveStart: dateOffset(captureDate, -60),
    planEffectiveEnd: dateOffset(captureDate, 300),
    annualReviewDue: dateOffset(captureDate, 300),
    adults,
    learners,
    sessions,
    iepPlanId,
    iepVersionId,
    iepGoals,
    homework,
    badges,
    streak,
  };
}

type Sql = ReturnType<typeof postgres>;

function clinicalFullPermissions(): Array<{ key: string; sensitive: string | null }> {
  return LEARNER_PERMISSIONS.filter(
    (p) =>
      p.presets?.includes("therapist.clinical_full") &&
      p.validFor.includes("parent_invited_therapist"),
  ).map((p) => ({ key: p.key, sensitive: p.sensitive ?? null }));
}

export async function seedStoreCaptureFixtures({
  sql,
  password,
  pin = "7391",
  captureDate = "2026-12-14",
  databaseUrl,
  env = process.env,
}: {
  sql: Sql;
  password: string;
  pin?: string;
  captureDate?: string;
  databaseUrl: string;
  env?: Record<string, string | undefined>;
}) {
  assertNotProduction({ databaseUrl, env });
  if (!password || password.length < 12) {
    throw new Error("STORE_FIXTURE_PASSWORD must be at least 12 characters.");
  }
  if (!/^\d{4,6}$/.test(pin)) {
    throw new Error("STORE_FIXTURE_PIN must be 4-6 digits.");
  }

  const plan = buildStoreCapturePlan(captureDate);
  const passwordHash = await argon2.hash(password);
  const pinHash = await argon2.hash(pin, { type: argon2.argon2id });
  const premiumPlan = PLAN_CATALOG.premium;

  await sql.begin(async (tx) => {
    const q = tx as unknown as Sql;

    // 1. Dedicated non-production family tenant
    await q`
      INSERT INTO tenants (id, name, type, licensing_tier, settings, status)
      VALUES (
        ${plan.tenantId}::uuid,
        ${STORE_FIXTURE_TENANT_NAME},
        'B2C_FAMILY',
        'B2C_PARENT_PAY',
        ${JSON.stringify({ seedKey: STORE_FIXTURE_SEED_KEY, captureDate })}::jsonb,
        'ACTIVE'
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        settings = EXCLUDED.settings,
        status = 'ACTIVE'
    `;

    // 2. Adults (parent, teacher, therapist, caregiver)
    for (const adult of Object.values(plan.adults)) {
      await q`
        INSERT INTO users (id, tenant_id, email, name, role, password_hash, email_verified, mfa_enabled)
        VALUES (
          ${adult.id}::uuid,
          ${plan.tenantId}::uuid,
          ${adult.email},
          ${adult.name},
          ${adult.role},
          ${passwordHash},
          true,
          false
        )
        ON CONFLICT (id) DO UPDATE SET
          email = EXCLUDED.email,
          name = EXCLUDED.name,
          role = EXCLUDED.role,
          password_hash = EXCLUDED.password_hash,
          email_verified = true,
          deactivated_at = NULL
      `;
    }

    // 3. Learners (EN + AR) + learner user rows + PIN credentials + accessibility preferences
    const fixedNow = isoOffset(captureDate, 0, "12:00:00");
    for (const l of Object.values(plan.learners)) {
      await q`
        INSERT INTO users (id, tenant_id, name, role)
        VALUES (${l.userId}::uuid, ${plan.tenantId}::uuid, ${l.name}, 'LEARNER')
        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, deactivated_at = NULL
      `;

      await q`
        INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level, date_of_birth, country, schooling_mode)
        VALUES (
          ${l.id}::uuid,
          ${plan.tenantId}::uuid,
          ${l.userId}::uuid,
          ${plan.adults.parent.id}::uuid,
          ${l.name},
          ${l.gradeLevel},
          ${`${l.dateOfBirth}T00:00:00Z`}::timestamptz,
          'US',
          'homeschool'
        )
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          grade_level = EXCLUDED.grade_level,
          date_of_birth = EXCLUDED.date_of_birth
      `;

      await q`
        INSERT INTO learner_parents (id, tenant_id, learner_id, user_id, is_primary, source, status, counts_toward_plan)
        VALUES (
          ${deterministicUuid(`parent-seat:${l.id}`)}::uuid,
          ${plan.tenantId}::uuid,
          ${l.id}::uuid,
          ${plan.adults.parent.id}::uuid,
          true,
          'primary_parent',
          'ACTIVE',
          true
        )
        ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE'
      `;

      await q`
        INSERT INTO learner_pin_credentials (
          learner_user_id, pin_hash, pin_set_at, failed_attempts, failed_last_at, locked_until, updated_at
        )
        VALUES (${l.userId}::uuid, ${pinHash}, ${fixedNow}::timestamptz, 0, NULL, NULL, ${fixedNow}::timestamptz)
        ON CONFLICT (learner_user_id) DO UPDATE SET
          pin_hash = EXCLUDED.pin_hash,
          failed_attempts = 0,
          failed_last_at = NULL,
          locked_until = NULL,
          updated_at = EXCLUDED.updated_at
      `;

      await q`
        INSERT INTO learner_accessibility_prefs (
          learner_id, prefs, baseline_response_mode, baseline_read_aloud, updated_at
        )
        VALUES (
          ${l.id}::uuid,
          ${JSON.stringify(l.accessibilityPrefs)}::jsonb,
          'touch',
          'always',
          ${fixedNow}::timestamptz
        )
        ON CONFLICT (learner_id) DO UPDATE SET
          prefs = EXCLUDED.prefs,
          baseline_response_mode = EXCLUDED.baseline_response_mode,
          baseline_read_aloud = EXCLUDED.baseline_read_aloud,
          updated_at = EXCLUDED.updated_at
      `;
    }

    // 4. Care-team links for primary EN learner (teacher + therapist + caregiver)
    await q`
      INSERT INTO learner_teachers (
        id, tenant_id, learner_id, teacher_email, teacher_user_id, invited_by,
        status, role, source, permissions, counts_toward_plan, plan_id_at_creation, accepted_at
      )
      VALUES (
        ${deterministicUuid("link:teacher:en")}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.learners.en.id}::uuid,
        ${plan.adults.teacher.email},
        ${plan.adults.teacher.id}::uuid,
        ${plan.adults.parent.id}::uuid,
        'ACCEPTED',
        'teacher',
        'parent_invited',
        ${JSON.stringify(["read_brain", "submit_insights"])}::jsonb,
        true,
        'premium',
        ${fixedNow}::timestamptz
      )
      ON CONFLICT (id) DO UPDATE SET status = 'ACCEPTED', revoked_at = NULL
    `;
    await q`
      INSERT INTO learner_therapists (
        id, tenant_id, learner_id, therapist_email, therapist_user_id, invited_by,
        specialty, status, source, permissions, counts_toward_plan, plan_id_at_creation, accepted_at
      )
      VALUES (
        ${deterministicUuid("link:therapist:en")}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.learners.en.id}::uuid,
        ${plan.adults.therapist.email},
        ${plan.adults.therapist.id}::uuid,
        ${plan.adults.parent.id}::uuid,
        'Speech-Language Pathologist',
        'ACCEPTED',
        'parent_invited',
        ${JSON.stringify(["read_brain_hipaa", "therapy_goals", "submit_insights"])}::jsonb,
        true,
        'premium',
        ${fixedNow}::timestamptz
      )
      ON CONFLICT (id) DO UPDATE SET status = 'ACCEPTED', revoked_at = NULL
    `;
    await q`
      INSERT INTO learner_caregivers (
        id, tenant_id, learner_id, caregiver_email, caregiver_user_id, invited_by,
        relationship, status, source, permissions, counts_toward_plan, plan_id_at_creation, accepted_at
      )
      VALUES (
        ${deterministicUuid("link:caregiver:en")}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.learners.en.id}::uuid,
        ${plan.adults.caregiver.email},
        ${plan.adults.caregiver.id}::uuid,
        ${plan.adults.parent.id}::uuid,
        'Grandparent',
        'ACCEPTED',
        'parent_invited',
        ${JSON.stringify(["read_summary", "submit_observations"])}::jsonb,
        true,
        'premium',
        ${fixedNow}::timestamptz
      )
      ON CONFLICT (id) DO UPDATE SET status = 'ACCEPTED', revoked_at = NULL
    `;

    // Grant clinical_full permissions to therapist for IEP evidence screens
    const therapistGrantId = deterministicUuid("grant:therapist:en");
    await q`
      INSERT INTO learner_access_grants (
        id, tenant_id, learner_id, granted_by, user_id,
        relationship, invitation_source, status, preset, effective_at
      )
      VALUES (
        ${therapistGrantId}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.learners.en.id}::uuid,
        ${plan.adults.parent.id}::uuid,
        ${plan.adults.therapist.id}::uuid,
        'parent_invited_therapist',
        'parent_invited',
        'ACCEPTED',
        'therapist.clinical_full',
        ${fixedNow}::timestamptz
      )
      ON CONFLICT (id) DO UPDATE SET status = 'ACCEPTED', revoked_at = NULL
    `;
    for (const perm of clinicalFullPermissions()) {
      await q`
        INSERT INTO access_grant_permissions (grant_id, permission_key, sensitive_category, granted_by)
        VALUES (${therapistGrantId}::uuid, ${perm.key}, ${perm.sensitive}, ${plan.adults.parent.id}::uuid)
        ON CONFLICT DO NOTHING
      `;
    }

    // 5. Entitlement (Premium on tenant + learner_plan_assignments)
    const subscriptionId = deterministicUuid("sub:tenant");
    const periodEnd = isoOffset(captureDate, 3650, "12:00:00");
    await q`
      INSERT INTO subscriptions (
        id, tenant_id, user_id, plan, status, stripe_status, payment_status,
        provider, current_period_start, current_period_end, metadata
      )
      VALUES (
        ${subscriptionId}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.adults.parent.id}::uuid,
        'premium',
        'ACTIVE',
        'active',
        'paid',
        'stripe',
        ${fixedNow}::timestamptz,
        ${periodEnd}::timestamptz,
        ${JSON.stringify({ seedKey: STORE_FIXTURE_SEED_KEY })}::jsonb
      )
      ON CONFLICT (id) DO UPDATE SET plan = 'premium', status = 'ACTIVE', stripe_status = 'active'
    `;
    for (const l of Object.values(plan.learners)) {
      await q`
        INSERT INTO learner_plan_assignments (
          id, learner_id, account_owner_id, tenant_id, plan_id, plan_version,
          subscription_id, status, effective_at, current_period_start, current_period_end, sponsorship_type
        )
        VALUES (
          ${deterministicUuid(`plan:${l.id}`)}::uuid,
          ${l.id}::uuid,
          ${plan.adults.parent.id}::uuid,
          ${plan.tenantId}::uuid,
          'premium',
          ${PLAN_CATALOG_VERSION},
          ${subscriptionId}::uuid,
          'active',
          ${fixedNow}::timestamptz,
          ${fixedNow}::timestamptz,
          ${periodEnd}::timestamptz,
          'consumer'
        )
        ON CONFLICT (id) DO UPDATE SET status = 'active', plan_id = 'premium', plan_version = EXCLUDED.plan_version
      `;
    }

    // 6. Lessons (2 completed recent wins + EN Cloud Coach in-progress + AR Cloud Coach in-progress)
    for (const s of plan.sessions) {
      await q`
        INSERT INTO lesson_sessions (
          id, tenant_id, learner_id, tutor_sku, subject, status, content_type,
          session_data, xp_earned, duration_seconds, started_at, completed_at
        )
        VALUES (
          ${s.id}::uuid,
          ${plan.tenantId}::uuid,
          ${s.learnerId}::uuid,
          ${s.tutorSku},
          ${s.subject},
          ${s.status},
          'LESSON',
          ${JSON.stringify(s.sessionData)}::jsonb,
          ${s.xpEarned},
          ${s.durationSeconds},
          ${s.startedAt}::timestamp,
          ${s.completedAt}::timestamp
        )
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          session_data = EXCLUDED.session_data,
          xp_earned = EXCLUDED.xp_earned,
          duration_seconds = EXCLUDED.duration_seconds,
          started_at = EXCLUDED.started_at,
          completed_at = EXCLUDED.completed_at
      `;
    }

    // 7. IEP plan + active version + 3 goals + work-sample observations
    await q`
      INSERT INTO sped_iep_plans (
        id, tenant_id, district_id, school_id, learner_id, lifecycle_state, plan_type,
        effective_start, effective_end, annual_review_due, created_by
      )
      VALUES (
        ${plan.iepPlanId}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.learners.en.id}::uuid,
        'active',
        'iep',
        ${plan.planEffectiveStart}::date,
        ${plan.planEffectiveEnd}::date,
        ${plan.annualReviewDue}::date,
        ${plan.adults.teacher.id}::uuid
      )
      ON CONFLICT (id) DO UPDATE SET
        lifecycle_state = 'active',
        effective_start = EXCLUDED.effective_start,
        effective_end = EXCLUDED.effective_end,
        annual_review_due = EXCLUDED.annual_review_due
    `;

    const versionHash = `sha256:${createHash("sha256").update(`store-capture:${plan.iepVersionId}:${captureDate}`).digest("hex")}`;
    await q`
      INSERT INTO sped_iep_versions (
        id, tenant_id, district_id, school_id, learner_id, plan_id, version_number, state,
        content_hash, effective_start, effective_end, reason, activated_at, created_by
      )
      VALUES (
        ${plan.iepVersionId}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.tenantId}::uuid,
        ${plan.learners.en.id}::uuid,
        ${plan.iepPlanId}::uuid,
        1,
        'active',
        ${versionHash},
        ${plan.planEffectiveStart}::date,
        ${plan.planEffectiveEnd}::date,
        'initial',
        ${isoOffset(captureDate, -60, "12:00:00")}::timestamptz,
        ${plan.adults.teacher.id}::uuid
      )
      ON CONFLICT (id) DO UPDATE SET
        state = 'active',
        content_hash = EXCLUDED.content_hash,
        effective_start = EXCLUDED.effective_start,
        effective_end = EXCLUDED.effective_end
    `;

    await q`
      UPDATE sped_iep_plans SET active_version_id = ${plan.iepVersionId}::uuid
      WHERE id = ${plan.iepPlanId}::uuid
    `;

    for (const g of plan.iepGoals) {
      await q`
        INSERT INTO sped_goals (
          id, tenant_id, district_id, school_id, learner_id, plan_id, version_id,
          statement, domain, baseline_statement, target_statement, created_by
        )
        VALUES (
          ${g.id}::uuid,
          ${plan.tenantId}::uuid,
          ${plan.tenantId}::uuid,
          ${plan.tenantId}::uuid,
          ${plan.learners.en.id}::uuid,
          ${plan.iepPlanId}::uuid,
          ${plan.iepVersionId}::uuid,
          ${g.statement},
          ${g.domain},
          ${g.baselineStatement},
          ${g.targetStatement},
          ${plan.adults.teacher.id}::uuid
        )
        ON CONFLICT (id) DO UPDATE SET
          statement = EXCLUDED.statement,
          baseline_statement = EXCLUDED.baseline_statement,
          target_statement = EXCLUDED.target_statement
      `;

      await q`
        INSERT INTO sped_goal_observations (
          id, tenant_id, district_id, school_id, learner_id, plan_id, version_id, goal_id,
          source_kind, instrument, observer_id, observer_role, setting, channel,
          value_raw, value_numerator, value_denominator, normalized_value,
          quality, observed_at, source_event_id, created_by
        )
        VALUES (
          ${g.observation.id}::uuid,
          ${plan.tenantId}::uuid,
          ${plan.tenantId}::uuid,
          ${plan.tenantId}::uuid,
          ${plan.learners.en.id}::uuid,
          ${plan.iepPlanId}::uuid,
          ${plan.iepVersionId}::uuid,
          ${g.id}::uuid,
          'work_sample',
          ${g.observation.instrument},
          ${plan.adults.teacher.id}::uuid,
          'TEACHER',
          'classroom',
          'teacher',
          ${g.observation.valueRaw},
          ${g.observation.valueNumerator},
          ${g.observation.valueDenominator},
          ${g.observation.normalizedValue},
          'high',
          ${g.observation.observedAt}::timestamptz,
          ${g.observation.sourceEventId},
          ${plan.adults.teacher.id}::uuid
        )
        ON CONFLICT (id) DO UPDATE SET
          value_raw = EXCLUDED.value_raw,
          value_numerator = EXCLUDED.value_numerator,
          value_denominator = EXCLUDED.value_denominator,
          normalized_value = EXCLUDED.normalized_value,
          observed_at = EXCLUDED.observed_at
      `;
    }

    // 8. Homework question in Homework Help
    await q`
      INSERT INTO homework_assignments (
        id, learner_id, subject, extracted_text, extracted_problems,
        adapted_problems, homework_mode, status, created_at
      )
      VALUES (
        ${plan.homework.id}::uuid,
        ${plan.homework.learnerId}::uuid,
        ${plan.homework.subject},
        ${plan.homework.extractedText},
        ${JSON.stringify(plan.homework.extractedProblems)}::jsonb,
        ${JSON.stringify(plan.homework.adaptedProblems)}::jsonb,
        ${plan.homework.homeworkMode},
        ${plan.homework.status},
        ${plan.homework.createdAt}::timestamptz
      )
      ON CONFLICT (id) DO UPDATE SET
        extracted_text = EXCLUDED.extracted_text,
        extracted_problems = EXCLUDED.extracted_problems,
        adapted_problems = EXCLUDED.adapted_problems,
        status = EXCLUDED.status,
        created_at = EXCLUDED.created_at
    `;

    // 9. Motivation: badges & gentle streak
    for (const b of plan.badges) {
      await q`
        INSERT INTO badges (id, tenant_id, learner_id, badge_type, name, description, rarity, earned_at)
        VALUES (
          ${b.id}::uuid,
          ${plan.tenantId}::uuid,
          ${plan.learners.en.id}::uuid,
          ${b.badgeType},
          ${b.name},
          ${b.description},
          ${b.rarity},
          ${b.earnedAt}::timestamp
        )
        ON CONFLICT (learner_id, badge_type) DO UPDATE SET
          name = EXCLUDED.name,
          description = EXCLUDED.description,
          earned_at = EXCLUDED.earned_at
      `;
    }

    await q`
      INSERT INTO streaks (id, learner_id, current_streak, longest_streak, last_activity_date, streak_tier, updated_at)
      VALUES (
        ${plan.streak.id}::uuid,
        ${plan.learners.en.id}::uuid,
        ${plan.streak.currentStreak},
        ${plan.streak.longestStreak},
        ${plan.streak.lastActivityDate}::timestamp,
        ${plan.streak.streakTier},
        ${plan.streak.lastActivityDate}::timestamp
      )
      ON CONFLICT (learner_id) DO UPDATE SET
        current_streak = EXCLUDED.current_streak,
        longest_streak = EXCLUDED.longest_streak,
        last_activity_date = EXCLUDED.last_activity_date,
        streak_tier = EXCLUDED.streak_tier,
        updated_at = EXCLUDED.updated_at
    `;
  });

  return plan;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  const password = process.env.STORE_FIXTURE_PASSWORD ?? "";
  const pin = process.env.STORE_FIXTURE_PIN ?? "7391";
  const captureDate = process.env.CAPTURE_DATE ?? "2026-12-14";

  assertNotProduction({ databaseUrl, env: process.env });
  const sql = postgres(databaseUrl, { max: 2 });
  try {
    const seeded = await seedStoreCaptureFixtures({ sql, password, pin, captureDate, databaseUrl });
    console.log(
      `[seed-store-capture-fixtures] OK tenant=${seeded.tenantId} captureDate=${seeded.captureDate} learners=${seeded.learners.en.name} (en), ${seeded.learners.ar.name} (ar) goals=${seeded.iepGoals.length}`,
    );
  } finally {
    await sql.end();
  }
}
