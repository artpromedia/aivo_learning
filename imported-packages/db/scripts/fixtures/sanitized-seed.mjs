/**
 * sanitized-seed.mjs — deterministic, production-SHAPED, fully synthetic
 * dataset for the migration-cycle job (packages/db chain).
 *
 * Models what a real deployment looks like — multiple tenants of different
 * types, schools/classrooms, users in several roles, learners with parent +
 * user FKs, billing subscriptions, tutor entitlements, lesson/problem
 * sessions, homework, and append-only audit rows — WITHOUT any real data:
 * every name/email is synthetic (@example.com / RFC 2606), every id is a
 * deterministic sha256-derived UUID, every timestamp is pinned. Running the
 * seed twice on two databases produces byte-identical rows.
 *
 * The seeder (cycle-lib seedFixtures) adapts to the LIVE schema at the
 * baseline depth: columns that don't exist yet are dropped, required columns
 * not covered here are synthesized deterministically, enum values are
 * validated against live labels. Tables absent at the baseline are skipped
 * and reported.
 *
 * NO REAL PII may ever be added to this file — it exists so CI never needs a
 * production dump.
 */
import { uuidOf } from "../lib/cycle-lib.mjs";

const T0 = "2026-01-10T08:00:00.000Z"; // pinned timestamps (deterministic)
const T1 = "2026-01-11T09:30:00.000Z";
const T2 = "2026-01-12T10:45:00.000Z";

// Deterministic ids, reused across tables so FKs line up.
export const IDS = {
  tenantFamily: uuidOf("tenant:family"),
  tenantSchool: uuidOf("tenant:school"),
  tenantDistrict: uuidOf("tenant:district"),
  school1: uuidOf("school:1"),
  school2: uuidOf("school:2"),
  classroom1: uuidOf("classroom:1"),
  classroom2: uuidOf("classroom:2"),
  parent1: uuidOf("user:parent1"),
  parent2: uuidOf("user:parent2"),
  teacher1: uuidOf("user:teacher1"),
  teacher2: uuidOf("user:teacher2"),
  schoolAdmin: uuidOf("user:school-admin"),
  districtAdmin: uuidOf("user:district-admin"),
  learnerUser1: uuidOf("user:learner1"),
  learnerUser2: uuidOf("user:learner2"),
  learnerUser3: uuidOf("user:learner3"),
  learner1: uuidOf("learner:1"),
  learner2: uuidOf("learner:2"),
  learner3: uuidOf("learner:3"),
  subFamily: uuidOf("subscription:family"),
  subDistrict: uuidOf("subscription:district"),
  tutorSub1: uuidOf("tutor-subscription:1"),
  lesson1: uuidOf("lesson-session:1"),
  lesson2: uuidOf("lesson-session:2"),
  problem1: uuidOf("problem-session:1"),
  problem2: uuidOf("problem-session:2"),
  homework1: uuidOf("homework:1"),
  audit1: uuidOf("audit:1"),
  audit2: uuidOf("audit:2"),
  adminAudit1: uuidOf("admin-audit:1"),
  districtLog1: uuidOf("district-log:1"),
};

const user = (id, tenantId, email, name, role, extra = {}) => ({
  id,
  tenant_id: tenantId,
  email,
  name,
  role,
  email_verified: true,
  created_at: T0,
  updated_at: T0,
  ...extra,
});

/**
 * Ordered (FK-dependency-safe) fixture list.
 * Every value is synthetic. Multi-tenant on purpose: cross-tenant integrity
 * violations after a migration show up as FK/row-count failures.
 */
export function buildSanitizedFixtures() {
  return [
    {
      table: "tenants",
      rows: [
        {
          id: IDS.tenantFamily,
          name: "Sanitized Family Tenant",
          type: "B2C_FAMILY",
          settings: { sanitized: true },
          created_at: T0,
          updated_at: T0,
        },
        {
          id: IDS.tenantSchool,
          name: "Sanitized School Tenant",
          type: "B2B_SCHOOL",
          settings: { sanitized: true },
          created_at: T0,
          updated_at: T0,
        },
        {
          id: IDS.tenantDistrict,
          name: "Sanitized District Tenant",
          type: "B2B_DISTRICT",
          settings: { sanitized: true },
          created_at: T0,
          updated_at: T0,
        },
      ],
    },
    {
      table: "schools",
      rows: [
        {
          id: IDS.school1,
          tenant_id: IDS.tenantDistrict,
          name: "Synthetic Elementary",
          city: "Testville",
          state: "TS",
          created_at: T0,
          updated_at: T0,
        },
        {
          id: IDS.school2,
          tenant_id: IDS.tenantDistrict,
          name: "Synthetic Middle School",
          city: "Testville",
          state: "TS",
          created_at: T0,
          updated_at: T0,
        },
      ],
    },
    {
      table: "users",
      rows: [
        user(IDS.parent1, IDS.tenantFamily, "parent1@example.com", "Sanitized Parent One", "PARENT"),
        user(IDS.parent2, IDS.tenantDistrict, "parent2@example.com", "Sanitized Parent Two", "PARENT"),
        user(IDS.teacher1, IDS.tenantSchool, "teacher1@example.com", "Sanitized Teacher One", "TEACHER", {
          school_id: null,
        }),
        user(IDS.teacher2, IDS.tenantDistrict, "teacher2@example.com", "Sanitized Teacher Two", "TEACHER", {
          school_id: IDS.school1,
        }),
        user(IDS.schoolAdmin, IDS.tenantSchool, "school.admin@example.com", "Sanitized School Admin", "SCHOOL_ADMIN"),
        user(IDS.districtAdmin, IDS.tenantDistrict, "district.admin@example.com", "Sanitized District Admin", "DISTRICT_ADMIN"),
        user(IDS.learnerUser1, IDS.tenantFamily, "learner1@example.com", "Sanitized Learner One", "LEARNER"),
        user(IDS.learnerUser2, IDS.tenantDistrict, "learner2@example.com", "Sanitized Learner Two", "LEARNER"),
        user(IDS.learnerUser3, IDS.tenantDistrict, "learner3@example.com", "Sanitized Learner Three", "LEARNER"),
      ],
    },
    {
      table: "classrooms",
      rows: [
        {
          id: IDS.classroom1,
          school_id: IDS.school1,
          tenant_id: IDS.tenantDistrict,
          name: "Room 101 (synthetic)",
          grade_level: "3",
          subject: "math",
          teacher_id: IDS.teacher2,
          created_at: T0,
        },
        {
          id: IDS.classroom2,
          school_id: IDS.school2,
          tenant_id: IDS.tenantDistrict,
          name: "Room 202 (synthetic)",
          grade_level: "6",
          subject: "reading",
          teacher_id: null,
          created_at: T0,
        },
      ],
    },
    {
      table: "learners",
      rows: [
        {
          id: IDS.learner1,
          tenant_id: IDS.tenantFamily,
          user_id: IDS.learnerUser1,
          parent_id: IDS.parent1,
          name: "Sanitized Learner One",
          grade_level: "3",
          created_at: T0,
          updated_at: T0,
        },
        {
          id: IDS.learner2,
          tenant_id: IDS.tenantDistrict,
          user_id: IDS.learnerUser2,
          parent_id: IDS.parent2,
          name: "Sanitized Learner Two",
          grade_level: "6",
          school_id: IDS.school1,
          created_at: T0,
          updated_at: T0,
        },
        {
          id: IDS.learner3,
          tenant_id: IDS.tenantDistrict,
          user_id: IDS.learnerUser3,
          parent_id: IDS.parent2,
          name: "Sanitized Learner Three",
          grade_level: "6",
          school_id: IDS.school2,
          created_at: T0,
          updated_at: T0,
        },
      ],
    },
    {
      table: "subscriptions",
      rows: [
        {
          id: IDS.subFamily,
          tenant_id: IDS.tenantFamily,
          user_id: IDS.parent1,
          plan: "family_monthly",
          status: "ACTIVE",
          stripe_subscription_id: "sub_sanitized_family_1",
          created_at: T0,
          updated_at: T1,
        },
        {
          id: IDS.subDistrict,
          tenant_id: IDS.tenantDistrict,
          user_id: IDS.districtAdmin,
          plan: "district_annual",
          status: "TRIALING",
          created_at: T0,
          updated_at: T1,
        },
      ],
    },
    {
      table: "tutor_subscriptions",
      rows: [
        {
          id: IDS.tutorSub1,
          tenant_id: IDS.tenantFamily,
          user_id: IDS.parent1,
          tutor_sku: "tutor_math_k5",
          status: "active",
          activated_at: T1,
        },
      ],
    },
    {
      table: "lesson_sessions",
      rows: [
        {
          id: IDS.lesson1,
          tenant_id: IDS.tenantFamily,
          learner_id: IDS.learner1,
          tutor_sku: "tutor_math_k5",
          subject: "math",
        },
        {
          id: IDS.lesson2,
          tenant_id: IDS.tenantDistrict,
          learner_id: IDS.learner2,
          tutor_sku: "tutor_reading_35",
          subject: "reading",
        },
      ],
    },
    {
      table: "problem_sessions",
      rows: [
        {
          id: IDS.problem1,
          tenant_id: IDS.tenantFamily,
          learner_id: IDS.learner1,
          subject: "math",
          skill_code: "3.OA.A.1",
          source: "lesson",
          status: "completed",
          started_at: T1,
          completed_at: T2,
          created_at: T1,
          updated_at: T2,
        },
        {
          id: IDS.problem2,
          tenant_id: IDS.tenantDistrict,
          learner_id: IDS.learner2,
          subject: "reading",
          skill_code: "RL.6.1",
          source: "homework",
          status: "active",
          started_at: T2,
          created_at: T2,
          updated_at: T2,
        },
      ],
    },
    {
      table: "homework_assignments",
      rows: [
        {
          id: IDS.homework1,
          learner_id: IDS.learner1,
          subject: "math",
          homework_mode: "practice",
          extracted_problems: [],
          adapted_problems: [],
          created_at: T1,
        },
      ],
    },
    // Append-only audit surfaces: INSERT only (0005 triggers forbid
    // UPDATE/DELETE — the cycle proves rollback/upgrade preserves them).
    {
      table: "audit_events",
      rows: [
        {
          id: IDS.audit1,
          tenant_id: IDS.tenantFamily,
          user_id: IDS.parent1,
          event_type: "sanitized.seed.event",
          resource_type: "learner",
          resource_id: IDS.learner1,
          details: { sanitized: true },
          created_at: T1,
        },
        {
          id: IDS.audit2,
          tenant_id: IDS.tenantDistrict,
          user_id: IDS.districtAdmin,
          event_type: "sanitized.seed.event",
          resource_type: "school",
          resource_id: IDS.school1,
          details: { sanitized: true },
          created_at: T2,
        },
      ],
    },
    {
      table: "admin_audit_log",
      rows: [
        {
          id: IDS.adminAudit1,
          action: "sanitized.admin.action",
          actor_id: IDS.districtAdmin,
          actor_email: "district.admin@example.com",
          actor_role: "DISTRICT_ADMIN",
          resource_type: "tenant",
          resource_id: IDS.tenantDistrict,
          tenant_id: IDS.tenantDistrict,
          created_at: T2,
        },
      ],
    },
    {
      table: "district_activity_log",
      rows: [
        {
          id: IDS.districtLog1,
          tenant_id: IDS.tenantDistrict,
          action: "sanitized.district.activity",
          actor_id: IDS.districtAdmin,
          actor_name: "Sanitized District Admin",
          resource_type: "learner",
          resource_id: IDS.learner2,
          created_at: T2,
        },
      ],
    },
  ];
}

/**
 * Small deterministic fixture for the apps/web drizzle journal (its own
 * database + schema — text ids, tables like learners/people/learner_profiles).
 * Seeds the long-lived core web tables; the seeder skips any that don't exist
 * at the chosen baseline depth.
 */
export function buildWebSanitizedFixtures() {
  const tenant = "tenant-sanitized";
  const guardian = "person-sanitized-guardian";
  const teacher = "person-sanitized-teacher";
  const learnerA = "learner-sanitized-a";
  const learnerB = "learner-sanitized-b";
  return [
    {
      table: "people",
      rows: [
        {
          id: guardian,
          tenant_id: tenant,
          name: "Sanitized Guardian",
          email: "guardian@example.com",
          role: "guardian",
          created_at: T0,
        },
        {
          id: teacher,
          tenant_id: tenant,
          name: "Sanitized Teacher",
          email: "teacher@example.com",
          role: "teacher",
          created_at: T0,
        },
      ],
    },
    {
      table: "learners",
      rows: [
        {
          id: learnerA,
          tenant_id: tenant,
          first_name: "Sanitized",
          last_name: "Learner A",
          grade: "3",
          created_at: T0,
          updated_at: T0,
        },
        {
          id: learnerB,
          tenant_id: tenant,
          first_name: "Sanitized",
          last_name: "Learner B",
          grade: "6",
          created_at: T0,
          updated_at: T0,
        },
      ],
    },
    {
      table: "learner_profiles",
      rows: [
        {
          id: "profile-sanitized-a",
          tenant_id: tenant,
          learner_id: learnerA,
          profile_text: "synthetic profile",
          facts: { sanitized: true },
          created_at: T1,
          updated_at: T1,
        },
      ],
    },
    {
      table: "learner_interactions",
      rows: [
        {
          id: "interaction-sanitized-1",
          tenant_id: tenant,
          learner_id: learnerA,
          subject: "math",
          action: "lesson.step",
          created_at: T1,
        },
      ],
    },
    {
      table: "consents",
      rows: [
        {
          id: "consent-sanitized-1",
          tenant_id: tenant,
          learner_id: learnerA,
          guardian_id: guardian,
          scope: "ai_tutoring",
          status: "granted",
          granted_at: T1,
          created_at: T1,
        },
      ],
    },
  ];
}
