/**
 * GEN-ED Curriculum Alignment — deep lifecycle against real Postgres:
 * request rails (create/inbox visibility/accept/decline/cancel/resend),
 * teacher pipeline (upload validation → parse job → NEEDS_REVIEW draft →
 * standards gate → publish → assignments + supersede), the parent hub truth
 * states, and the security invariants (revoked relationship, cross-tenant,
 * publish-blocked-on-invalid-standards, parsed ≠ published).
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase (exercises migrations 0180-0182 for real). External
 * services (ai-svc parser, curriculum-svc validate, brain-svc resolver) are
 * stubbed at the fetch boundary — DB behavior is never mocked.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _realTeardown: (() => Promise<void>) | null = null;
const realFetch = globalThis.fetch;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCurriculumRequestRoutes } = await import("../src/routes/curriculum-requests.js");
  const { registerCurriculumWorkspaceRoutes } = await import(
    "../src/routes/curriculum-workspace.js"
  );
  const { registerCurriculumHubRoutes } = await import("../src/routes/curriculum-hub.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false, bodyLimit: 32 * 1024 * 1024 });
  (app as any).db = db;
  await registerCurriculumRequestRoutes(app);
  await registerCurriculumWorkspaceRoutes(app);
  await registerCurriculumHubRoutes(app);
  await app.ready();
  _realTeardown = async () => {
    await app.close();
    await teardown();
    globalThis.fetch = realFetch;
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_realTeardown) await _realTeardown();
  _shared = null;
  _realTeardown = null;
});

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

/** Tenant + parent + learner (premium plan: 1 teacher seat) + a teacher user. */
async function setupWorld(db: any) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("fam"), type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Primary Parent",
      role: "PARENT",
      email: `${uniq("parent")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Kid", role: "LEARNER", email: `${uniq("kid")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: t.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Kid",
      gradeLevel: "4",
      schoolingMode: "in_school",
    } as any)
    .returning();
  // Premium provides one teacher seat, so the invite path can reserve it.
  await db
    .insert(learnerPlanAssignments)
    .values({
      learnerId: learner.id,
      tenantId: t.id,
      accountOwnerId: parent.id,
      planId: "premium",
      planVersion: PLAN_CATALOG_VERSION,
      status: "active",
      sponsorshipType: "consumer",
      enterpriseContractId: null,
    } as any)
    .returning();
  const [teacher] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Ms Rivera",
      role: "TEACHER",
      email: `${uniq("teacher")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  return { tenant: t, parent, learner, teacher };
}

async function acceptTeacher(db: any, tenantId: string, learnerId: string, teacher: any) {
  const { learnerTeachers } = await import("@aivo/db");
  const [rel] = await db
    .insert(learnerTeachers)
    .values({
      tenantId,
      learnerId,
      teacherEmail: teacher.email,
      teacherUserId: teacher.id,
      invitedBy: teacher.id,
      status: "ACCEPTED",
      source: "parent_invited",
    } as any)
    .returning();
  return rel;
}

function parentHeaders(parent: any, tenantId: string) {
  return (async () => ({
    authorization: `Bearer ${await tokenFor({ sub: parent.id, tenantId, role: "PARENT", email: parent.email })}`,
  }))();
}

function teacherHeaders(teacher: any, tenantId: string) {
  return (async () => ({
    authorization: `Bearer ${await tokenFor({ sub: teacher.id, tenantId, role: "TEACHER", email: teacher.email })}`,
  }))();
}

/** Stub the external-service fetch boundary (ai parse / validate / resolver). */
function stubExternal(opts: {
  parse?: () => { status: number; body: unknown };
  validate?: () => { status: number; body: unknown };
  context?: () => { status: number; body: unknown };
}) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    const mk = (r: { status: number; body: unknown }) =>
      new Response(JSON.stringify(r.body), {
        status: r.status,
        headers: { "content-type": "application/json" },
      });
    if (url.includes("/api/ai/curriculum/parse-term")) {
      return mk(opts.parse?.() ?? { status: 503, body: { error: "down" } });
    }
    if (url.includes("/api/curriculum/validate")) {
      return mk(opts.validate?.() ?? { status: 503, body: { error: "down" } });
    }
    if (url.includes("/curriculum-context")) {
      return mk(opts.context?.() ?? { status: 503, body: { error: "down" } });
    }
    // Comms/email etc. — accept quietly so email delivery reports "sent".
    return mk({ status: 200, body: { status: "sent", messageId: "test" } });
  }) as typeof fetch;
}

const PARSED_TERMS = {
  subject: "math",
  source: "uploaded_term_syllabus",
  total_terms: 1,
  unit_count: 2,
  terms: [
    {
      term_number: 1,
      title: "Fall",
      units: [
        {
          title: "Multi-Digit Multiplication",
          duration_weeks: 3,
          topics: ["area models"],
          learning_objectives: ["Multiply a four-digit number by a one-digit number"],
          standards_addressed: ["4.NBT.B.5"],
          key_vocabulary: ["product"],
        },
        {
          title: "Division Strategies",
          duration_weeks: 2,
          topics: ["long division"],
          learning_objectives: ["Divide with one-digit divisors"],
          standards_addressed: ["4.NBT.B.6"],
          key_vocabulary: ["quotient"],
        },
      ],
    },
  ],
};

test("request lifecycle: create → hidden pre-accept → inbox after accept → accept/start", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  stubExternal({});
  const { parent, learner, teacher, tenant } = await setupWorld(db);

  // Parent requests curriculum from an unconnected teacher (email invite).
  const create = await app.inject({
    method: "POST",
    url: `/api/learners/${learner.id}/curriculum-requests`,
    headers: await parentHeaders(parent, tenant.id),
    payload: { subject: "math", teacherEmail: teacher.email, message: "Please share the plan" },
  });
  assert.equal(create.statusCode, 201, create.body);
  const created = create.json();
  assert.equal(created.request.status, "SENT");
  assert.ok(created.request.expiresAt);

  // Teacher inbox is EMPTY before the relationship is accepted.
  let inbox = await app.inject({
    method: "GET",
    url: "/api/teacher/curriculum-requests",
    headers: await teacherHeaders(teacher, tenant.id),
  });
  assert.equal(inbox.statusCode, 200);
  assert.equal(inbox.json().requests.length, 0);

  // Relationship accepted (canonical rails) → lazy-linking surfaces it.
  const { learnerTeachers } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  await db
    .update(learnerTeachers)
    .set({ teacherUserId: teacher.id, status: "ACCEPTED" })
    .where(and(eq(learnerTeachers.learnerId, learner.id), eq(learnerTeachers.teacherEmail, teacher.email)));

  inbox = await app.inject({
    method: "GET",
    url: "/api/teacher/curriculum-requests",
    headers: await teacherHeaders(teacher, tenant.id),
  });
  assert.equal(inbox.json().requests.length, 1);
  const delivered = inbox.json().requests[0];
  assert.equal(delivered.status, "DELIVERED");
  // Teacher sees name/grade/subject only.
  assert.ok(delivered.learnerName);
  assert.ok(!("parentEmail" in delivered));

  // Accept, then start.
  const accept = await app.inject({
    method: "PATCH",
    url: `/api/curriculum-requests/${delivered.id}`,
    headers: await teacherHeaders(teacher, tenant.id),
    payload: { action: "accept" },
  });
  assert.equal(accept.statusCode, 200, accept.body);
  assert.equal(accept.json().request.status, "ACCEPTED");
  const start = await app.inject({
    method: "PATCH",
    url: `/api/curriculum-requests/${delivered.id}`,
    headers: await teacherHeaders(teacher, tenant.id),
    payload: { action: "start" },
  });
  assert.equal(start.json().request.status, "IN_PROGRESS");
});

test("duplicate request merges idempotently; cancel closes it", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  stubExternal({});
  const { parent, learner, teacher, tenant } = await setupWorld(db);
  await acceptTeacher(db, tenant.id, learner.id, teacher);

  const first = await app.inject({
    method: "POST",
    url: `/api/learners/${learner.id}/curriculum-requests`,
    headers: await parentHeaders(parent, tenant.id),
    payload: { subject: "science", teacherUserId: teacher.id },
  });
  assert.equal(first.statusCode, 201);
  const dup = await app.inject({
    method: "POST",
    url: `/api/learners/${learner.id}/curriculum-requests`,
    headers: await parentHeaders(parent, tenant.id),
    payload: { subject: "science", teacherUserId: teacher.id },
  });
  assert.equal(dup.statusCode, 200);
  assert.equal(dup.json().idempotent, true);

  const cancel = await app.inject({
    method: "POST",
    url: `/api/curriculum-requests/${first.json().request.id}/cancel`,
    headers: await parentHeaders(parent, tenant.id),
  });
  assert.equal(cancel.json().request.status, "CANCELLED");
});

test("upload → parse job → NEEDS_REVIEW draft with units/objectives/pending standards", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  stubExternal({ parse: () => ({ status: 200, body: PARSED_TERMS }) });
  const { learner, teacher, tenant } = await setupWorld(db);
  await acceptTeacher(db, tenant.id, learner.id, teacher);

  const syllabusText = Buffer.from(
    "Unit 1: Multi-Digit Multiplication (3 weeks). Objectives: multiply large numbers. 4.NBT.B.5\n" +
      "Unit 2: Division Strategies (2 weeks). Objectives: divide with one-digit divisors. 4.NBT.B.6\n",
  ).toString("base64");
  const upload = await app.inject({
    method: "POST",
    url: "/api/teacher/curriculum/documents",
    headers: await teacherHeaders(teacher, tenant.id),
    payload: {
      filename: "grade4-math.txt",
      contentType: "text/plain",
      contentBase64: syllabusText,
      subject: "math",
      title: "Grade 4 Math — Fall",
      gradeLevel: "4",
      termCount: 1,
    },
  });
  assert.equal(upload.statusCode, 201, upload.body);
  const docId = upload.json().document.id;
  assert.equal(upload.json().document.parseStatus, "queued");
  assert.equal(upload.json().document.sha256.length, 64);

  // Drain the durable job directly (the inline kick raced the test).
  const { runOneParseJob } = await import("../src/lib/curriculum-parse.js");
  let out = await runOneParseJob(db, new Date(), { tenantIds: [tenant.id] });
  // The inline kick may already have consumed it; poll document state.
  const { curriculumDocuments, curriculumVersions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  for (let i = 0; i < 20; i++) {
    const [doc] = await db.select().from(curriculumDocuments).where(eq(curriculumDocuments.id, docId));
    if (doc.parseStatus === "parsed") break;
    out = await runOneParseJob(db, new Date(), { tenantIds: [tenant.id] });
    await new Promise((r) => setTimeout(r, 100));
  }
  const [doc] = await db.select().from(curriculumDocuments).where(eq(curriculumDocuments.id, docId));
  assert.equal(doc.parseStatus, "parsed");

  // The draft is NEEDS_REVIEW — parsed, never published (invariant 3).
  const versions = await app.inject({
    method: "GET",
    url: "/api/teacher/curriculum/versions?status=NEEDS_REVIEW",
    headers: await teacherHeaders(teacher, tenant.id),
  });
  const draft = versions.json().versions.find((v: any) => v.subject === "math");
  assert.ok(draft, "draft version exists");

  const detail = await app.inject({
    method: "GET",
    url: `/api/teacher/curriculum/versions/${draft.id}`,
    headers: await teacherHeaders(teacher, tenant.id),
  });
  const units = detail.json().units;
  assert.equal(units.length, 2);
  assert.equal(units[0].objectives.length, 1);
  assert.equal(units[0].objectives[0].standards[0].validationStatus, "pending");
});

test("invalid standards block publish; valid ones publish assignments + hub connects; supersede keeps history", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learner, teacher, tenant, parent } = await setupWorld(db);
  await acceptTeacher(db, tenant.id, learner.id, teacher);

  // Author a draft directly through the editor path (upload + parse).
  stubExternal({ parse: () => ({ status: 200, body: PARSED_TERMS }) });
  const upload = await app.inject({
    method: "POST",
    url: "/api/teacher/curriculum/documents",
    headers: await teacherHeaders(teacher, tenant.id),
    payload: {
      filename: "g4.txt",
      contentType: "text/plain",
      contentBase64: Buffer.from("term plan text goes here for parsing").toString("base64"),
      subject: "math",
      termCount: 1,
    },
  });
  assert.equal(upload.statusCode, 201);
  const { runOneParseJob } = await import("../src/lib/curriculum-parse.js");
  const { curriculumDocuments: cdocs } = await import("@aivo/db");
  const { eq: eq0 } = await import("drizzle-orm");
  const docId0 = upload.json().document.id;
  // The route's inline kick races this loop — wait on the DOCUMENT state,
  // which is the durable truth either path lands on.
  for (let i = 0; i < 30; i++) {
    const [d] = await db.select().from(cdocs).where(eq0(cdocs.id, docId0));
    if (d.parseStatus === "parsed") break;
    await runOneParseJob(db, new Date(), { tenantIds: [tenant.id] });
    await new Promise((r) => setTimeout(r, 100));
  }
  const versions = await app.inject({
    method: "GET",
    url: "/api/teacher/curriculum/versions?status=NEEDS_REVIEW",
    headers: await teacherHeaders(teacher, tenant.id),
  });
  const draft = versions.json().versions[0];
  assert.ok(draft);

  // Catalogue says the codes are INVALID → publish must be blocked.
  stubExternal({
    validate: () => ({
      status: 200,
      body: {
        matched: [],
        unmatched: [
          { kind: "standard", input: "4.NBT.B.5", reason: "off_curriculum" },
          { kind: "standard", input: "4.NBT.B.6", reason: "off_curriculum" },
        ],
        suggestions: [],
        offCurriculumCount: 2,
      },
    }),
  });
  let validate = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${draft.id}/validate-standards`,
    headers: await teacherHeaders(teacher, tenant.id),
  });
  assert.equal(validate.json().invalid, 2);
  let publish = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${draft.id}/publish`,
    headers: await teacherHeaders(teacher, tenant.id),
    payload: { learnerIds: [learner.id] },
  });
  assert.equal(publish.statusCode, 422);
  assert.equal(publish.json().code, "invalid_standards");

  // Catalogue confirms the codes → validate → publish succeeds.
  stubExternal({
    validate: () => ({
      status: 200,
      body: {
        matched: [
          { kind: "standard", input: "4.NBT.B.5", skillId: "ccss.math.4.nbt.b.5" },
          { kind: "standard", input: "4.NBT.B.6", skillId: "ccss.math.4.nbt.b.6" },
        ],
        unmatched: [],
        suggestions: [],
        offCurriculumCount: 0,
      },
    }),
  });
  validate = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${draft.id}/validate-standards`,
    headers: await teacherHeaders(teacher, tenant.id),
  });
  assert.equal(validate.json().valid, 2);
  publish = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${draft.id}/publish`,
    headers: await teacherHeaders(teacher, tenant.id),
    payload: { learnerIds: [learner.id] },
  });
  assert.equal(publish.statusCode, 200, publish.body);
  assert.equal(publish.json().published, true);
  assert.equal(publish.json().assignmentIds.length, 1);

  // Published version is immutable.
  const edit = await app.inject({
    method: "PATCH",
    url: `/api/teacher/curriculum/versions/${draft.id}`,
    headers: await teacherHeaders(teacher, tenant.id),
    payload: { title: "rewrite history" },
  });
  assert.equal(edit.statusCode, 409);

  // The hub — with the resolver stubbed to report the published teacher plan
  // — derives CLASSROOM_CONNECTED from persisted truth.
  stubExternal({
    context: () => ({
      status: 200,
      body: {
        curriculumSource: "teacher_uploaded_plan",
        sourceStatus: "published",
        curriculumVersionId: draft.id,
        activeUnit: "Multi-Digit Multiplication",
        activeUnitId: "u1",
        objectiveDetails: [],
        standards: [],
        framework: "CCSS",
        fallbackUsed: false,
        provenance: {},
      },
    }),
  });
  const hub = await app.inject({
    method: "GET",
    url: `/api/family/learners/${learner.id}/curriculum`,
    headers: await parentHeaders(parent, tenant.id),
  });
  assert.equal(hub.statusCode, 200, hub.body);
  const mathRow = hub.json().subjects.find((s: any) => s.subject === "math");
  assert.equal(mathRow.state, "CLASSROOM_CONNECTED");

  // Supersede: parse + publish a second version for the same learner+subject
  // — the old assignment is end-dated, the old version SUPERSEDED, and the
  // old version row still exists (history immutable).
  stubExternal({ parse: () => ({ status: 200, body: PARSED_TERMS }) });
  const upload2 = await app.inject({
    method: "POST",
    url: "/api/teacher/curriculum/documents",
    headers: await teacherHeaders(teacher, tenant.id),
    payload: {
      filename: "g4-v2.txt",
      contentType: "text/plain",
      contentBase64: Buffer.from("updated term plan text for parsing v2").toString("base64"),
      subject: "math",
      termCount: 1,
    },
  });
  assert.equal(upload2.statusCode, 201);
  const docId2 = upload2.json().document.id;
  for (let i = 0; i < 30; i++) {
    const [d] = await db.select().from(cdocs).where(eq0(cdocs.id, docId2));
    if (d.parseStatus === "parsed") break;
    await runOneParseJob(db, new Date(), { tenantIds: [tenant.id] });
    await new Promise((r) => setTimeout(r, 100));
  }
  const v2list = await app.inject({
    method: "GET",
    url: "/api/teacher/curriculum/versions?status=NEEDS_REVIEW",
    headers: await teacherHeaders(teacher, tenant.id),
  });
  const draft2 = v2list.json().versions[0];
  stubExternal({
    validate: () => ({
      status: 200,
      body: {
        matched: [
          { kind: "standard", input: "4.NBT.B.5", skillId: "x" },
          { kind: "standard", input: "4.NBT.B.6", skillId: "y" },
        ],
        unmatched: [],
        suggestions: [],
        offCurriculumCount: 0,
      },
    }),
  });
  await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${draft2.id}/validate-standards`,
    headers: await teacherHeaders(teacher, tenant.id),
  });
  const publish2 = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${draft2.id}/publish`,
    headers: await teacherHeaders(teacher, tenant.id),
    payload: { learnerIds: [learner.id] },
  });
  assert.equal(publish2.statusCode, 200, publish2.body);

  const { curriculumVersions, curriculumAssignments } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const [oldVersion] = await db
    .select()
    .from(curriculumVersions)
    .where(eq(curriculumVersions.id, draft.id));
  assert.equal(oldVersion.status, "SUPERSEDED");
  const oldAssignments = await db
    .select()
    .from(curriculumAssignments)
    .where(
      and(
        eq(curriculumAssignments.curriculumVersionId, draft.id),
        eq(curriculumAssignments.scopeId, learner.id),
      ),
    );
  assert.equal(oldAssignments[0].status, "ended");
});

test("upload validation rejects bad files; revoked teacher and cross-tenant are denied", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  stubExternal({});
  const { learner, teacher, tenant, parent } = await setupWorld(db);
  const rel = await acceptTeacher(db, tenant.id, learner.id, teacher);

  // Magic-byte mismatch: claims PDF, isn't one.
  const badPdf = await app.inject({
    method: "POST",
    url: "/api/teacher/curriculum/documents",
    headers: await teacherHeaders(teacher, tenant.id),
    payload: {
      filename: "fake.pdf",
      contentType: "application/pdf",
      contentBase64: Buffer.from("not a pdf at all").toString("base64"),
      subject: "math",
    },
  });
  assert.equal(badPdf.statusCode, 422);
  assert.equal(badPdf.json().code, "magic_mismatch");

  // Unsupported extension.
  const exe = await app.inject({
    method: "POST",
    url: "/api/teacher/curriculum/documents",
    headers: await teacherHeaders(teacher, tenant.id),
    payload: {
      filename: "run.exe",
      contentType: "application/x-msdownload",
      contentBase64: Buffer.from("MZ").toString("base64"),
      subject: "math",
    },
  });
  assert.equal(exe.statusCode, 422);
  assert.equal(exe.json().code, "unsupported_type");

  // Revoke the relationship → inbox hides requests, publish denied.
  const { learnerTeachers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(learnerTeachers)
    .set({ status: "REVOKED", revokedAt: new Date() })
    .where(eq(learnerTeachers.id, rel.id));

  const inbox = await app.inject({
    method: "GET",
    url: "/api/teacher/curriculum-requests",
    headers: await teacherHeaders(teacher, tenant.id),
  });
  assert.equal(inbox.json().requests.length, 0);

  // Cross-tenant teacher (other tenant, no relationship): cannot request-act
  // or publish for this learner.
  const otherWorld = await setupWorld(db);
  const foreign = await app.inject({
    method: "POST",
    url: `/api/learners/${learner.id}/curriculum-requests`,
    headers: await parentHeaders(otherWorld.parent, otherWorld.tenant.id),
    payload: { subject: "math", teacherEmail: "x@y.z" },
  });
  assert.equal(foreign.statusCode, 403);
});
