/**
 * Staging synthetic personas (P1–P5) seed & reset service (D-02 / INFRA-0 item 5).
 *
 * Backs the staging-only triple-gated fixture routes:
 *   POST /api/__test__/personas/seed   → /api/e2e-fixtures/personas/seed
 *   POST /api/__test__/personas/reset  → /api/e2e-fixtures/personas/reset
 *
 * Safety invariants:
 *   1. Refuses any payload without `syntheticOnly: true`.
 *   2. Validates every tenant, user, class, and learner ID as RFC 4122 UUID
 *      (so downstream Zod `.uuid()` routes like deletion and D2 placement
 *      consent never reject seeded IDs).
 *   3. `reset` deletes ONLY rows belonging to the manifest's synthetic tenant
 *      IDs — never touches real or unrelated tenant data.
 *   4. Writes an audit entry via `appendAudit` for every seeded tenant.
 */
import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface StagingPersonaLearnerSpec {
  learnerId: string;
  displayName: string;
  enrolledGrade: string;
  functioningLevel?: string;
  slpCaseload?: boolean;
  responseModes?: string[];
  subjectLevels?: Record<string, string>;
  interests?: string[];
  iep?: { active?: boolean; accommodations?: string[] };
  thirdPartyAiConsent?: boolean;
}

export interface StagingPersonaStaffSpec {
  userId: string;
  email: string;
  role: string;
}

export interface StagingPersonasManifest {
  schemaVersion: string;
  syntheticOnly: boolean;
  testBridgeTenants?: string[];
  personas: {
    P1: {
      tenantId: string;
      planTier?: string;
      guardian: { userId: string; email: string; locale?: string };
      learner: StagingPersonaLearnerSpec;
    };
    P2: {
      tenantId: string;
      planTier?: string;
      seatsPurchased?: number;
      staff: Record<string, StagingPersonaStaffSpec>;
      classRoster: {
        classId: string;
        teacherId: string;
        learnerCount: number;
        learners: StagingPersonaLearnerSpec[];
      };
      slpCaseloadCount: number;
    };
    P3: {
      sponsorTenantId: string;
      familyTenantId: string;
      sponsorTier?: string;
      seatPoolSize?: number;
      voucherCode?: string;
      guardian: { userId: string; email: string; locale?: string };
      caregiverInviteEmail?: string;
      learner: StagingPersonaLearnerSpec;
    };
    P4: {
      tenantId: string;
      learner: StagingPersonaLearnerSpec;
    };
    P5: {
      tenantId: string;
      planTier?: string;
      guardian: { userId: string; email: string; locale?: string };
      learners: StagingPersonaLearnerSpec[];
    };
  };
}

export interface PersonaSeedSummary {
  ok: true;
  mode: "seed" | "reset";
  schemaVersion: string;
  syntheticOnly: true;
  seeded: {
    tenants: number;
    people: number;
    learners: number;
    teacherLinks: number;
    planAssignments: number;
  };
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

function splitName(displayName: string): { firstName: string; lastName: string } {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Synthetic", lastName: "Learner" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "Synthetic" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function normalizeGradeLabel(raw: string): string {
  const m = String(raw ?? "").match(/(\d{1,2})/);
  return m ? `Grade ${m[1]}` : raw || "Grade 5";
}

function normalizePlanId(raw: string | undefined): string {
  const v = String(raw ?? "").toLowerCase();
  if (v.includes("premium")) return "premium";
  if (v.includes("enterprise") || v.includes("district")) return "enterprise";
  if (v.includes("pro")) return "pro";
  return "free";
}

function normalizeRole(raw: string): string {
  const v = String(raw ?? "").toLowerCase();
  if (v === "case_manager") return "sped_lead";
  return v || "teacher";
}

export function validateStagingPersonasPayload(
  raw: unknown,
): { ok: true; manifest: StagingPersonasManifest } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") {
    return { ok: false, errors: ["payload must be a JSON object"] };
  }
  const m = raw as Partial<StagingPersonasManifest>;
  if (m.syntheticOnly !== true) {
    errors.push("syntheticOnly must be true");
  }
  const p = m.personas;
  if (!p || typeof p !== "object") {
    return { ok: false, errors: [...errors, "personas object is required"] };
  }
  const check = (value: unknown, label: string) => {
    if (!isUuid(value)) errors.push(`${label} must be a valid UUID`);
  };
  for (const tid of m.testBridgeTenants ?? []) check(tid, "testBridgeTenants[]");

  if (!p.P1) errors.push("missing P1");
  else {
    check(p.P1.tenantId, "P1.tenantId");
    check(p.P1.guardian?.userId, "P1.guardian.userId");
    check(p.P1.learner?.learnerId, "P1.learner.learnerId");
  }

  if (!p.P2) errors.push("missing P2");
  else {
    check(p.P2.tenantId, "P2.tenantId");
    check(p.P2.classRoster?.classId, "P2.classRoster.classId");
    check(p.P2.classRoster?.teacherId, "P2.classRoster.teacherId");
    for (const [key, staff] of Object.entries(p.P2.staff ?? {})) {
      check(staff?.userId, `P2.staff.${key}.userId`);
    }
    for (const [idx, learner] of (p.P2.classRoster?.learners ?? []).entries()) {
      check(learner?.learnerId, `P2.classRoster.learners[${idx}].learnerId`);
    }
  }

  if (!p.P3) errors.push("missing P3");
  else {
    check(p.P3.sponsorTenantId, "P3.sponsorTenantId");
    check(p.P3.familyTenantId, "P3.familyTenantId");
    check(p.P3.guardian?.userId, "P3.guardian.userId");
    check(p.P3.learner?.learnerId, "P3.learner.learnerId");
  }

  if (!p.P4) errors.push("missing P4");
  else {
    check(p.P4.tenantId, "P4.tenantId");
    check(p.P4.learner?.learnerId, "P4.learner.learnerId");
  }

  if (!p.P5) errors.push("missing P5");
  else {
    check(p.P5.tenantId, "P5.tenantId");
    check(p.P5.guardian?.userId, "P5.guardian.userId");
    for (const [idx, learner] of (p.P5.learners ?? []).entries()) {
      check(learner?.learnerId, `P5.learners[${idx}].learnerId`);
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, manifest: m as StagingPersonasManifest };
}

export async function applyStagingPersonas(
  db: Db,
  manifest: StagingPersonasManifest,
  mode: "seed" | "reset",
): Promise<PersonaSeedSummary> {
  const { P1, P2, P3, P4, P5 } = manifest.personas;

  const tenantRows = [
    { id: P1.tenantId, name: "P1 Synthetic Family (ES)", type: "family", plan: normalizePlanId(P1.planTier) },
    { id: P2.tenantId, name: "P2 Synthetic District", type: "district", plan: normalizePlanId(P2.planTier) },
    { id: P3.sponsorTenantId, name: "P3 Synthetic Foundation Sponsor", type: "district", plan: normalizePlanId(P3.sponsorTier) },
    { id: P3.familyTenantId, name: "P3 Synthetic Sponsored Family", type: "family", plan: normalizePlanId(P3.sponsorTier) },
    { id: P5.tenantId, name: "P5 Synthetic Leaving Family", type: "family", plan: normalizePlanId(P5.planTier) },
  ];
  const syntheticTenantIds = tenantRows.map((t) => t.id);

  const peopleRows = [
    { id: P1.guardian.userId, tenantId: P1.tenantId, name: "P1 Guardian (Synthetic)", email: P1.guardian.email, role: "parent", avatarColor: "#10B981" },
    ...Object.entries(P2.staff).map(([key, staff]) => ({
      id: staff.userId,
      tenantId: P2.tenantId,
      name: `P2 ${key} (Synthetic)`,
      email: staff.email,
      role: normalizeRole(staff.role),
      avatarColor: "#0D9488",
    })),
    { id: P3.guardian.userId, tenantId: P3.familyTenantId, name: "P3 Guardian (Synthetic)", email: P3.guardian.email, role: "parent", avatarColor: "#6366F1" },
    { id: P5.guardian.userId, tenantId: P5.tenantId, name: "P5 Guardian (Synthetic)", email: P5.guardian.email, role: "parent", avatarColor: "#F59E0B" },
  ];

  // P4 shares P2 student 30's learnerId — merge P4's NON_VERBAL attributes cleanly.
  const p2LearnersById = new Map<string, StagingPersonaLearnerSpec>();
  for (const l of P2.classRoster.learners) {
    p2LearnersById.set(l.learnerId, l);
  }
  p2LearnersById.set(P4.learner.learnerId, {
    ...(p2LearnersById.get(P4.learner.learnerId) ?? {}),
    ...P4.learner,
  });

  const learnerRows = [
    (() => {
      const { firstName, lastName } = splitName(P1.learner.displayName);
      return {
        id: P1.learner.learnerId,
        tenantId: P1.tenantId,
        firstName,
        lastName,
        grade: normalizeGradeLabel(P1.learner.enrolledGrade),
        functioningLevel: P1.learner.functioningLevel ?? "STANDARD",
        guardianIds: [P1.guardian.userId],
        preferredLanguage: P1.guardian.locale ?? "es",
      };
    })(),
    ...[...p2LearnersById.values()].map((l) => {
      const { firstName, lastName } = splitName(l.displayName);
      return {
        id: l.learnerId,
        tenantId: P2.tenantId,
        firstName,
        lastName,
        grade: normalizeGradeLabel(l.enrolledGrade),
        functioningLevel: l.functioningLevel ?? "STANDARD",
        guardianIds: [] as string[],
        preferredLanguage: "en",
      };
    }),
    (() => {
      const { firstName, lastName } = splitName(P3.learner.displayName);
      return {
        id: P3.learner.learnerId,
        tenantId: P3.familyTenantId,
        firstName,
        lastName,
        grade: normalizeGradeLabel(P3.learner.enrolledGrade),
        functioningLevel: P3.learner.functioningLevel ?? "STANDARD",
        guardianIds: [P3.guardian.userId],
        preferredLanguage: P3.guardian.locale ?? "en",
      };
    })(),
    ...P5.learners.map((l) => {
      const { firstName, lastName } = splitName(l.displayName);
      return {
        id: l.learnerId,
        tenantId: P5.tenantId,
        firstName,
        lastName,
        grade: normalizeGradeLabel(l.enrolledGrade),
        functioningLevel: l.functioningLevel ?? "STANDARD",
        guardianIds: [P5.guardian.userId],
        preferredLanguage: P5.guardian.locale ?? "en",
      };
    }),
  ];

  const teacherLinks = [...p2LearnersById.values()].map((l) => ({
    tenantId: P2.tenantId,
    learnerId: l.learnerId,
    teacherId: P2.classRoster.teacherId,
    status: "ACCEPTED",
    source: "district",
    classroomId: P2.classRoster.classId,
  }));

  const planAssignments = [
    { tenantId: P1.tenantId, learnerId: P1.learner.learnerId, planId: normalizePlanId(P1.planTier) },
    ...[...p2LearnersById.values()].map((l) => ({
      tenantId: P2.tenantId,
      learnerId: l.learnerId,
      planId: normalizePlanId(P2.planTier),
    })),
    { tenantId: P3.familyTenantId, learnerId: P3.learner.learnerId, planId: normalizePlanId(P3.sponsorTier) },
    ...P5.learners.map((l) => ({
      tenantId: P5.tenantId,
      learnerId: l.learnerId,
      planId: normalizePlanId(P5.planTier),
    })),
  ];

  await db.transaction(async (tx) => {
    if (mode === "reset") {
      await tx.delete(s.learnerPlanAssignments).where(inArray(s.learnerPlanAssignments.tenantId, syntheticTenantIds));
      await tx.delete(s.learnerTeachers).where(inArray(s.learnerTeachers.tenantId, syntheticTenantIds));
      await tx.delete(s.brainStates).where(inArray(s.brainStates.tenantId, syntheticTenantIds));
      await tx.delete(s.learnerBaselines).where(inArray(s.learnerBaselines.tenantId, syntheticTenantIds));
      await tx.delete(s.learnerAssessments).where(inArray(s.learnerAssessments.tenantId, syntheticTenantIds));
      await tx.delete(s.learners).where(inArray(s.learners.tenantId, syntheticTenantIds));
      await tx.delete(s.people).where(inArray(s.people.tenantId, syntheticTenantIds));
    }

    for (const t of tenantRows) {
      await tx
        .insert(s.tenants)
        .values(t)
        .onConflictDoUpdate({
          target: s.tenants.id,
          set: { name: t.name, type: t.type, plan: t.plan },
        });
    }

    for (const person of peopleRows) {
      await tx
        .insert(s.people)
        .values(person)
        .onConflictDoUpdate({
          target: s.people.id,
          set: {
            tenantId: person.tenantId,
            name: person.name,
            email: person.email,
            role: person.role,
          },
        });
    }

    for (const learner of learnerRows) {
      await tx
        .insert(s.learners)
        .values(learner)
        .onConflictDoUpdate({
          target: s.learners.id,
          set: {
            tenantId: learner.tenantId,
            firstName: learner.firstName,
            lastName: learner.lastName,
            grade: learner.grade,
            functioningLevel: learner.functioningLevel,
            guardianIds: learner.guardianIds,
            preferredLanguage: learner.preferredLanguage,
            updatedAt: new Date(),
          },
        });
    }

    // Replace P2 teacher links idempotently so repeated seed calls never duplicate rows.
    await tx.delete(s.learnerTeachers).where(eq(s.learnerTeachers.tenantId, P2.tenantId));
    if (teacherLinks.length > 0) {
      await tx.insert(s.learnerTeachers).values(teacherLinks);
    }

    for (const assignment of planAssignments) {
      await tx
        .insert(s.learnerPlanAssignments)
        .values({
          tenantId: assignment.tenantId,
          learnerId: assignment.learnerId,
          planId: assignment.planId,
          status: "active",
          subscriptionId: "",
          gatewayRef: "",
          source: "e2e-persona-fixture",
        })
        .onConflictDoUpdate({
          target: [s.learnerPlanAssignments.tenantId, s.learnerPlanAssignments.learnerId],
          set: {
            planId: assignment.planId,
            status: "active",
            canceledAt: null,
            source: "e2e-persona-fixture",
            updatedAt: new Date(),
          },
        });
    }
  });

  for (const tid of syntheticTenantIds) {
    await appendAudit(db, {
      tenantId: tid,
      actorRole: "system",
      action: mode === "reset" ? "e2e_fixture_personas_reset" : "e2e_fixture_personas_seed",
      resource: `fixture/personas/${mode}`,
      subjectId: tid,
      details: {
        schemaVersion: manifest.schemaVersion,
        syntheticOnly: true,
        mode,
      },
    });
  }

  return {
    ok: true,
    mode,
    schemaVersion: manifest.schemaVersion,
    syntheticOnly: true,
    seeded: {
      tenants: tenantRows.length,
      people: peopleRows.length,
      learners: learnerRows.length,
      teacherLinks: teacherLinks.length,
      planAssignments: planAssignments.length,
    },
  };
}
