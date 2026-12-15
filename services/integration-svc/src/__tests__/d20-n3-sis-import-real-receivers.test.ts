import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import Fastify from "fastify";
import { and, eq } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  schools,
  users,
  learners,
  classrooms,
  classroomEnrollments,
  rosterEntityLinks,
  tenantStudentDataConsent,
  enterpriseSisImportJobs,
  auditEvents,
} from "@aivo/db";
import { sql } from "drizzle-orm";
import { HttpRosterWriter } from "../pipeline/load.js";
import { runSisImportJob, toCanonical } from "../services/sis-import-job.js";
import { registerInternalRosterRoutes as registerIdentityRoster } from "../../../identity-svc/src/routes/internal-roster.js";
import { registerInternalRosterRoutes as registerTenantRoster } from "../../../tenant-svc/src/routes/internal-roster.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const TEST_INTERNAL_TOKEN = "d20-n3-test-internal-service-token-1234567890";

async function buildRealReceiverHarness(db: any) {
  process.env.INTERNAL_SERVICE_TOKEN = TEST_INTERNAL_TOKEN;
  const identityApp = Fastify();
  registerIdentityRoster(identityApp, db);
  await identityApp.ready();

  const tenantApp = Fastify();
  registerTenantRoster(tenantApp, db);
  await tenantApp.ready();

  const fetchImpl: typeof fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = String(input);
    const parsed = new URL(urlStr);
    const app = parsed.hostname === "identity.local" ? identityApp : tenantApp;
    const headers: Record<string, string> = {};
    if (init?.headers && typeof init.headers === "object") {
      for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
        headers[k] = String(v);
      }
    }
    const res = await app.inject({
      method: (init?.method ?? "POST") as any,
      url: parsed.pathname + parsed.search,
      headers,
      payload: typeof init?.body === "string" ? init.body : undefined,
    });
    return new Response(res.body, {
      status: res.statusCode,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  return {
    identityApp,
    tenantApp,
    makeWriter: (tenantId: string, provider: string) =>
      new HttpRosterWriter(
        {
          identitySvcUrl: "http://identity.local",
          tenantSvcUrl: "http://tenant.local",
          serviceToken: TEST_INTERNAL_TOKEN,
          tenantId,
          provider,
        },
        fetchImpl,
      ),
    close: async () => {
      await identityApp.close();
      await tenantApp.close();
    },
  };
}

describe("D20 N3 (IN-8): sis-import-job sends full canonical records to real identity-svc & tenant-svc receivers", () => {
  it("toCanonical includes role, given/family names, email, grade, school, class, term, and teacher+student enrollments", () => {
    const out = toCanonical({
      tenantId: "t-1",
      vendor: "clever",
      schools: [{ externalId: "sch-1", name: "Oak Elementary" }],
      teachers: [
        {
          externalId: "tch-1",
          givenName: "Elena",
          familyName: "Brooks",
          email: "elena@oak.edu",
          schoolExternalIds: ["sch-1"],
        },
      ],
      students: [
        {
          externalId: "stu-1",
          givenName: "Maya",
          familyName: "Rivera",
          email: "maya@oak.edu",
          schoolExternalId: "sch-1",
          grade: "4",
        },
      ],
      classes: [
        {
          externalId: "cls-1",
          name: "Grade 4 Math",
          schoolExternalId: "sch-1",
          teacherExternalIds: ["tch-1"],
          grades: ["4"],
          subjects: ["Mathematics"],
          termExternalIds: ["fall-2026"],
        },
      ],
      enrollments: [{ classExternalId: "cls-1", studentExternalId: "stu-1" }],
      actor: { id: "admin-1", role: "DISTRICT_ADMIN" },
    });

    expect(out.orgs[0]).toMatchObject({
      sourcedId: "clever:school:sch-1",
      name: "Oak Elementary",
      type: "school",
    });
    expect(out.users).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourcedId: "clever:teacher:tch-1",
          primaryRole: "teacher",
          givenName: "Elena",
          familyName: "Brooks",
          email: "elena@oak.edu",
        }),
        expect.objectContaining({
          sourcedId: "clever:student:stu-1",
          primaryRole: "student",
          givenName: "Maya",
          familyName: "Rivera",
          email: "maya@oak.edu",
          grades: ["4"],
        }),
      ]),
    );
    expect(out.classes[0]).toMatchObject({
      sourcedId: "clever:class:cls-1",
      title: "Grade 4 Math",
      schoolSourcedId: "clever:school:sch-1",
      grades: ["4"],
      termSourcedIds: ["clever:term:fall-2026"],
    });
    expect(out.enrollments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          classSourcedId: "clever:class:cls-1",
          userSourcedId: "clever:teacher:tch-1",
          role: "teacher",
          primary: true,
        }),
        expect.objectContaining({
          classSourcedId: "clever:class:cls-1",
          userSourcedId: "clever:student:stu-1",
          role: "student",
        }),
      ]),
    );
  });

  it.skipIf(SKIP)(
    "real Postgres: Clever, ClassLink, and OneRoster CSV imports create teachers, classes, learners, and enrollments; missing consent skips & audits students",
    async () => {
      const db = createDb(DATABASE_URL!);
      const harness = await buildRealReceiverHarness(db);
      const createdTenantIds: string[] = [];

      try {
        for (const vendor of ["clever", "classlink", "csv"] as const) {
          const suffix = crypto.randomBytes(4).toString("hex");
          const [tenant] = await db
            .insert(tenants)
            .values({ name: `D20 N3 ${vendor} ${suffix}`, type: "B2B_DISTRICT" } as any)
            .returning();
          createdTenantIds.push(tenant.id);

          // Record live district student-data consent basis
          await db.insert(tenantStudentDataConsent).values({
            tenantId: tenant.id,
            basis: "ferpa_school_official",
          } as any);

          const [job] = await db
            .insert(enterpriseSisImportJobs)
            .values({
              districtId: tenant.id,
              idempotencyKey: `d20-n3-${vendor}-${suffix}`,
              status: "queued",
              payloadJson: {},
            } as any)
            .returning();

          const res = await runSisImportJob(
            job.id,
            {
              tenantId: tenant.id,
              vendor,
              schools: [{ externalId: `sch-${suffix}`, name: `${vendor} Elementary` }],
              teachers: [
                {
                  externalId: `tch-${suffix}`,
                  givenName: "Elena",
                  familyName: "Brooks",
                  email: `elena+${vendor}+${suffix}@district.test`,
                  schoolExternalIds: [`sch-${suffix}`],
                },
              ],
              students: [
                {
                  externalId: `stu-${suffix}`,
                  givenName: "Maya",
                  familyName: "Rivera",
                  schoolExternalId: `sch-${suffix}`,
                  grade: "4",
                },
              ],
              classes: [
                {
                  externalId: `cls-${suffix}`,
                  name: `${vendor} Grade 4 Math`,
                  schoolExternalId: `sch-${suffix}`,
                  teacherExternalIds: [`tch-${suffix}`],
                  grades: ["4"],
                },
              ],
              enrollments: [{ classExternalId: `cls-${suffix}`, studentExternalId: `stu-${suffix}` }],
              actor: { id: "admin-1", role: "DISTRICT_ADMIN" },
            },
            { db, writer: harness.makeWriter(tenant.id, vendor), audit: null },
          );

          expect(res.status, `vendor=${vendor} warnings=${JSON.stringify(res.warnings)}`).toBe("succeeded");

          const createdSchools = await db.select().from(schools).where(eq(schools.tenantId, tenant.id));
          const createdTeachers = await db
            .select()
            .from(users)
            .where(and(eq(users.tenantId, tenant.id), eq(users.role, "TEACHER")));
          const createdLearners = await db.select().from(learners).where(eq(learners.tenantId, tenant.id));
          const createdClasses = await db.select().from(classrooms).where(eq(classrooms.tenantId, tenant.id));
          const createdEnrollments = await db
            .select()
            .from(classroomEnrollments)
            .where(eq(classroomEnrollments.classroomId, createdClasses[0].id));

          expect(createdSchools.length).toBe(1);
          expect(createdTeachers.length).toBe(1);
          expect(createdLearners.length).toBe(1);
          expect(createdClasses.length).toBe(1);
          expect(createdClasses[0].teacherId).toBe(createdTeachers[0].id);
          expect(createdEnrollments.length).toBe(1);
          expect(createdEnrollments[0].learnerId).toBe(createdLearners[0].id);
        }

        // Consent rule: district WITHOUT consent basis creates teachers & classes,
        // skips students, and writes an audit event.
        const noConsentSuffix = crypto.randomBytes(4).toString("hex");
        const [noConsentTenant] = await db
          .insert(tenants)
          .values({ name: `D20 N3 NoConsent ${noConsentSuffix}`, type: "B2B_DISTRICT" } as any)
          .returning();
        createdTenantIds.push(noConsentTenant.id);

        const [ncJob] = await db
          .insert(enterpriseSisImportJobs)
          .values({
            districtId: noConsentTenant.id,
            idempotencyKey: `d20-n3-noconsent-${noConsentSuffix}`,
            status: "queued",
            payloadJson: {},
          } as any)
          .returning();

        const ncRes = await runSisImportJob(
          ncJob.id,
          {
            tenantId: noConsentTenant.id,
            vendor: "clever",
            schools: [{ externalId: `sch-${noConsentSuffix}`, name: "NoConsent School" }],
            teachers: [
              {
                externalId: `tch-${noConsentSuffix}`,
                givenName: "Sam",
                familyName: "Patel",
                email: `sam+${noConsentSuffix}@district.test`,
                schoolExternalIds: [`sch-${noConsentSuffix}`],
              },
            ],
            students: [
              {
                externalId: `stu-${noConsentSuffix}`,
                givenName: "Jordan",
                familyName: "Lee",
                schoolExternalId: `sch-${noConsentSuffix}`,
                grade: "5",
              },
            ],
            classes: [
              {
                externalId: `cls-${noConsentSuffix}`,
                name: "Grade 5 Science",
                schoolExternalId: `sch-${noConsentSuffix}`,
                teacherExternalIds: [`tch-${noConsentSuffix}`],
              },
            ],
            enrollments: [
              { classExternalId: `cls-${noConsentSuffix}`, studentExternalId: `stu-${noConsentSuffix}` },
            ],
            actor: { id: "admin-1", role: "DISTRICT_ADMIN" },
          },
          { db, writer: harness.makeWriter(noConsentTenant.id, "clever"), audit: null },
        );

        expect(ncRes.status).toBe("succeeded");
        const ncTeachers = await db
          .select()
          .from(users)
          .where(and(eq(users.tenantId, noConsentTenant.id), eq(users.role, "TEACHER")));
        const ncLearners = await db.select().from(learners).where(eq(learners.tenantId, noConsentTenant.id));
        const ncClasses = await db.select().from(classrooms).where(eq(classrooms.tenantId, noConsentTenant.id));
        const ncAudits = await db
          .select()
          .from(auditEvents)
          .where(eq(auditEvents.tenantId, noConsentTenant.id));

        expect(ncTeachers.length).toBe(1);
        expect(ncClasses.length).toBe(1);
        expect(ncLearners.length).toBe(0);
        expect(ncAudits.some((a: any) => /CONSENT/i.test(String(a.eventType)))).toBe(true);
      } finally {
        for (const tid of createdTenantIds) {
          const cls = await db.select({ id: classrooms.id }).from(classrooms).where(eq(classrooms.tenantId, tid));
          for (const c of cls) {
            await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, c.id)).catch(() => {});
          }
          await db.execute(sql`DELETE FROM teacher_learners WHERE tenant_id = ${tid}::uuid`).catch(() => {});
          await db.delete(rosterEntityLinks).where(eq(rosterEntityLinks.tenantId, tid)).catch(() => {});
          await db.delete(classrooms).where(eq(classrooms.tenantId, tid)).catch(() => {});
          await db.delete(learners).where(eq(learners.tenantId, tid)).catch(() => {});
          await db.delete(auditEvents).where(eq(auditEvents.tenantId, tid)).catch(() => {});
          await db.delete(enterpriseSisImportJobs).where(eq(enterpriseSisImportJobs.districtId, tid)).catch(() => {});
          await db.delete(tenantStudentDataConsent).where(eq(tenantStudentDataConsent.tenantId, tid)).catch(() => {});
          await db.delete(users).where(eq(users.tenantId, tid)).catch(() => {});
          await db.delete(schools).where(eq(schools.tenantId, tid)).catch(() => {});
          await db.delete(tenants).where(eq(tenants.id, tid)).catch(() => {});
        }
        await harness.close();
        await closeDb(db);
      }
    },
  );
});
