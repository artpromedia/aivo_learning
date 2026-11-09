/**
 * Round 2 / D2 — role-report PDF export, real Postgres + a real family-svc.
 *
 * reports-svc builds a role report from the family-svc reads the screen
 * shows, fetched with the caller's own session. So this suite boots the real
 * family-svc route modules (teacher, therapist, learner reports) on an
 * ephemeral port against the same database, and reports-svc reads them over
 * HTTP — the KPI equality below is checked against the very read the mobile
 * screen calls, not a copy of its logic.
 *
 * Covered: create → render → signed download (real PDF bytes, checksum);
 * the KPI block equals GET /api/family/teacher/report-kpis line for line;
 * idempotent create (replay + key reuse); scope denials (wrong role,
 * caregiver without a grant, stranger, wrong principal, no user session);
 * link expiry and bad tokens; source outage → typed failed job.
 *
 * Skips unless DATABASE_URL is set. D2_FIXTURES_FILE=<path> appends captured payloads.
 */
import { generateKeyPairSync, randomUUID, createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// One RS256 keypair for every @aivo/security instance in this process (the
// test's signJWT, family-svc's verifier and reports-svc's auth hook).
if (process.env.DATABASE_URL && !process.env.JWT_PRIVATE_KEY) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.JWT_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  process.env.JWT_PUBLIC_KEY = publicKey.export({ type: "spki", format: "pem" }).toString();
}
process.env.REPORTS_ARTIFACT_LOCAL_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), "d2-role-exports-"));
// Best-effort audit emitter: point it at a closed port so it fails fast.
process.env.AUDIT_SVC_URL ??= "http://127.0.0.1:9";

const RUN = Boolean(process.env.DATABASE_URL);
// The service's logger owns stdout under vitest, so fixtures go to a file.
const fx = (label: string, body: unknown) => {
  const file = process.env.D2_FIXTURES_FILE;
  if (file) fs.appendFileSync(file, `D2_FIXTURE ${label} ${JSON.stringify(body)}\n`);
};

let db: any;
let teardown: (() => Promise<void>) | null = null;
let family: any;
let familyUrl = "";
let reports: any;
let s: any;
let signJWT: any;

interface Principal { id: string; jwt: string }
let w: {
  tenantId: string;
  learnerId: string;
  teacher: Principal;
  otherTeacher: Principal;
  therapist: Principal;
  parent: Principal;
  strangerParent: Principal;
  caregiverNoGrant: Principal;
  caregiverReports: Principal;
};

async function seed() {
  const tenantId = randomUUID();
  await db.insert(s.tenants).values({ id: tenantId, name: "D2 reports", slug: `d2r-${tenantId}` });
  const mk = async (role: string, name: string): Promise<Principal> => {
    const id = randomUUID();
    await db.insert(s.users).values({ id, tenantId, name, email: `${id}@example.test`, role });
    return { id, jwt: await signJWT({ sub: id, tenantId, role }, "10m") };
  };
  const parent = await mk("PARENT", "Pat Parent");
  const teacher = await mk("TEACHER", "Tess Teacher");
  const otherTeacher = await mk("TEACHER", "Other Teacher");
  const therapist = await mk("THERAPIST", "Theo Therapist");
  const strangerParent = await mk("PARENT", "Stranger Parent");
  const caregiverNoGrant = await mk("CAREGIVER", "Cal NoGrant");
  const caregiverReports = await mk("CAREGIVER", "Cara Reports");
  const learnerIds: string[] = [];
  for (const [name, mastery] of [["Ada", { math: { add: 80 } }], ["Ben", { ela: { read: 50 } }], ["Cy", null]] as const) {
    const user = await mk("LEARNER", name);
    const learnerId = randomUUID();
    learnerIds.push(learnerId);
    await db.insert(s.learners).values({ id: learnerId, tenantId, userId: user.id, name: `${name} Learner`, parentId: parent.id });
    await db.insert(s.learnerTeachers).values({ tenantId, learnerId, teacherUserId: teacher.id, teacherEmail: `${teacher.id}@example.test`, invitedBy: parent.id, status: "ACCEPTED" });
    if (mastery) await db.insert(s.brainStates).values({ tenantId, learnerId, masteryLevels: mastery });
  }
  const learnerId = learnerIds[0];
  await db.insert(s.iepGoals).values({ learnerId, goalText: "Read CVC words" });
  await db.insert(s.learnerTherapists).values({ tenantId, learnerId, therapistUserId: therapist.id, therapistEmail: `${therapist.id}@example.test`, invitedBy: parent.id, status: "ACCEPTED" });
  await db.insert(s.therapySessions).values({ tenantId, learnerId, sessionDate: new Date(Date.now() - 2 * 86_400_000), duration: "30 min" });
  const [grant] = await db
    .insert(s.learnerAccessGrants)
    .values({ tenantId, learnerId, grantedBy: parent.id, userId: caregiverReports.id, relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED" })
    .returning();
  await db.insert(s.accessGrantPermissions).values([
    { grantId: grant.id, permissionKey: "caregiver.reports.view", grantedBy: parent.id },
    { grantId: grant.id, permissionKey: "caregiver.reports.download", grantedBy: parent.id },
  ]);
  w = { tenantId, learnerId, teacher, otherTeacher, therapist, parent, strangerParent, caregiverNoGrant, caregiverReports };
}

async function call(app: any, method: string, url: string, jwt: string | null, payload?: unknown, headers: Record<string, string> = {}) {
  const res = await app.inject({
    method,
    url,
    headers: { ...(jwt ? { authorization: `Bearer ${jwt}` } : {}), ...headers },
    ...(payload !== undefined ? { payload } : {}),
  });
  let body: any = null;
  try { body = res.json(); } catch { body = res.rawPayload; }
  return { status: res.statusCode, body, headers: res.headers, raw: res.rawPayload as Buffer };
}

async function exportAndDownload(jwt: string, payload: Record<string, unknown>) {
  const created = await call(reports, "POST", "/api/reports/role-exports", jwt, payload, { "idempotency-key": randomUUID() });
  expect(created.status, JSON.stringify(created.body)).toBe(202);
  const job = await call(reports, "GET", `/api/reports/role-exports/${created.body.job.id}`, jwt);
  expect(job.status).toBe(200);
  expect(job.body.job.status, JSON.stringify(job.body)).toBe("ready");
  const link = await call(reports, "POST", `/api/reports/role-exports/${created.body.job.id}/download-link`, jwt);
  expect(link.status).toBe(200);
  // The download is authorized by the link alone.
  const file = await call(reports, "GET", link.body.url, null);
  expect(file.status).toBe(200);
  return { created, job, link, file };
}

describe.skipIf(!RUN)("role-report PDF export (Postgres + family-svc)", () => {
  beforeAll(async () => {
    s = await import("@aivo/db");
    ({ signJWT } = await import("@aivo/security"));
    const provisioned = await s.provisionTestDatabase();
    db = provisioned.db;
    teardown = provisioned.teardown;

    const Fastify = (await import("fastify")).default;
    family = Fastify({ logger: false });
    family.decorate("db", db);
    const { registerTeacherRoutes } = await import("../../family-svc/src/routes/teacher.js");
    const { registerTherapistRoutes } = await import("../../family-svc/src/routes/therapist.js");
    const { registerReportsRecsRoutes } = await import("../../family-svc/src/routes/reports-recs.js");
    await registerTeacherRoutes(family);
    await registerTherapistRoutes(family);
    await registerReportsRecsRoutes(family);
    familyUrl = await family.listen({ port: 0, host: "127.0.0.1" });

    const { buildApp, FamilyReadClient } = await import("../src/index.js");
    reports = await buildApp({ db, familyReadClient: new FamilyReadClient({ baseUrl: familyUrl }) });
    await reports.ready();
    await seed();
  }, 240_000);

  afterAll(async () => {
    await reports?.close();
    await family?.close();
    await teardown?.();
  });

  it("teacher class report: create → render → signed download; KPIs equal the report-kpis read", async () => {
    const { created, job, link, file } = await exportAndDownload(w.teacher.jwt, { kind: "teacher_class" });
    fx("export.download.200.headers", {
      "content-type": file.headers["content-type"],
      "content-disposition": file.headers["content-disposition"],
      "cache-control": file.headers["cache-control"],
      bytes: file.raw.length,
      head: file.raw.subarray(0, 8).toString("latin1"),
    });
    fx("export.create.202", created.body);
    fx("export.read.200", job.body);
    fx("export.link.200", link.body);
    expect(created.body.job.status).toBe("queued");
    expect(created.body.job.kind).toBe("teacher_class");
    expect(Object.keys(created.body.receipt).sort()).toEqual(
      ["operationId", "actionKey", "actor", "impersonator", "at", "result", "auditStatus", "auditRef", "reason", "reference", "deliveryStatus", "resource", "scope", "receiptPath"].sort(),
    );
    expect(created.body.receipt.actionKey).toBe("report.role_export.create");
    expect(created.body.receipt.actor.displayName).toBe("Tess Teacher");
    expect(created.body.receipt.resource).toEqual({ type: "report_export", id: created.body.job.id });

    expect(file.headers["content-type"]).toBe("application/pdf");
    expect(file.raw.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(file.raw.subarray(-6).toString("latin1")).toBe("%%EOF\n");
    expect(createHash("sha256").update(file.raw).digest("hex")).toBe(job.body.job.checksum);
    expect(job.body.job.sources.map((x: any) => x.query)).toEqual([
      "GET /api/family/teacher/report-kpis",
      "GET /api/family/teacher/reports",
    ]);

    // The screen's own read, as the same teacher.
    const kpiRes = await fetch(`${familyUrl}/api/family/teacher/report-kpis`, { headers: { authorization: `Bearer ${w.teacher.jwt}` } });
    const kpis = (await kpiRes.json()) as Array<{ label: string; value: string; detail?: string }>;
    expect(kpis.length).toBe(4);
    const { extractPdfText, kpiLine } = await import("../src/index.js");
    const text = extractPdfText(file.raw);
    const start = text.indexOf("Key figures");
    const end = text.indexOf("Reports", start);
    const block = text.slice(start + 1, end).filter((l) => /: /.test(l));
    fx("export.pdf.text", { reportKpisRead: kpis, pdfLines: text });
    // Line for line, in order, the same label and value — never a different number.
    expect(block).toEqual(kpis.map(kpiLine));
    for (const k of kpis) if (k.detail) expect(text).toContain(k.detail);
    // Sanity: the numbers are real (3 students, 2 measured, 1 on IEP).
    expect(block).toContain("Students covered: 3");
    expect(block).toContain("On IEP: 1");
    expect(block).toContain("Avg mastery: 65%");
    // The three roster reports are listed.
    expect(text.filter((l) => l.includes("Progress Report - progress")).length).toBe(3);

    const after = await call(reports, "GET", `/api/reports/role-exports/${created.body.job.id}`, w.teacher.jwt);
    expect(after.body.job.downloads.count).toBe(1);
  });

  it("idempotent create: same key replays the exact response; a different body is 409", async () => {
    const key = randomUUID();
    const first = await call(reports, "POST", "/api/reports/role-exports", w.teacher.jwt, { kind: "teacher_class" }, { "idempotency-key": key });
    expect(first.status).toBe(202);
    const again = await call(reports, "POST", "/api/reports/role-exports", w.teacher.jwt, { kind: "teacher_class" }, { "idempotency-key": key });
    expect(again.status).toBe(202);
    expect(again.headers["idempotent-replay"]).toBe("true");
    expect(again.body).toEqual(first.body);
    const { eq, and } = await import("drizzle-orm");
    const rows = await db.select().from(s.reportRuns).where(and(eq(s.reportRuns.requestedBy, w.teacher.id), eq(s.reportRuns.operationId, first.body.receipt.operationId)));
    expect(rows.length).toBe(1);
    const reused = await call(reports, "POST", "/api/reports/role-exports", w.teacher.jwt, { kind: "learner_reports", learnerId: w.learnerId }, { "idempotency-key": key });
    expect(reused.status).toBe(409);
    expect(reused.body.code).toBe("idempotency_key_reused");
    const noKey = await call(reports, "POST", "/api/reports/role-exports", w.teacher.jwt, { kind: "teacher_class" });
    expect(noKey.status).toBe(400);
    expect(noKey.body.code).toBe("idempotency_key_required");
  });

  it("therapist caseload and learner reports render for their own learners", async () => {
    const therapistExport = await exportAndDownload(w.therapist.jwt, { kind: "therapist_caseload" });
    const { extractPdfText } = await import("../src/index.js");
    const therapistText = extractPdfText(therapistExport.file.raw);
    const kpiRes = await fetch(`${familyUrl}/api/family/therapist/kpis`, { headers: { authorization: `Bearer ${w.therapist.jwt}` } });
    const kpis = (await kpiRes.json()) as Array<{ label: string; value: string }>;
    for (const k of kpis) expect(therapistText).toContain(`${k.label}: ${k.value}`);
    expect(therapistText).toContain("Caseload: 1");

    for (const who of [w.parent, w.caregiverReports, w.teacher]) {
      const out = await exportAndDownload(who.jwt, { kind: "learner_reports", learnerId: w.learnerId });
      expect(out.job.body.job.learnerId).toBe(w.learnerId);
      expect(extractPdfText(out.file.raw)).toContain(`Learner: ${w.learnerId}`);
    }
  });

  it("scope denials are typed and write nothing", async () => {
    const before = (await db.select().from(s.reportRuns)).length;
    const wrongRole = await call(reports, "POST", "/api/reports/role-exports", w.therapist.jwt, { kind: "teacher_class" }, { "idempotency-key": randomUUID() });
    expect(wrongRole.status).toBe(403);
    expect(wrongRole.body.code).toBe("role_report_kind_forbidden");
    fx("export.create.403", wrongRole.body);

    const noGrant = await call(reports, "POST", "/api/reports/role-exports", w.caregiverNoGrant.jwt, { kind: "learner_reports", learnerId: w.learnerId }, { "idempotency-key": randomUUID() });
    expect(noGrant.status).toBe(403);
    expect(typeof noGrant.body.code).toBe("string");
    fx("export.create.403.policy", noGrant.body);
    const stranger = await call(reports, "POST", "/api/reports/role-exports", w.strangerParent.jwt, { kind: "learner_reports", learnerId: w.learnerId }, { "idempotency-key": randomUUID() });
    expect(stranger.status).toBe(403);
    const otherTeacher = await call(reports, "POST", "/api/reports/role-exports", w.otherTeacher.jwt, { kind: "learner_reports", learnerId: w.learnerId }, { "idempotency-key": randomUUID() });
    expect(otherTeacher.status).toBe(403);

    const badKind = await call(reports, "POST", "/api/reports/role-exports", w.teacher.jwt, { kind: "everything" }, { "idempotency-key": randomUUID() });
    expect(badKind.status).toBe(422);
    expect(badKind.body.code).toBe("invalid_kind");
    const noLearner = await call(reports, "POST", "/api/reports/role-exports", w.parent.jwt, { kind: "learner_reports" }, { "idempotency-key": randomUUID() });
    expect(noLearner.body.code).toBe("learner_id_required");

    // The dev x-actor headers are not a user session.
    const headersOnly = await call(reports, "POST", "/api/reports/role-exports", null, { kind: "teacher_class" }, {
      "idempotency-key": randomUUID(), "x-actor-id": w.teacher.id, "x-actor-role": "teacher", "x-tenant-id": w.tenantId,
    });
    expect(headersOnly.status).toBe(401);
    expect(headersOnly.body.code).toBe("user_session_required");
    expect((await db.select().from(s.reportRuns)).length).toBe(before);
  });

  it("another principal cannot read, sign or fetch someone else's export", async () => {
    const created = await call(reports, "POST", "/api/reports/role-exports", w.teacher.jwt, { kind: "teacher_class" }, { "idempotency-key": randomUUID() });
    const id = created.body.job.id;
    const read = await call(reports, "GET", `/api/reports/role-exports/${id}`, w.otherTeacher.jwt);
    expect(read.status).toBe(404);
    expect(read.body).toEqual({ error: "not_found", code: "export_not_found" });
    fx("export.read.404", read.body);
    const sign = await call(reports, "POST", `/api/reports/role-exports/${id}/download-link`, w.otherTeacher.jwt);
    expect(sign.status).toBe(404);
    // The generic run routes refuse role exports to anyone but the requester.
    const generic = await call(reports, "GET", `/api/reports/runs/${id}/download`, w.otherTeacher.jwt);
    expect(generic.status).toBe(403);
  });

  it("signed links: bad token, expired link, expired artifact", async () => {
    const { created, link } = await exportAndDownload(w.teacher.jwt, { kind: "teacher_class" });
    const id = created.body.job.id;
    const forged = await call(reports, "GET", `/api/reports/role-exports/download?job=${id}&token=${"0".repeat(64)}`, null);
    expect(forged.status).toBe(403);
    expect(forged.body.code).toBe("invalid_download_token");
    const { eq } = await import("drizzle-orm");
    await db.update(s.reportRuns).set({ downloadExpiresAt: new Date(Date.now() - 1000) }).where(eq(s.reportRuns.id, id));
    const late = await call(reports, "GET", link.body.url, null);
    expect(late.status).toBe(403);
    expect(late.body.code).toBe("download_link_expired");
    fx("export.download.403", late.body);
    await db.update(s.reportRuns).set({ artifactExpiresAt: new Date(Date.now() - 1000) }).where(eq(s.reportRuns.id, id));
    const job = await call(reports, "GET", `/api/reports/role-exports/${id}`, w.teacher.jwt);
    expect(job.body.job.status).toBe("expired");
    const resign = await call(reports, "POST", `/api/reports/role-exports/${id}/download-link`, w.teacher.jwt);
    expect(resign.status).toBe(410);
    expect(resign.body.code).toBe("export_expired");
    fx("export.link.410", resign.body);
  });

  it("a family-svc outage fails the job with a typed, retryable class — never a PDF of guesses", async () => {
    const { buildApp, FamilyReadClient } = await import("../src/index.js");
    const isolated = await buildApp({ db, familyReadClient: new FamilyReadClient({ baseUrl: "http://127.0.0.1:9", deadlineMs: 1000 }) });
    await isolated.ready();
    try {
      const created = await call(isolated, "POST", "/api/reports/role-exports", w.teacher.jwt, { kind: "teacher_class" }, { "idempotency-key": randomUUID() });
      expect(created.status).toBe(202);
      const job = await call(isolated, "GET", `/api/reports/role-exports/${created.body.job.id}`, w.teacher.jwt);
      expect(job.body.job.status).toBe("failed");
      expect(job.body.job.errorClass).toBe("source_unavailable");
      expect(job.body.job.retryable).toBe(true);
      fx("export.read.200.failed", job.body);
      const sign = await call(isolated, "POST", `/api/reports/role-exports/${created.body.job.id}/download-link`, w.teacher.jwt);
      expect(sign.status).toBe(409);
      expect(sign.body.code).toBe("export_failed");
    } finally {
      await isolated.close();
    }
  });
});
