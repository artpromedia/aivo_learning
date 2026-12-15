import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  schools,
  users,
  classrooms,
  integrationConnections,
  externalCourses,
  externalCourseMappings,
  externalTopics,
  externalClassworkItems,
  curriculumVersions,
  curriculumAssignments,
  curriculumSources,
} from "@aivo/db";
import { convergeConfirmedCoursesAfterSync } from "../instructional/convergence.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe("D20 Phase B Proposal 2: post-sync convergence into D16 NEEDS_REVIEW syllabus review", () => {
  it.skipIf(SKIP)(
    "real Postgres: converges CONFIRMED courses into NEEDS_REVIEW draft (zero curriculum_assignments), skips SUGGESTED courses, is idempotent, and isolates tenants",
    async () => {
      const db = createDb(DATABASE_URL!);
      const suffix = crypto.randomUUID().slice(0, 8);
      const [tenantA] = await db.insert(tenants).values({ name: `D20 P2 A ${suffix}` } as any).returning();
      const [tenantB] = await db.insert(tenants).values({ name: `D20 P2 B ${suffix}` } as any).returning();

      const [schoolA] = await db
        .insert(schools)
        .values({ tenantId: tenantA.id, name: `Oak School ${suffix}` } as any)
        .returning();
      const [teacherA] = await db
        .insert(users)
        .values({ tenantId: tenantA.id, email: `t+${suffix}@p2.test`, name: "Ms. Chen", role: "TEACHER" } as any)
        .returning();
      const [classConfirmed] = await db
        .insert(classrooms)
        .values({ tenantId: tenantA.id, schoolId: schoolA.id, teacherId: teacherA.id, name: "5th Math", subject: "math", gradeLevel: "5" } as any)
        .returning();
      const [classSuggested] = await db
        .insert(classrooms)
        .values({ tenantId: tenantA.id, schoolId: schoolA.id, teacherId: teacherA.id, name: "5th Science", subject: "science", gradeLevel: "5" } as any)
        .returning();

      const [connA] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenantA.id,
          connectorId: "canvas",
          connectorName: "Canvas",
          connectorType: "lms",
          status: "active",
          config: { canvasUrl: "https://school.instructure.com" },
        } as any)
        .returning();

      const [courseConfirmed] = await db
        .insert(externalCourses)
        .values({
          tenantId: tenantA.id,
          connectionId: connA.id,
          provider: "canvas",
          externalId: `c-conf-${suffix}`,
          name: "Grade 5 Math",
          courseState: "ACTIVE",
        } as any)
        .returning();

      const [courseSuggested] = await db
        .insert(externalCourses)
        .values({
          tenantId: tenantA.id,
          connectionId: connA.id,
          provider: "canvas",
          externalId: `c-sugg-${suffix}`,
          name: "Grade 5 Science",
          courseState: "ACTIVE",
        } as any)
        .returning();

      await db.insert(externalCourseMappings).values([
        {
          tenantId: tenantA.id,
          externalCourseId: courseConfirmed.id,
          aivoClassId: classConfirmed.id,
          mappingStatus: "CONFIRMED",
          confidence: 1.0,
        },
        {
          tenantId: tenantA.id,
          externalCourseId: courseSuggested.id,
          aivoClassId: classSuggested.id,
          mappingStatus: "AUTO_MATCHED",
          confidence: 0.75,
        },
      ] as any);

      const [topic] = await db
        .insert(externalTopics)
        .values({
          tenantId: tenantA.id,
          connectionId: connA.id,
          externalCourseId: courseConfirmed.id,
          provider: "canvas",
          externalId: `top-1-${suffix}`,
          title: "Unit 1: Fractions",
          position: 1,
        } as any)
        .returning();

      await db.insert(externalClassworkItems).values({
        tenantId: tenantA.id,
        connectionId: connA.id,
        externalCourseId: courseConfirmed.id,
        externalTopicId: topic.id,
        provider: "canvas",
        externalId: `item-1-${suffix}`,
        itemKind: "ASSIGNMENT",
        title: "Equivalent Fractions Practice",
        sourceState: "PUBLISHED",
      } as any);

      try {
        // 1. First post-sync convergence creates ONE NEEDS_REVIEW draft for the CONFIRMED course only
        const run1 = await convergeConfirmedCoursesAfterSync(db, {
          tenantId: tenantA.id,
          connectionId: connA.id,
          syncRunId: crypto.randomUUID(),
        });
        expect(run1.failed, `errors=${JSON.stringify(run1.errors)}`).toBe(0);
        expect(run1.converged).toBe(1);
        expect(run1.draftVersionIds).toHaveLength(1);

        const drafts = await db
          .select()
          .from(curriculumVersions)
          .where(eq(curriculumVersions.tenantId, tenantA.id));
        expect(drafts).toHaveLength(1);
        expect(drafts[0].status).toBe("NEEDS_REVIEW");

        // Zero curriculum_assignments created — teacher must confirm before steering lessons!
        const assignments = await db
          .select()
          .from(curriculumAssignments)
          .where(eq(curriculumAssignments.tenantId, tenantA.id));
        expect(assignments).toHaveLength(0);

        // Source remains unverified
        const sources = await db
          .select()
          .from(curriculumSources)
          .where(eq(curriculumSources.tenantId, tenantA.id));
        expect(sources.every((s: any) => s.verificationStatus === "unverified")).toBe(true);

        // 2. Second post-sync convergence with unchanged items is an idempotent no-op
        const run2 = await convergeConfirmedCoursesAfterSync(db, {
          tenantId: tenantA.id,
          connectionId: connA.id,
          syncRunId: crypto.randomUUID(),
        });
        expect(run2.converged).toBe(0);
        expect(run2.unchanged).toBe(1);

        // 3. Cross-tenant call with tenantB sees 0 courses and creates 0 drafts
        const runB = await convergeConfirmedCoursesAfterSync(db, {
          tenantId: tenantB.id,
          connectionId: connA.id,
        });
        expect(runB.converged).toBe(0);
        expect(runB.unchanged).toBe(0);
      } finally {
        await db.delete(curriculumVersions).where(eq(curriculumVersions.tenantId, tenantA.id)).catch(() => {});
        await db.delete(curriculumSources).where(eq(curriculumSources.tenantId, tenantA.id)).catch(() => {});
        await db.delete(externalClassworkItems).where(eq(externalClassworkItems.tenantId, tenantA.id)).catch(() => {});
        await db.delete(externalTopics).where(eq(externalTopics.tenantId, tenantA.id)).catch(() => {});
        await db.delete(externalCourseMappings).where(eq(externalCourseMappings.tenantId, tenantA.id)).catch(() => {});
        await db.delete(externalCourses).where(eq(externalCourses.tenantId, tenantA.id)).catch(() => {});
        await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantA.id)).catch(() => {});
        await db.delete(classrooms).where(eq(classrooms.tenantId, tenantA.id)).catch(() => {});
        await db.delete(users).where(eq(users.tenantId, tenantA.id)).catch(() => {});
        await db.delete(schools).where(eq(schools.tenantId, tenantA.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantA.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantB.id)).catch(() => {});
        await closeDb(db);
      }
    },
  );
});
