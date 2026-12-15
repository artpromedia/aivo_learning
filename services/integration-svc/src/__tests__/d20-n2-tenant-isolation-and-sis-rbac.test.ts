import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import Fastify from "fastify";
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
} from "@aivo/db";
import { suggestCourseMappings } from "../instructional/matching.js";
import { registerSisRoutes } from "../routes/sis.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe("D20 N2: tenant isolation in course matching (IN-17) & role check on POST /api/sis/import-export (IN-9)", () => {
  it("POST /api/sis/import-export refuses non-admin roles with 403 and allows DISTRICT_ADMIN and PLATFORM_ADMIN", async () => {
    const prevFlag = process.env.AIVO_FEATURE_SIS_SYNC;
    process.env.AIVO_FEATURE_SIS_SYNC = "true";
    try {
      const makeApp = async (role: string | null) => {
        const app = Fastify();
        app.addHook("preHandler", async (req: any) => {
          req.enterpriseContext = {
            tenant: { tenantId: "tenant-1", role },
            actorId: "actor-1",
          };
        });
        registerSisRoutes(app, { db: null });
        await app.ready();
        return app;
      };

      const payload = {
        vendor: "clever" as const,
        export: { schools: [], teachers: [], students: [], classes: [], enrollments: [] },
      };

      for (const deniedRole of ["TEACHER", "PARENT", "LEARNER", "SCHOOL_ADMIN", "MARKETING", null]) {
        const app = await makeApp(deniedRole);
        const res = await app.inject({ method: "POST", url: "/api/sis/import-export", payload });
        expect(res.statusCode, `role=${String(deniedRole)} must be refused`).toBe(403);
        await app.close();
      }

      for (const allowedRole of ["DISTRICT_ADMIN", "PLATFORM_ADMIN"]) {
        const app = await makeApp(allowedRole);
        const res = await app.inject({ method: "POST", url: "/api/sis/import-export", payload });
        expect(res.statusCode, `role=${allowedRole} must be allowed`).toBe(200);
        await app.close();
      }
    } finally {
      if (prevFlag === undefined) delete process.env.AIVO_FEATURE_SIS_SYNC;
      else process.env.AIVO_FEATURE_SIS_SYNC = prevFlag;
    }
  });

  it.skipIf(SKIP)(
    "suggestCourseMappings (real Postgres) never scores or names another tenant's classroom",
    async () => {
      const db = createDb(DATABASE_URL!);
      const suffix = crypto.randomBytes(4).toString("hex");
      const [tenantA] = await db
        .insert(tenants)
        .values({ name: `D20 N2 Tenant A ${suffix}`, type: "B2B_DISTRICT" } as any)
        .returning();
      const [tenantB] = await db
        .insert(tenants)
        .values({ name: `D20 N2 Tenant B ${suffix}`, type: "B2B_DISTRICT" } as any)
        .returning();
      const [schoolA] = await db
        .insert(schools)
        .values({ tenantId: tenantA.id, name: `School A ${suffix}` } as any)
        .returning();
      const [schoolB] = await db
        .insert(schools)
        .values({ tenantId: tenantB.id, name: `School B ${suffix}` } as any)
        .returning();
      const [teacherA] = await db
        .insert(users)
        .values({ tenantId: tenantA.id, email: `ta+${suffix}@a.test`, name: "Teacher A", role: "TEACHER" } as any)
        .returning();
      const [teacherB] = await db
        .insert(users)
        .values({ tenantId: tenantB.id, email: `tb+${suffix}@b.test`, name: "Teacher B", role: "TEACHER" } as any)
        .returning();

      const secretOtherTenantClassName = `Secret Quantum Honors ${suffix}`;
      const [classA] = await db
        .insert(classrooms)
        .values({
          tenantId: tenantA.id,
          schoolId: schoolA.id,
          teacherId: teacherA.id,
          name: "Reading Workshop",
          gradeLevel: "5",
        } as any)
        .returning();
      const [classB] = await db
        .insert(classrooms)
        .values({
          tenantId: tenantB.id,
          schoolId: schoolB.id,
          teacherId: teacherB.id,
          name: secretOtherTenantClassName,
          gradeLevel: "5",
        } as any)
        .returning();

      const [connA] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenantA.id,
          connectorId: "google-classroom",
          connectorName: "Google Classroom",
          connectorType: "lms",
          status: "active",
        } as any)
        .returning();

      // External course in Tenant A has the EXACT same name as Tenant B's classroom.
      const [courseA] = await db
        .insert(externalCourses)
        .values({
          tenantId: tenantA.id,
          connectionId: connA.id,
          provider: "GOOGLE_CLASSROOM",
          externalId: `gc-course-${suffix}`,
          name: secretOtherTenantClassName,
          gradeLevels: ["5"],
        } as any)
        .returning();

      try {
        await suggestCourseMappings(db, { id: connA.id, tenantId: tenantA.id });
        const mappings = await db
          .select()
          .from(externalCourseMappings)
          .where(eq(externalCourseMappings.externalCourseId, courseA.id));

        for (const m of mappings) {
          expect(m.classroomId, "Tenant B classroom must never be suggested for Tenant A").not.toBe(classB.id);
          const serialized = JSON.stringify(m);
          expect(serialized).not.toContain(classB.id);
          // Even if the course name itself equals secretOtherTenantClassName, no evidence may reference Tenant B's class
          expect(serialized).not.toContain(`vs class "${secretOtherTenantClassName}"`);
        }
        // Only Tenant A's classroom (if scored at all) is eligible
        for (const m of mappings) {
          if (m.classroomId) expect(m.classroomId).toBe(classA.id);
        }
      } finally {
        await db.delete(externalCourseMappings).where(eq(externalCourseMappings.externalCourseId, courseA.id));
        await db.delete(externalCourses).where(eq(externalCourses.id, courseA.id));
        await db.delete(integrationConnections).where(eq(integrationConnections.id, connA.id));
        await db.delete(classrooms).where(eq(classrooms.id, classA.id));
        await db.delete(classrooms).where(eq(classrooms.id, classB.id));
        await db.delete(users).where(eq(users.id, teacherA.id));
        await db.delete(users).where(eq(users.id, teacherB.id));
        await db.delete(schools).where(eq(schools.id, schoolA.id));
        await db.delete(schools).where(eq(schools.id, schoolB.id));
        await db.delete(tenants).where(eq(tenants.id, tenantA.id));
        await db.delete(tenants).where(eq(tenants.id, tenantB.id));
        await closeDb(db);
      }
    },
  );
});
