import { generateKeyPairSync, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyComplementarySuppression } from "../src/routes/district-insights.js";
import { extractPdfText } from "../src/runners/pdf-document.js";

if (process.env.DATABASE_URL && !process.env.JWT_PRIVATE_KEY) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.JWT_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  process.env.JWT_PUBLIC_KEY = publicKey.export({ type: "spki", format: "pem" }).toString();
}
process.env.AUDIT_SVC_URL ??= "http://127.0.0.1:9";

const RUN = Boolean(process.env.DATABASE_URL);

describe("B14 complementary suppression (unit)", () => {
  it("suppresses k < 10 cells and complementarily suppresses the next-smallest sibling so totals cannot be differenced", () => {
    const released = applyComplementarySuppression([
      { metricId: "learners", dimension: "summary", groupId: "", groupLabel: "District", contributors: 25, value: 20, denominator: 25 },
      { metricId: "learners", dimension: "school", groupId: "s-large", groupLabel: "Large", contributors: 12, value: 10, denominator: 12 },
      { metricId: "learners", dimension: "school", groupId: "s-med", groupLabel: "Medium", contributors: 10, value: 8, denominator: 10 },
      { metricId: "learners", dimension: "school", groupId: "s-small", groupLabel: "Small", contributors: 3, value: 2, denominator: 3 },
    ]);
    const byId = new Map(released.map((r) => [`${r.dimension}:${r.groupId}`, r]));
    expect(byId.get("summary:")?.status).toBe("measured");
    expect(byId.get("school:s-small")?.status).toBe("suppressed");
    // Medium (contributors=10) is next-smallest and must be complementarily suppressed!
    expect(byId.get("school:s-med")?.status).toBe("suppressed");
    expect(byId.get("school:s-large")?.status).toBe("measured");
    // Suppressed cells carry no leaked numeric fields
    expect("value" in (byId.get("school:s-small") as any)).toBe(false);
    expect("denominator" in (byId.get("school:s-small") as any)).toBe(false);
  });
});

describe.skipIf(!RUN)("B14-B16 district insights & board exports (real Postgres)", () => {
  let db: any;
  let teardown: (() => Promise<void>) | null = null;
  let app: any;
  let signJWT: any;
  let tenantId: string;
  let otherTenantId: string;
  let schoolLargeId: string;
  let schoolSmallId: string;
  let daJwt: string;
  let saLargeJwt: string;
  let saSmallJwt: string;
  let otherDaJwt: string;

  beforeAll(async () => {
    const s = await import("@aivo/db");
    ({ signJWT } = await import("@aivo/security"));
    const provisioned = await s.provisionTestDatabase();
    db = provisioned.db;
    teardown = provisioned.teardown;

    const { buildApp } = await import("../src/server.js");
    app = await buildApp({ db });
    await app.ready();

    tenantId = randomUUID();
    otherTenantId = randomUUID();
    await db.insert(s.tenants).values([
      { id: tenantId, name: "Insights District", type: "B2B_DISTRICT" },
      { id: otherTenantId, name: "Foreign District", type: "B2B_DISTRICT" },
    ] as any);

    schoolLargeId = randomUUID();
    schoolSmallId = randomUUID();
    await db.insert(s.schools).values([
      { id: schoolLargeId, tenantId, name: "North High" },
      { id: schoolSmallId, tenantId, name: "West Micro" },
    ] as any);

    const daId = randomUUID();
    const otherDaId = randomUUID();
    const saLargeId = randomUUID();
    const saSmallId = randomUUID();
    const parentId = randomUUID();
    await db.insert(s.users).values([
      { id: daId, tenantId, name: "DA", email: `da-${tenantId}@test.local`, role: "DISTRICT_ADMIN" },
      { id: otherDaId, tenantId: otherTenantId, name: "Other DA", email: `oda-${otherTenantId}@test.local`, role: "DISTRICT_ADMIN" },
      { id: saLargeId, tenantId, name: "SA Large", email: `sal-${tenantId}@test.local`, role: "SCHOOL_ADMIN" },
      { id: saSmallId, tenantId, name: "SA Small", email: `sas-${tenantId}@test.local`, role: "SCHOOL_ADMIN" },
      { id: parentId, tenantId, name: "Parent", email: `p-${tenantId}@test.local`, role: "PARENT" },
    ] as any);
    await db.insert(s.staffAssignments).values([
      { tenantId, userId: saLargeId, schoolId: schoolLargeId, role: "SCHOOL_ADMIN", assignedBy: daId },
      { tenantId, userId: saSmallId, schoolId: schoolSmallId, role: "SCHOOL_ADMIN", assignedBy: daId },
    ] as any);

    // Seed 10 learners in schoolLarge and 2 learners in schoolSmall (total = 12)
    for (let i = 0; i < 12; i++) {
      const sid = i < 10 ? schoolLargeId : schoolSmallId;
      const luId = randomUUID();
      const lId = randomUUID();
      await db.insert(s.users).values({ id: luId, tenantId, name: `Learner ${i}`, role: "LEARNER" } as any);
      await db.insert(s.learners).values({
        id: lId,
        tenantId,
        userId: luId,
        parentId,
        schoolId: sid,
        gradeLevel: i < 10 ? "4" : "5",
        name: `Learner ${i}`,
      } as any);
      // 1 completed lesson per learner so active = 12
      await db.insert(s.lessonSessions).values({
        tenantId,
        learnerId: lId,
        tutorSku: "math-tutor-v1",
        subject: "math",
        status: "COMPLETED",
      } as any);
      // Homework sessions: 10 verified, 1 answer-revealed (excluded from verified numerator)
      if (i < 11) {
        const [hwAssign] = await db
          .insert(s.homeworkAssignments)
          .values({
            learnerId: lId,
            subject: "math",
            homeworkMode: "STANDARD",
            status: "COMPLETED",
          } as any)
          .returning();
        await db.insert(s.homeworkSessions).values({
          homeworkAssignmentId: hwAssign.id,
          learnerId: lId,
          endedAt: new Date(),
          completionEvidence: {
            answerRevealed: i === 10,
            independentWorkVerified: true,
            learnerStepCount: 3,
          },
        } as any);
      }
    }

    daJwt = await signJWT({ sub: daId, tenantId, role: "DISTRICT_ADMIN" } as any, "10m");
    otherDaJwt = await signJWT({ sub: otherDaId, tenantId: otherTenantId, role: "DISTRICT_ADMIN" } as any, "10m");
    saLargeJwt = await signJWT({ sub: saLargeId, tenantId, role: "SCHOOL_ADMIN" } as any, "10m");
    saSmallJwt = await signJWT({ sub: saSmallId, tenantId, role: "SCHOOL_ADMIN" } as any, "10m");
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await teardown?.();
  });

  it("enforces k>=10, complementary suppression, answer-reveal exclusion, and frozen board snapshots", async () => {
    // Cross-tenant denied
    const cross = await app.inject({
      method: "GET",
      url: `/api/reports/districts/${tenantId}/insights`,
      headers: { authorization: `Bearer ${otherDaJwt}` },
    });
    expect(cross.statusCode).toBe(403);

    // School admin cannot call district endpoint
    const wrongRole = await app.inject({
      method: "GET",
      url: `/api/reports/districts/${tenantId}/insights`,
      headers: { authorization: `Bearer ${saLargeJwt}` },
    });
    expect(wrongRole.statusCode).toBe(403);

    // District insights snapshot
    const res = await app.inject({
      method: "GET",
      url: `/api/reports/districts/${tenantId}/insights`,
      headers: { authorization: `Bearer ${daJwt}` },
    });
    expect(res.statusCode).toBe(200);
    const snap = res.json();
    expect(snap.contract).toBe("district-insights.v1");
    expect(snap.issuer).toBe("reports-svc");
    expect(snap.disclosure.minimumContributors).toBe(10);
    expect(snap.disclosure.complementarySuppression).toBe(true);
    expect(snap.disclosure.boardReleased).toBe(true);
    expect(snap.disclosure.boardSnapshotId).toBe(snap.snapshotId);

    // Summary learners is measured: 12 / 12
    const summaryLearners = snap.rows.find((r: any) => r.dimension === "summary" && r.groupId === "" && r.metricId === "learners");
    expect(summaryLearners).toMatchObject({ status: "measured", value: 12, denominator: 12 });

    // Homework verified excludes the 1 answerRevealed=true session: 10 / 11
    const hw = snap.rows.find((r: any) => r.dimension === "summary" && r.groupId === "" && r.metricId === "homework");
    expect(hw).toMatchObject({ status: "measured", value: 10, denominator: 11 });

    // School breakdown: small school (k=2) suppressed AND large school complementarily suppressed!
    const smallSchool = snap.rows.find((r: any) => r.dimension === "school" && r.groupId === schoolSmallId);
    const largeSchool = snap.rows.find((r: any) => r.dimension === "school" && r.groupId === schoolLargeId);
    expect(smallSchool.status).toBe("suppressed");
    expect(largeSchool.status).toBe("suppressed");

    // Small school admin view (k=2) returns status "suppressed"
    const saSmallRes = await app.inject({
      method: "GET",
      url: `/api/reports/schools/${schoolSmallId}/insights`,
      headers: { authorization: `Bearer ${saSmallJwt}` },
    });
    expect(saSmallRes.statusCode).toBe(200);
    expect(saSmallRes.json().status).toBe("suppressed");

    // Cross-campus school admin denied
    const saCross = await app.inject({
      method: "GET",
      url: `/api/reports/schools/${schoolSmallId}/insights`,
      headers: { authorization: `Bearer ${saLargeJwt}` },
    });
    expect(saCross.statusCode).toBe(403);

    // Frozen board snapshot read returns exact same snapshotId
    const frozen = await app.inject({
      method: "GET",
      url: `/api/reports/districts/${tenantId}/insights?audience=board&snapshotId=${snap.snapshotId}`,
      headers: { authorization: `Bearer ${daJwt}` },
    });
    expect(frozen.statusCode).toBe(200);
    expect(frozen.json().snapshotId).toBe(snap.snapshotId);
    expect(frozen.json().disclosure.boardSnapshotId).toBe(snap.snapshotId);

    // B16: Create & download board CSV + PDF exports (with idempotency)
    const csvKey = randomUUID();
    const csvJobRes = await app.inject({
      method: "POST",
      url: `/api/reports/districts/${tenantId}/board-exports`,
      headers: { authorization: `Bearer ${daJwt}`, "idempotency-key": csvKey },
      payload: { snapshotId: snap.snapshotId, format: "csv" },
    });
    expect(csvJobRes.statusCode).toBe(200);
    const csvJob = csvJobRes.json();
    expect(csvJob.status).toBe("ready");

    // Idempotent replay returns same job id
    const csvReplay = await app.inject({
      method: "POST",
      url: `/api/reports/districts/${tenantId}/board-exports`,
      headers: { authorization: `Bearer ${daJwt}`, "idempotency-key": csvKey },
      payload: { snapshotId: snap.snapshotId, format: "csv" },
    });
    expect(csvReplay.statusCode).toBe(200);
    expect(csvReplay.json().id).toBe(csvJob.id);

    // Key reuse with different format -> 409 conflict
    const csvConflict = await app.inject({
      method: "POST",
      url: `/api/reports/districts/${tenantId}/board-exports`,
      headers: { authorization: `Bearer ${daJwt}`, "idempotency-key": csvKey },
      payload: { snapshotId: snap.snapshotId, format: "pdf" },
    });
    expect(csvConflict.statusCode).toBe(409);

    // Download CSV & verify suppression
    const csvDl = await app.inject({
      method: "GET",
      url: `/api/reports/districts/${tenantId}/board-exports/${csvJob.id}/download`,
      headers: { authorization: `Bearer ${daJwt}` },
    });
    expect(csvDl.statusCode).toBe(200);
    expect(csvDl.headers["content-type"]).toContain("text/csv");
    expect(csvDl.body).toContain("suppressed");
    expect(csvDl.body).not.toContain(`"${schoolSmallId}","West Micro","measured"`);

    // Create, poll, and download PDF
    const pdfJobRes = await app.inject({
      method: "POST",
      url: `/api/reports/districts/${tenantId}/board-exports`,
      headers: { authorization: `Bearer ${daJwt}`, "idempotency-key": randomUUID() },
      payload: { snapshotId: snap.snapshotId, format: "pdf" },
    });
    expect(pdfJobRes.statusCode).toBe(200);
    const pdfJob = pdfJobRes.json();

    const pollRes = await app.inject({
      method: "GET",
      url: `/api/reports/districts/${tenantId}/board-exports/${pdfJob.id}`,
      headers: { authorization: `Bearer ${daJwt}` },
    });
    expect(pollRes.statusCode).toBe(200);
    expect(pollRes.json().id).toBe(pdfJob.id);

    const pdfDl = await app.inject({
      method: "GET",
      url: `/api/reports/districts/${tenantId}/board-exports/${pdfJob.id}/download`,
      headers: { authorization: `Bearer ${daJwt}` },
    });
    expect(pdfDl.statusCode).toBe(200);
    expect(pdfDl.headers["content-type"]).toBe("application/pdf");
    expect(pdfDl.rawPayload.subarray(0, 8).toString("latin1")).toContain("%PDF-1.4");
    const pdfLines = extractPdfText(pdfDl.rawPayload as Buffer);
    expect(pdfLines.some((l) => l.includes(snap.snapshotId))).toBe(true);

    // School admin cannot create or download board exports
    const saExport = await app.inject({
      method: "POST",
      url: `/api/reports/districts/${tenantId}/board-exports`,
      headers: { authorization: `Bearer ${saLargeJwt}` },
      payload: { snapshotId: snap.snapshotId, format: "pdf" },
    });
    expect(saExport.statusCode).toBe(403);
  });
});
