import { describe, it, expect, vi } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { eq, sql } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  schools,
  users,
  learners,
  classrooms,
  classroomEnrollments,
  integrationConnections,
  integrationSyncLogs,
  externalCourses,
  externalCourseMappings,
  externalClassworkItems,
  externalLearnerAssignments,
  integrationRosterMappings,
} from "@aivo/db";
import { registerConnectorRoutes, buildGoogleClassroomOAuthScopes } from "../routes/connectors.js";
import { canvasInstructional, mapCanvasAssignment } from "../instructional/canvas.js";
import { resolveLearnerAssignments } from "../instructional/ingest.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe("D20 N8: four small integration fixes", () => {
  it("N8.4 (IN-15): Google Classroom OAuth scopes do not request unused announcements.readonly", () => {
    const scopes = buildGoogleClassroomOAuthScopes({
      syncFlags: {
        classroomSync: true,
        classroomSyncSubmissions: false,
        classroomSyncNotifications: false,
      } as any,
    });
    expect(scopes).not.toContain("https://www.googleapis.com/auth/classroom.announcements.readonly");
    expect(scopes).toContain("https://www.googleapis.com/auth/classroom.coursework.students.readonly");
    expect(scopes).toContain("https://www.googleapis.com/auth/classroom.topics.readonly");
  });

  it("N8.2 (IN-15): District integrations Retry triggers instructional.full, not instructional.delta", () => {
    const pagePath = path.resolve(
      process.cwd(),
      "../../apps/web/src/app/admin/district/integrations/page.tsx",
    );
    const src = fs.readFileSync(pagePath, "utf8");
    expect(src).toContain('onRetrySync={() => void runSync("instructional.full")}');
    expect(src).toContain('onRetry={() => void runSync("instructional.full")}');
    expect(src).not.toContain('onRetrySync={() => void runSync("instructional.delta")}');
    expect(src).not.toContain('onRetry={() => void runSync("instructional.delta")}');
  });

  it("N8.3 (IN-16): Canvas only_visible_to_overrides fetches override student IDs and fails closed to empty [] when unreadable", async () => {
    // 1. Embedded overrides -> exact student_ids
    const embedded = mapCanvasAssignment(
      {
        id: 101,
        name: "IEP Differentiated Reading",
        workflow_state: "published",
        only_visible_to_overrides: true,
        overrides: [{ id: 1, student_ids: [42, 99] }],
      },
      new Map(),
    );
    expect(embedded.assigneeMode).toBe("INDIVIDUAL");
    expect(embedded.assigneeExternalIds).toEqual(["42", "99"]);

    // 2. pullCourseDelta fetches /overrides when not embedded, and fails closed to [] when unreadable (403)
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input: any) => {
      const url = String(input);
      if (url.includes("/modules")) {
        return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.includes("/assignments/201/overrides")) {
        return new Response(JSON.stringify([{ id: 7, student_ids: [501, 502] }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/assignments/202/overrides")) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
      }
      if (url.includes("/assignments")) {
        return new Response(
          JSON.stringify([
            { id: 201, name: "Targeted Work", workflow_state: "published", only_visible_to_overrides: true },
            { id: 202, name: "Unreadable Overrides", workflow_state: "published", only_visible_to_overrides: true },
          ]),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
    });

    try {
      const delta = await canvasInstructional.pullCourseDelta(
        {
          tenantId: "t1",
          connectionId: "c1",
          provider: "canvas_lms",
          credentials: { accessToken: "tok" },
          config: { canvasUrl: "https://school.instructure.com" },
        } as any,
        "course-9",
      );
      const targeted = delta.classwork.find((c) => c.externalId === "assignment-201");
      const unreadable = delta.classwork.find((c) => c.externalId === "assignment-202");
      expect(targeted?.assigneeMode).toBe("INDIVIDUAL");
      expect(targeted?.assigneeExternalIds).toEqual(["501", "502"]);
      expect(unreadable?.assigneeMode).toBe("INDIVIDUAL");
      expect(unreadable?.assigneeExternalIds).toEqual([]);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it.skipIf(SKIP)(
    "N8.1 + N8.3 (real Postgres): watchdog error connection allows re-sync AND INDIVIDUAL item with missing/empty overrides assigns to nobody",
    async () => {
      const db = createDb(DATABASE_URL!);
      const app = Fastify({ logger: false });
      await registerConnectorRoutes(app, db);
      await app.ready();

      const suffix = crypto.randomUUID().slice(0, 8);
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `D20 N8 ${suffix}` } as any)
        .returning();
      const [adminUser] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          email: `admin+${suffix}@n8.test`,
          name: "Admin",
          role: "DISTRICT_ADMIN",
        } as any)
        .returning();
      const [learnerUser] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          email: `learner+${suffix}@n8.test`,
          name: "Learner",
          role: "LEARNER",
        } as any)
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: learnerUser.id,
          parentId: adminUser.id,
          name: "Learner",
          gradeLevel: "5",
        } as any)
        .returning();
      const [school] = await db
        .insert(schools)
        .values({ tenantId: tenant.id, name: "Oak Elementary" } as any)
        .returning();
      const [classroom] = await db
        .insert(classrooms)
        .values({ tenantId: tenant.id, schoolId: school.id, name: "Room 5A", teacherId: adminUser.id } as any)
        .returning();
      await db.insert(classroomEnrollments).values({
        classroomId: classroom.id,
        learnerId: learner.id,
      } as any);

      const [errorConn] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenant.id,
          connectorId: "canvas_lms",
          connectorName: "Canvas",
          connectorType: "lms",
          status: "error",
        } as any)
        .returning();
      const [disconnectedConn] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenant.id,
          connectorId: "canvas_lms",
          connectorName: "Canvas Disconnected",
          connectorType: "lms",
          status: "disconnected",
        } as any)
        .returning();

      const adminToken = await signJWT({
        sub: adminUser.id,
        role: "DISTRICT_ADMIN",
        tenantId: tenant.id,
      } as any);

      try {
        // N8.1: watchdog-marked "error" connection is permitted to re-sync; "disconnected" stays 400
        const resyncError = await app.inject({
          method: "POST",
          url: `/api/integrations/sync/${errorConn.id}`,
          headers: { authorization: `Bearer ${adminToken}` },
          payload: { syncType: "full" },
        });
        expect([200, 202], `resyncError=${resyncError.body}`).toContain(resyncError.statusCode);

        const resyncDisconnected = await app.inject({
          method: "POST",
          url: `/api/integrations/sync/${disconnectedConn.id}`,
          headers: { authorization: `Bearer ${adminToken}` },
          payload: { syncType: "full" },
        });
        expect(resyncDisconnected.statusCode).toBe(400);

        // N8.3 (real Postgres): INDIVIDUAL item with missing assigneeExternalIds assigns to NOBODY
        await db.insert(integrationRosterMappings).values({
          connectionId: errorConn.id,
          externalType: "student",
          externalId: "canvas-stu-1",
          aivoId: learner.id,
          aivoType: "learner",
        } as any);
        const [extCourse] = await db
          .insert(externalCourses)
          .values({
            tenantId: tenant.id,
            connectionId: errorConn.id,
            provider: "canvas_lms",
            externalId: "c-10",
            name: "Math 5",
            state: "ACTIVE",
          } as any)
          .returning();
        await db.insert(externalCourseMappings).values({
          tenantId: tenant.id,
          connectionId: errorConn.id,
          externalCourseId: extCourse.id,
          aivoClassId: classroom.id,
          mappingStatus: "CONFIRMED",
        } as any);
        const [item] = await db
          .insert(externalClassworkItems)
          .values({
            tenantId: tenant.id,
            connectionId: errorConn.id,
            provider: "canvas_lms",
            externalCourseId: extCourse.id,
            externalId: "assignment-unreadable",
            itemKind: "ASSIGNMENT",
            title: "IEP Private Task",
            sourceState: "PUBLISHED",
            assigneeMode: "INDIVIDUAL",
            metadata: {}, // missing assigneeExternalIds -> must NOT assign to whole class!
          } as any)
          .returning();

        await resolveLearnerAssignments(db as any, errorConn as any, extCourse.id);

        const assigned = await db
          .select()
          .from(externalLearnerAssignments)
          .where(eq(externalLearnerAssignments.classworkItemId, item.id));
        expect(assigned).toHaveLength(0);
      } finally {
        await db.delete(externalLearnerAssignments).where(eq(externalLearnerAssignments.tenantId, tenant.id)).catch(() => {});
        await db.delete(externalClassworkItems).where(eq(externalClassworkItems.tenantId, tenant.id)).catch(() => {});
        await db.delete(externalCourseMappings).where(eq(externalCourseMappings.tenantId, tenant.id)).catch(() => {});
        await db.delete(externalCourses).where(eq(externalCourses.tenantId, tenant.id)).catch(() => {});
        await db.delete(integrationRosterMappings).where(eq(integrationRosterMappings.connectionId, errorConn.id)).catch(() => {});
        await db.delete(integrationSyncLogs).where(eq(integrationSyncLogs.connectionId, errorConn.id)).catch(() => {});
        await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenant.id)).catch(() => {});
        await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, classroom.id)).catch(() => {});
        await db.delete(classrooms).where(eq(classrooms.id, classroom.id)).catch(() => {});
        await db.delete(schools).where(eq(schools.id, school.id)).catch(() => {});
        await db.delete(learners).where(eq(learners.id, learner.id)).catch(() => {});
        await db.delete(users).where(eq(users.tenantId, tenant.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenant.id)).catch(() => {});
        await app.close();
        await closeDb(db);
      }
    },
  );
});
