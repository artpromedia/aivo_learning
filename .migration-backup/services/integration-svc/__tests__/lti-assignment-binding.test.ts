/**
 * IX04 — the Drizzle LTI store's new legs against REAL Postgres (migrations
 * 0347/0348): the §A6 consent predicate, the §G4 launch assignment binding
 * (bind-by-id and resource-link upsert, every scoping refusal), the §G5
 * deep-link pending assignments, the stored-line-item resolution the AGS
 * route uses, the dynamic-registration single-use key and tenant-guarded
 * registration (deployments registered=true, cross-tenant refused).
 *
 * Skips without a database; FAILS without one under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 (registered in the DB certification
 * manifest).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { dbSuiteSkip } from "../src/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe.skipIf(SKIP)("IX04 LTI store — assignments, consent, registration (live Postgres)", () => {
  let db: any;
  let schema: typeof import("@aivo/db");
  let store: import("../src/lti/store.js").LtiRuntimeStore;
  let binding: typeof import("../src/lti/assignment-binding.js");
  let persistence: typeof import("../src/lti/persistence.js");
  let tenantId: string;
  let otherTenantId: string;
  let schoolId: string;
  let classroomId: string;
  let teacherId: string;
  let platformId: string;
  let otherPlatformId: string;
  const ISS = `https://lms-${randomUUID()}.example.test`;
  const CLIENT = `client-${randomUUID()}`;
  const LINEITEM = `${ISS}/api/lti/courses/1/line_items/1`;

  async function launchLink(contextId: string, resourceLinkId: string) {
    return persistence.persistLaunch(db, {
      issuer: ISS,
      clientId: CLIENT,
      deploymentId: "dep-1",
      context: { id: contextId, title: "Grade 4 Math" },
      resourceLink: { id: resourceLinkId, title: "Fractions" },
    });
  }

  beforeAll(async () => {
    schema = await import("@aivo/db");
    persistence = await import("../src/lti/persistence.js");
    binding = await import("../src/lti/assignment-binding.js");
    const { createDbLtiStore } = await import("../src/lti/store.js");
    db = schema.createDb(process.env.DATABASE_URL!);
    store = createDbLtiStore(db);
    const [tenant] = await db.insert(schema.tenants).values({ name: `ix04-lti-${randomUUID()}`, type: "B2B_DISTRICT" }).returning();
    tenantId = tenant.id;
    const [other] = await db.insert(schema.tenants).values({ name: `ix04-lti-other-${randomUUID()}`, type: "B2B_DISTRICT" }).returning();
    otherTenantId = other.id;
    const [school] = await db.insert(schema.schools).values({ tenantId, name: "IX04 Elementary" }).returning();
    schoolId = school.id;
    const [teacher] = await db
      .insert(schema.users)
      .values({ tenantId, email: `t-${randomUUID()}@example.test`, name: "Teacher", role: "TEACHER" })
      .returning();
    teacherId = teacher.id;
    const [classroom] = await db.insert(schema.classrooms).values({ tenantId, schoolId, name: "Grade 4 Math", teacherId }).returning();
    classroomId = classroom.id;
    const registered = await store.registerTenantPlatform({
      tenantId,
      issuer: ISS,
      clientId: CLIENT,
      jwksUrl: `${ISS}/jwks`,
      authTokenUrl: `${ISS}/token`,
      authLoginUrl: `${ISS}/auth`,
      agsEndpoints: ["https://ags.example.test"],
      deployments: [{ deploymentId: "dep-1" }],
    });
    platformId = registered.platformId;
    const [otherPlatform] = await db
      .insert(schema.ltiPlatforms)
      .values({
        tenantId: otherTenantId,
        issuer: `${ISS}/other`,
        clientId: CLIENT,
        jwksUrl: `${ISS}/jwks`,
        authTokenUrl: `${ISS}/token`,
        authLoginUrl: `${ISS}/auth`,
      })
      .returning();
    otherPlatformId = otherPlatform.id;
  });

  afterAll(async () => {
    if (!db) return;
    for (const t of [tenantId, otherTenantId]) {
      await db.delete(schema.lmsAssignments).where(eq(schema.lmsAssignments.tenantId, t));
      await db.delete(schema.tenantStudentDataConsent).where(eq(schema.tenantStudentDataConsent.tenantId, t));
      await db.delete(schema.ltiPlatforms).where(eq(schema.ltiPlatforms.tenantId, t));
      await db.delete(schema.idempotencyKeys).where(eq(schema.idempotencyKeys.tenantId, t));
    }
    await db.delete(schema.classrooms).where(eq(schema.classrooms.tenantId, tenantId));
    await db.delete(schema.users).where(eq(schema.users.tenantId, tenantId));
    await db.delete(schema.schools).where(eq(schema.schools.tenantId, tenantId));
    for (const t of [tenantId, otherTenantId]) await db.delete(schema.tenants).where(eq(schema.tenants.id, t));
    try {
      await db.$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  });

  it("registration: deployments registered=true, agsEndpoints served by findPlatforms, cross-tenant refused", async () => {
    const [dep] = await db
      .select({ registered: schema.ltiDeployments.registered })
      .from(schema.ltiDeployments)
      .where(and(eq(schema.ltiDeployments.platformId, platformId), eq(schema.ltiDeployments.deploymentId, "dep-1")));
    expect(dep.registered).toBe(true);
    const [found] = await store.findPlatforms({ issuer: ISS, clientId: CLIENT });
    expect(found).toMatchObject({ id: platformId, tenantId, agsEndpoints: ["https://ags.example.test"] });
    await expect(
      store.registerTenantPlatform({
        tenantId: otherTenantId,
        issuer: ISS,
        clientId: CLIENT,
        jwksUrl: "https://attacker.example/jwks",
        authTokenUrl: "https://attacker.example/token",
        authLoginUrl: "https://attacker.example/auth",
      }),
    ).rejects.toBeInstanceOf(persistence.PlatformOwnedByAnotherTenantError);
    const [still] = await store.findPlatforms({ issuer: ISS, clientId: CLIENT });
    expect(still.jwksUrl).toBe(`${ISS}/jwks`);
  });

  it("single-use registration key: true once, then false", async () => {
    const key = randomUUID();
    const input = { tenantId, route: "lti.dynreg", key, expiresAt: new Date(Date.now() + 60_000) };
    expect(await store.consumeSingleUseKey(input)).toBe(true);
    expect(await store.consumeSingleUseKey(input)).toBe(false);
  });

  it("consent predicate: absent → false; live → true; revoked → false (tenant-scoped)", async () => {
    expect(await store.hasLiveStudentDataConsent(tenantId)).toBe(false);
    await db.insert(schema.tenantStudentDataConsent).values({ tenantId, basis: "ferpa_school_official" });
    expect(await store.hasLiveStudentDataConsent(tenantId)).toBe(true);
    expect(await store.hasLiveStudentDataConsent(otherTenantId)).toBe(false);
    await db
      .update(schema.tenantStudentDataConsent)
      .set({ revokedAt: new Date() })
      .where(eq(schema.tenantStudentDataConsent.tenantId, tenantId));
    expect(await store.hasLiveStudentDataConsent(tenantId)).toBe(false);
  });

  it("classroom school lookup is tenant-scoped", async () => {
    expect(await store.classroomSchoolId(tenantId, classroomId)).toBe(schoolId);
    expect(await store.classroomSchoolId(otherTenantId, classroomId)).toBeNull();
  });

  it("deep-link selection → pending rows; a launch binds one to its link + line item", async () => {
    const [pendingId, otherId] = await store.createDeepLinkAssignments(
      { tenantId, platformId, issuer: ISS, contextId: "ctx-dl", classroomId, createdByUserId: teacherId },
      [
        { activityType: "tutor_unit", activityId: "nova", title: "Nova", gradingMode: "graded", scoreMaximum: 50 },
        { activityType: "homework", activityId: "tutor:sage", title: "Homework", gradingMode: "completion", scoreMaximum: 100 },
      ],
    );
    const [pending] = await db.select().from(schema.lmsAssignments).where(eq(schema.lmsAssignments.id, pendingId));
    expect(pending).toMatchObject({ status: "pending_link", resourceLinkId: null, lineitemUrl: null, createdByUserId: teacherId, scoreMaximum: 50 });

    const persisted = await launchLink("ctx-dl", `rl-${randomUUID()}`);
    const scope = {
      tenantId,
      platformId,
      issuer: ISS,
      contextId: "ctx-dl",
      resourceLinkRowId: persisted.resourceLinkRowId!,
      classroomId,
    };
    // Other tenant / other platform / other course: never bound.
    expect(await store.applyLaunchAssignment({ ...scope, tenantId: otherTenantId }, { kind: "bind", assignmentId: pendingId, lineitemUrl: LINEITEM })).toBeNull();
    expect(await store.applyLaunchAssignment({ ...scope, platformId: otherPlatformId }, { kind: "bind", assignmentId: pendingId, lineitemUrl: LINEITEM })).toBeNull();
    expect(await store.applyLaunchAssignment({ ...scope, contextId: "ctx-copied" }, { kind: "bind", assignmentId: pendingId, lineitemUrl: LINEITEM })).toBeNull();

    // No line item yet → bound but still pending.
    expect(await store.applyLaunchAssignment(scope, { kind: "bind", assignmentId: pendingId, lineitemUrl: null })).toEqual({ assignmentId: pendingId, status: "pending_link" });
    expect(await store.applyLaunchAssignment(scope, { kind: "bind", assignmentId: pendingId, lineitemUrl: LINEITEM })).toEqual({ assignmentId: pendingId, status: "active" });
    const [bound] = await db.select().from(schema.lmsAssignments).where(eq(schema.lmsAssignments.id, pendingId));
    expect(bound).toMatchObject({ resourceLinkId: persisted.resourceLinkRowId, lineitemUrl: LINEITEM, status: "active", classroomId });

    // The same resource link can never be claimed by a second assignment.
    expect(await store.applyLaunchAssignment(scope, { kind: "bind", assignmentId: otherId, lineitemUrl: LINEITEM })).toBeNull();
    // Nor can a bound assignment be re-pointed at a different link.
    const second = await launchLink("ctx-dl", `rl-${randomUUID()}`);
    expect(await store.applyLaunchAssignment({ ...scope, resourceLinkRowId: second.resourceLinkRowId! }, { kind: "bind", assignmentId: pendingId, lineitemUrl: LINEITEM })).toBeNull();

    // The AGS route resolves the stored line item for the link.
    expect(await binding.resolveStoredLineitemUrl(db, { tenantId, resourceLinkDbId: persisted.resourceLinkRowId! })).toBe(LINEITEM);
    expect(await binding.resolveStoredLineitemUrl(db, { tenantId: otherTenantId, resourceLinkDbId: persisted.resourceLinkRowId! })).toBeNull();
  });

  it("a refused bind (course copy, duplicated link) falls back to this link's own upsert; the named row is untouched", async () => {
    const [originalId] = await store.createDeepLinkAssignments(
      { tenantId, platformId, issuer: ISS, contextId: "ctx-orig", classroomId, createdByUserId: teacherId },
      [{ activityType: "skill_practice", activityId: "actfl.communities.12", title: "Communities", gradingMode: "graded", scoreMaximum: 50 }],
    );
    const origLink = await launchLink("ctx-orig", `rl-${randomUUID()}`);
    const origScope = { tenantId, platformId, issuer: ISS, contextId: "ctx-orig", resourceLinkRowId: origLink.resourceLinkRowId!, classroomId };
    // The launch claims exactly as a §G5 AIVO content item makes the LMS send them.
    const planFor = (lineitem: string | null, over: Record<string, string> = {}, lineitemAllowed = true) =>
      binding.planLaunchAssignment(
        binding.parseLaunchAssignmentClaims({
          ...(lineitem ? { [binding.AGS_ENDPOINT_CLAIM]: { lineitem } } : {}),
          [binding.CUSTOM_CLAIM]: {
            aivo_assignment_id: originalId,
            aivo_activity_type: "skill_practice",
            aivo_activity_id: "actfl.communities.12",
            aivo_grading_mode: "completion",
            aivo_score_maximum: "40",
            ...over,
          },
        }),
        { lineitemAllowed, resourceLinkTitle: "Fractions" },
      );
    expect(await store.applyLaunchAssignment(origScope, planFor(LINEITEM))).toEqual({ assignmentId: originalId, status: "active" });
    const readOriginal = async () =>
      (await db.select().from(schema.lmsAssignments).where(eq(schema.lmsAssignments.id, originalId)))[0];
    const before = await readOriginal();

    // Course copy at term rollover: another course, a new link.
    const copyLink = await launchLink("ctx-rollover", `rl-${randomUUID()}`);
    const copyPlan = planFor(`${LINEITEM}-copy`);
    expect(copyPlan).toMatchObject({ kind: "bind", assignmentId: originalId, fallback: { kind: "upsert" } });
    const copied = await store.applyLaunchAssignment(
      { ...origScope, contextId: "ctx-rollover", resourceLinkRowId: copyLink.resourceLinkRowId!, classroomId: null },
      copyPlan,
    );
    expect(copied?.status).toBe("active");
    expect(copied?.assignmentId).not.toBe(originalId);
    const [copyRow] = await db.select().from(schema.lmsAssignments).where(eq(schema.lmsAssignments.id, copied!.assignmentId));
    expect(copyRow).toMatchObject({
      tenantId,
      provider: "lti",
      platformId,
      externalCourseId: "ctx-rollover",
      resourceLinkId: copyLink.resourceLinkRowId,
      lineitemUrl: `${LINEITEM}-copy`,
      classroomId: null,
      activityType: "skill_practice",
      activityId: "actfl.communities.12",
      gradingMode: "completion",
      title: "Fractions",
      status: "active",
    });
    expect(Number(copyRow.scoreMaximum)).toBe(40);

    // A duplicated link in the same course; homework is forced to completion.
    const dupLink = await launchLink("ctx-orig", `rl-${randomUUID()}`);
    const dup = await store.applyLaunchAssignment(
      { ...origScope, resourceLinkRowId: dupLink.resourceLinkRowId! },
      planFor(`${LINEITEM}-dup`, { aivo_activity_type: "homework", aivo_activity_id: "tutor:sage", aivo_grading_mode: "graded" }),
    );
    expect(dup?.assignmentId).toBeDefined();
    expect([originalId, copied!.assignmentId]).not.toContain(dup!.assignmentId);
    const [dupRow] = await db.select().from(schema.lmsAssignments).where(eq(schema.lmsAssignments.id, dup!.assignmentId));
    expect(dupRow).toMatchObject({ resourceLinkId: dupLink.resourceLinkRowId, externalCourseId: "ctx-orig", classroomId, activityType: "homework", gradingMode: "completion", status: "active" });

    // No usable line item (absent or off the registration's origins) → no fallback.
    const bare = await launchLink("ctx-rollover", `rl-${randomUUID()}`);
    expect(planFor(null)).toEqual({ kind: "bind", assignmentId: originalId, lineitemUrl: null });
    expect(await store.applyLaunchAssignment({ ...origScope, contextId: "ctx-rollover", resourceLinkRowId: bare.resourceLinkRowId! }, planFor(null))).toBeNull();
    expect(await store.applyLaunchAssignment({ ...origScope, contextId: "ctx-rollover", resourceLinkRowId: bare.resourceLinkRowId! }, planFor(`${LINEITEM}-x`, {}, false))).toBeNull();
    const onBare = await db.select().from(schema.lmsAssignments).where(eq(schema.lmsAssignments.resourceLinkId, bare.resourceLinkRowId!));
    expect(onBare).toEqual([]);

    // The original row never moved.
    expect(await readOriginal()).toEqual(before);
  });

  it("a hand-configured link upserts on (tenant, lti, resource link); archived stays archived", async () => {
    const persisted = await launchLink("ctx-manual", `rl-${randomUUID()}`);
    const scope = { tenantId, platformId, issuer: ISS, contextId: "ctx-manual", resourceLinkRowId: persisted.resourceLinkRowId!, classroomId: null };
    const plan = {
      kind: "upsert" as const,
      activityType: "skill_practice" as const,
      activityId: "actfl.communities.12",
      title: "Communities",
      gradingMode: "graded" as const,
      scoreMaximum: 10,
      lineitemUrl: LINEITEM,
    };
    const first = await store.applyLaunchAssignment(scope, plan);
    expect(first?.status).toBe("active");
    const again = await store.applyLaunchAssignment(
      { ...scope, classroomId },
      { ...plan, lineitemUrl: `${LINEITEM}-v2`, gradingMode: "completion" },
    );
    expect(again?.assignmentId).toBe(first!.assignmentId);
    const [row] = await db.select().from(schema.lmsAssignments).where(eq(schema.lmsAssignments.id, first!.assignmentId));
    // Line item + classroom track the platform; the grading choice made at
    // creation is not overwritten by a launch.
    expect(row).toMatchObject({ lineitemUrl: `${LINEITEM}-v2`, classroomId, gradingMode: "graded", provider: "lti", platformId });

    await db.update(schema.lmsAssignments).set({ status: "archived" }).where(eq(schema.lmsAssignments.id, row.id));
    expect((await store.applyLaunchAssignment(scope, plan))?.status).toBe("archived");
    expect(await store.applyLaunchAssignment(scope, { kind: "none" })).toBeNull();
  });

  it("tracks the launch's line item under its resource link", async () => {
    const persisted = await launchLink("ctx-track", `rl-${randomUUID()}`);
    await store.trackAgsLineitem({ resourceLinkRowId: persisted.resourceLinkRowId!, lineitemUrl: LINEITEM, scoreMaximum: 25, label: "Fractions" });
    await store.trackAgsLineitem({ resourceLinkRowId: persisted.resourceLinkRowId!, lineitemUrl: LINEITEM, scoreMaximum: 30 });
    const rows = await db.select().from(schema.ltiAgsLineitems).where(eq(schema.ltiAgsLineitems.resourceLinkId, persisted.resourceLinkRowId!));
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].scoreMaximum)).toBe(30);
    // No assignment on the link → the lone tracked line item answers.
    expect(await binding.resolveStoredLineitemUrl(db, { tenantId, resourceLinkDbId: persisted.resourceLinkRowId! })).toBe(LINEITEM);
  });
});
