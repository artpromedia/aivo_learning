/**
 * Canonical IEP source-document pipeline (WS7).
 *
 * Integration tests against a REAL Postgres (SKIPPED without DATABASE_URL —
 * same convention as the sibling suites), the LOCAL storage backend
 * (IEP_DOCS_DATA_DIR isolated per run), a mock clamd TCP socket, and a mock
 * OCR HTTP server. Pins:
 *   · byte-for-byte round trip: multipart upload → download identical bytes,
 *     sha256 matches; extraction produces review-ready ingestion rows
 *   · magic-byte spoof / encrypted PDF / active-content PDF / oversize reject
 *   · infected (mock clamd FOUND) → 422, audited, nothing stored
 *   · scanner down in required mode → 503 av_unavailable, upload HELD
 *     (no row, no object)
 *   · dev upload without a scanner → pending_scan row, download blocked
 *     (clean-only downloads)
 *   · cross-tenant download/delete → non-disclosing 404 (real checkIepAccess)
 *   · delete → object gone + tombstone; legal_hold → 409
 *   · retention job: finalized transient_delete doc purged, legal_hold kept
 *   · OCR contract: refuses non-allowlisted URLs, sends the internal bearer,
 *     times out honestly
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import http from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

const closers: Array<() => Promise<void>> = [];
async function closeAll() {
  await Promise.all(closers.splice(0).map((fn) => fn()));
}

function setEnv(key: string, value: string | undefined) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

async function startClamd(mode: "ok" | "found"): Promise<number> {
  const server = net.createServer((socket) => {
    socket.on("error", () => {});
    let answered = false;
    socket.on("data", () => {
      if (answered) return;
      answered = true;
      socket.write(mode === "ok" ? "stream: OK\0" : "stream: Eicar-Test-Signature FOUND\0");
    });
  });
  closers.push(() => new Promise((r) => server.close(() => r())));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return (server.address() as net.AddressInfo).port;
}

function multipartPayload(
  fields: Record<string, string>,
  file?: { filename: string; contentType: string; data: Buffer },
): { payload: Buffer; headers: Record<string, string> } {
  const boundary = "----aivo-ws7-test-boundary";
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\ncontent-disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  if (file) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\ncontent-disposition: form-data; name="file"; filename="${file.filename}"\r\ncontent-type: ${file.contentType}\r\n\r\n`,
      ),
    );
    parts.push(file.data, Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(parts),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
  };
}

const IEP_TEXT = [
  "PRESENT LEVELS OF PERFORMANCE",
  "Liam reads CVC words and matches 9 of 10 letter sounds with calm focus.",
  "",
  "ANNUAL GOALS",
  "1. By May 2026, given a grade-2 passage, the student will decode multisyllabic words with 80% accuracy across 3 consecutive probes.",
  "",
  "Speech-language therapy 60 min/week.",
  "Accommodations: extended time (1.5x), text-to-speech.",
].join("\n");

function validPdf(): Buffer {
  return Buffer.from(
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
    "latin1",
  );
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const multipart = (await import("@fastify/multipart")).default;
  const { createDb } = await import("@aivo/db");
  const { registerIepDocumentRoutes } = await import("../src/routes/iep-documents.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
  (app as any).db = db;
  await registerIepDocumentRoutes(app);
  await app.ready();
  closers.push(async () => {
    await app.close();
    try {
      await (db as any).$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  });
  return { app, db };
}

interface Fixture {
  tenantId: string;
  otherTenantId: string;
  parentId: string;
  learnerId: string;
  otherAdminId: string;
  parentToken: string;
  learnerToken: string;
  otherAdminToken: string;
}

async function seed(db: any): Promise<Fixture> {
  const { tenants, users, learners } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = Date.now() + Math.floor(Math.random() * 1_000_000);
  const mkTenant = async (name: string) => {
    const [t] = await db.insert(tenants).values({ name: `${name}-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
    return t.id as string;
  };
  const tenantId = await mkTenant("ws7-a");
  const otherTenantId = await mkTenant("ws7-b");
  const mkUser = async (tid: string, role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tid, name, role, email: `${name}-${stamp}@test.local` } as any)
      .returning();
    return u.id as string;
  };
  const parentId = await mkUser(tenantId, "PARENT", "ws7-parent");
  const learnerUserId = await mkUser(tenantId, "LEARNER", "ws7-learner-user");
  const otherAdminId = await mkUser(otherTenantId, "DISTRICT_ADMIN", "ws7-other-admin");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: learnerUserId, parentId, name: "WS7 Learner", gradeLevel: "3" } as any)
    .returning();
  return {
    tenantId,
    otherTenantId,
    parentId,
    learnerId: learner.id as string,
    otherAdminId,
    parentToken: await signJWT({ sub: parentId, role: "PARENT", tenantId }, "5m"),
    learnerToken: await signJWT({ sub: learnerUserId, role: "LEARNER", tenantId }, "5m"),
    otherAdminToken: await signJWT({ sub: otherAdminId, role: "DISTRICT_ADMIN", tenantId: otherTenantId }, "5m"),
  };
}

async function freshDataDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "iep-docs-"));
  process.env.IEP_DOCS_DATA_DIR = dir;
  closers.push(() => fs.rm(dir, { recursive: true, force: true }).catch(() => {}));
  return dir;
}

function upload(app: any, token: string, fx: Fixture, file?: { filename: string; contentType: string; data: Buffer }, extraFields: Record<string, string> = {}) {
  const { payload, headers } = multipartPayload({ learnerId: fx.learnerId, ...extraFields }, file);
  return app.inject({
    method: "POST",
    url: "/api/iep/documents",
    headers: { ...headers, authorization: `Bearer ${token}` },
    payload,
  });
}

test("round trip: multipart upload → clean row + review-ready ingestion → byte-identical download", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    const clamdPort = await startClamd("ok");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(clamdPort));
    setEnv("CLAMAV_TIMEOUT_MS", "2000");
    setEnv("OCR_SVC_URL", undefined);

    const { app, db } = await bootstrap();
    const fx = await seed((app as any).db);

    const data = Buffer.from(IEP_TEXT, "utf8");
    const res = await upload(app, fx.parentToken, fx, { filename: "liam-iep.txt", contentType: "text/plain", data });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.document.scanStatus, "clean");
    assert.equal(body.document.extractionStatus, "complete");
    const { createHash } = await import("node:crypto");
    assert.equal(body.document.sha256, createHash("sha256").update(data).digest("hex"));
    assert.ok(body.ingestion, "extraction complete → review-ready ingestion");
    assert.equal(body.ingestion.status, "review");
    assert.ok(body.ingestion.items.length >= 3, `expected goal+service+accommodation+PLAAFP, got ${body.ingestion.items.length}`);
    assert.ok(body.ingestion.sourceText.includes("ANNUAL GOALS"));

    const dl = await app.inject({
      method: "GET",
      url: `/api/iep/documents/${body.document.id}/download`,
      headers: { authorization: `Bearer ${fx.parentToken}` },
    });
    assert.equal(dl.statusCode, 200);
    assert.ok(dl.rawPayload.equals(data), "downloaded bytes must be identical");
    assert.equal(dl.headers["x-checksum-sha256"], body.document.sha256);
    assert.match(String(dl.headers["content-disposition"]), /attachment/);

    // Decision + finalize round-trip preserves the review contract.
    const itemId = body.ingestion.items[0].id;
    const decide = await app.inject({
      method: "POST",
      url: `/api/iep/ingestions/${body.ingestion.id}/items/${itemId}/decision`,
      headers: { authorization: `Bearer ${fx.parentToken}`, "content-type": "application/json" },
      payload: JSON.stringify({ decision: "accepted" }),
    });
    assert.equal(decide.statusCode, 200);
    assert.equal(decide.json().counts.accepted, 1);

    const stale = await app.inject({
      method: "POST", url: `/api/iep/ingestions/${body.ingestion.id}/finalize`,
      headers: { authorization: `Bearer ${fx.parentToken}` },
      payload: { expectedReview: body.ingestion.reviewToken },
    });
    assert.equal(stale.statusCode, 409, stale.body);
    const unchanged = await app.inject({
      method: "GET", url: `/api/iep/ingestions/${body.ingestion.id}`,
      headers: { authorization: `Bearer ${fx.parentToken}` },
    });
    assert.equal(unchanged.json().status, "review");
    assert.notEqual(unchanged.json().reviewToken, body.ingestion.reviewToken);

    const headers = { authorization: `Bearer ${fx.parentToken}` };
    const reviewPath = `/api/iep/ingestions/${body.ingestion.id}`;
    for (const payload of [{ expectedReview: unchanged.json().reviewToken }, {}]) {
      const incomplete = await app.inject({ method: "POST", url: `${reviewPath}/finalize`, headers, payload });
      assert.equal(incomplete.statusCode, 409, incomplete.body);
      assert.equal(incomplete.json().code, "review_incomplete");
    }
    assert.equal((await db.$client`SELECT id FROM assessment_evidence WHERE learner_id = ${fx.learnerId}`).length, 0);
    for (const item of body.ingestion.items.slice(1)) {
      const reject = await app.inject({
        method: "POST", url: `${reviewPath}/items/${item.id}/decision`, headers, payload: { decision: "rejected" },
      });
      assert.equal(reject.statusCode, 200, reject.body);
    }
    const reviewed = (await app.inject({ method: "GET", url: reviewPath, headers })).json();
    assert.equal(reviewed.status, "review");
    assert.equal(reviewed.counts.pending, 0);
    assert.equal(reviewed.counts.accepted, 1);

    const fin = await app.inject({
      method: "POST",
      url: `/api/iep/ingestions/${body.ingestion.id}/finalize`,
      headers: { authorization: `Bearer ${fx.parentToken}`, "content-type": "application/json" },
      payload: JSON.stringify({ draftProfileId: "web-draft-1", expectedReview: reviewed.reviewToken }),
    });
    assert.equal(fin.statusCode, 200);
    assert.equal(fin.json().acceptedItems.length, 1);
    assert.equal(fin.json().alreadyFinalized, false);
    // Idempotent repeat reports the recorded pointer.
    const fin2 = await app.inject({
      method: "POST",
      url: `/api/iep/ingestions/${body.ingestion.id}/finalize`,
      headers: { authorization: `Bearer ${fx.parentToken}`, "content-type": "application/json" },
      payload: JSON.stringify({}),
    });
    assert.equal(fin2.json().alreadyFinalized, true);
    assert.equal(fin2.json().draftProfileId, "web-draft-1");
  } finally {
    await closeAll();
  }
});

test("a guardian's private upload keeps the source and review owner-only and cannot be finalized as official evidence", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(await startClamd("ok")));
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const uploadResult = await upload(app, fx.parentToken, fx, undefined, { purpose: "private_family_import", text: IEP_TEXT });
    assert.equal(uploadResult.statusCode, 200, uploadResult.body);
    const { ingestion, document } = uploadResult.json();
    const owner = { authorization: `Bearer ${fx.parentToken}` };
    const ownLearner = { authorization: `Bearer ${fx.learnerToken}` };
    const get = (url: string, headers: typeof owner) => app.inject({ method: "GET", url, headers });
    const reviewPath = `/api/iep/ingestions/${ingestion.id}`;
    const filePath = `/api/iep/documents/${document.id}/download`;
    assert.equal((await get(reviewPath, owner)).statusCode, 200);
    assert.equal((await get(filePath, owner)).statusCode, 200);
    assert.equal((await get(reviewPath, ownLearner)).statusCode, 404);
    assert.equal((await get(filePath, ownLearner)).statusCode, 404);
    const decide = await app.inject({ method: "POST", url: `${reviewPath}/items/${ingestion.items[0].id}/decision`,
      headers: owner, payload: { decision: "accepted" } });
    assert.equal(decide.statusCode, 200);
    const publish = await app.inject({ method: "POST", url: `${reviewPath}/finalize`, headers: owner, payload: {} });
    assert.equal(publish.statusCode, 404, publish.body);
  } finally { await closeAll(); }
});

// Wait for the actual row-lock conflict. A sleep cannot tell us whether the
// competing request has reached the database on a busy CI worker.
async function waitForReviewWriter(tx: any) {
  const deadline = Date.now() + 10_000;
  do {
    const [blocked] = await tx`
      SELECT 1 FROM pg_catalog.pg_locks
       WHERE NOT granted AND pg_backend_pid() = ANY(pg_blocking_pids(pid))
       LIMIT 1`;
    if (blocked) return;
    await new Promise<void>((resolve) => setImmediate(resolve));
  } while (Date.now() < deadline);
  assert.fail("The competing review request did not wait for the ingestion lock");
}

test("a sibling correction wins before finalize and stale evidence is never published", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(await startClamd("ok")));
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const uploaded = await upload(app, fx.parentToken, fx, undefined, { text: IEP_TEXT });
    assert.equal(uploaded.statusCode, 200, uploaded.body);
    const { ingestion } = uploaded.json();
    const url = `/api/iep/ingestions/${ingestion.id}`;
    const headers = { authorization: `Bearer ${fx.parentToken}` };
    const get = () => app.inject({ method: "GET", url, headers });
    const finalize = (expectedReview: string, draftProfileId: string) =>
      app.inject({ method: "POST", url: `${url}/finalize`, headers, payload: { expectedReview, draftProfileId } });
    const decide = (itemId: string, decision: string, editedText?: string) =>
      app.inject({ method: "POST", url: `${url}/items/${itemId}/decision`, headers, payload: { decision, editedText } });
    assert.ok(ingestion.items.length > 1);
    for (const token of [fx.learnerToken, fx.otherAdminToken]) {
      const denied = { authorization: `Bearer ${token}` };
      for (const [path, payload] of [
        [`items/${ingestion.items[0].id}/decision`, { decision: "accepted" }],
        ["finalize", {}],
      ] as const) {
        const result = await app.inject({ method: "POST", url: `${url}/${path}`, headers: denied, payload });
        assert.equal(result.statusCode, 404, result.body);
      }
    }
    for (const [index, item] of ingestion.items.entries()) {
      const res = await decide(item.id, index === 0 ? "accepted" : "rejected");
      assert.equal(res.statusCode, 200, res.body);
    }
    const { reviewToken } = (await get()).json();
    const sibling = ingestion.items[1].id;
    const client = db.$client;
    let stale!: Promise<any>;
    await client.begin(async (tx) => {
      await tx`SELECT id FROM iep_ingestions WHERE id = ${ingestion.id} FOR UPDATE`;
      await tx`UPDATE iep_ingestion_items SET decision = 'amended', edited_text = 'Reviewed correction',
        decided_by = ${fx.parentId}, decided_at = now() WHERE id = ${sibling}`;
      stale = Promise.resolve(finalize(reviewToken, "obsolete"));
      await waitForReviewWriter(tx);
    });
    const refused = await stale;
    assert.equal(refused.statusCode, 409, refused.body);
    assert.equal(refused.json().code, "review_changed");
    const current = (await get()).json();
    assert.equal(current.status, "review");
    assert.notEqual(current.reviewToken, reviewToken);
    assert.equal((await client`SELECT id FROM assessment_evidence WHERE learner_id = ${fx.learnerId}`).length, 0);

    // Tokenless callers must also see the latest pending decision under lock.
    let incomplete!: Promise<any>;
    await client.begin(async (tx) => {
      await tx`SELECT id FROM iep_ingestions WHERE id = ${ingestion.id} FOR UPDATE`;
      await tx`UPDATE iep_ingestion_items SET decision = 'pending', decided_by = NULL, decided_at = NULL
        WHERE id = ${sibling}`;
      incomplete = Promise.resolve(app.inject({ method: "POST", url: `${url}/finalize`, headers, payload: {} }));
      await waitForReviewWriter(tx);
    });
    const conflict = await incomplete;
    assert.equal(conflict.statusCode, 409, conflict.body);
    assert.equal(conflict.json().code, "review_incomplete");
    assert.equal((await client`SELECT id FROM assessment_evidence WHERE learner_id = ${fx.learnerId}`).length, 0);
    const restored = await decide(sibling, "amended", "Reviewed correction");
    assert.equal(restored.statusCode, 200, restored.body);
    const token = restored.json().reviewToken;
    const concurrent = await Promise.all([finalize(token, "draft-a"), finalize(token, "draft-b")]);
    for (const result of concurrent) {
      assert.equal(result.statusCode, 200, result.body);
      assert.equal(result.json().acceptedItems.find((item: any) => item.id === sibling)?.text, "Reviewed correction");
    }
    const [first, second] = concurrent.map((res) => res.json());
    assert.notEqual(first.alreadyFinalized, second.alreadyFinalized);
    assert.equal(first.draftProfileId, second.draftProfileId);
    assert.equal(first.officialEvidence.bundleSnapshotId, second.officialEvidence.bundleSnapshotId);
    assert.equal(first.officialEvidence.inserted + second.officialEvidence.inserted, ingestion.items.length);
    const corrected = await decide(sibling, "amended", "Updated after review");
    assert.equal(corrected.statusCode, 200, corrected.body);
    const revised = await finalize(corrected.json().reviewToken, "new-pointer");
    assert.equal(revised.statusCode, 200, revised.body);
    assert.equal(revised.json().draftProfileId, first.draftProfileId);
    assert.equal(revised.json().officialEvidence.superseded, 1);
  } finally { await closeAll(); }
});

test("a queued item decision cannot change a private review after it is saved", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(await startClamd("ok")));
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const uploaded = await upload(app, fx.parentToken, fx, undefined, { purpose: "private_family_import", text: IEP_TEXT });
    assert.equal(uploaded.statusCode, 200, uploaded.body);
    const { ingestion } = uploaded.json();
    const itemId = ingestion.items[0].id;
    const client = db.$client;
    let decision!: Promise<any>;
    await client.begin(async (tx) => {
      await tx`UPDATE iep_ingestions SET status = 'done' WHERE id = ${ingestion.id}`;
      await tx`UPDATE iep_ingestion_items SET decision = 'accepted' WHERE id = ${itemId}`;
      decision = Promise.resolve(app.inject({
        method: "POST", url: `/api/iep/ingestions/${ingestion.id}/items/${itemId}/decision`,
        headers: { authorization: `Bearer ${fx.parentToken}` }, payload: { decision: "rejected" },
      }));
      await waitForReviewWriter(tx);
    });
    const res = await decision;
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().code, "family_review_saved");
    const [item] = await client`SELECT decision FROM iep_ingestion_items WHERE id = ${itemId}`;
    assert.equal(item?.decision, "accepted");
  } finally { await closeAll(); }
});

async function seedFamilyErasure(client: any, fx: Fixture) {
  const dsar = crypto.randomUUID(), request = crypto.randomUUID();
  await client`UPDATE tenants SET type='B2C_FAMILY' WHERE id=${fx.tenantId}`;
  await client`INSERT INTO dsar_requests(id,tenant_id,type,subject_id,subject_type,status,identity_verified)
    VALUES (${dsar},${fx.tenantId},'erasure',${fx.learnerId},'learner','fulfilling',true)`;
  await client`INSERT INTO account_deletion_requests(id,user_id,tenant_id,learner_id,scope,status,billing_receipt)
    VALUES (${request},${fx.parentId},${fx.tenantId},${fx.learnerId},'learner','processing','{}')`;
  await client`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type,dsar_id)
    VALUES (${request},${fx.learnerId},'learner',${dsar})`;
  return dsar;
}

test("erasure removes an attachment's bytes and metadata only for its bound tenant and learner", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(await startClamd("ok")));
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const file = { filename: "evaluation.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) };
    const response = await upload(app, fx.parentToken, fx, file, { purpose: "family_request_attachment" });
    assert.equal(response.statusCode, 200, response.body);
    const id = response.json().document.id;
    const { iepSourceDocuments } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { readIepDocumentObject } = await import("../src/lib/iep-document-storage.js");
    const [document] = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, id));
    const governance = (await import("fastify")).default();
    (governance as any).db = db;
    (await import("../src/routes/governance.js")).registerAssessmentGovernanceRoutes(governance);
    closers.push(() => governance.close());
    const { internalSenderSecret } = await import("@aivo/security/internal-service-token");
    const erase = (tenantId: string, dsarId = crypto.randomUUID()) => governance.inject({ method: "POST", url: "/__governance/erase",
      headers: { "x-internal-key": internalSenderSecret("INTERNAL_SERVICE_KEY") },
      payload: { tenantId, subjectType: "learner", subjectId: fx.learnerId, dsarId } });
    const wrong = await erase(fx.otherTenantId);
    assert.equal(wrong.json().counts.iep_source_documents, 0);
    assert.deepEqual(await readIepDocumentObject(document.storageKey), file.data);
    // A real family dispatch also checks whether the school has taken control of the copy.
    const client = db.$client;
    const dsar = await seedFamilyErasure(client, fx);
    const shared = crypto.randomUUID();
    await client`INSERT INTO sped_family_requests(id,tenant_id,district_id,school_id,learner_id,plan_id,reference,requester_person_id,requester_relationship,topic,concern,client_request_id)
      VALUES (${shared},${fx.tenantId},${fx.tenantId},${crypto.randomUUID()},${fx.learnerId},${crypto.randomUUID()},${shared.slice(0,16)},${fx.parentId},'guardian','other','Evidence',${shared})`;
    await client`INSERT INTO sped_family_request_events(tenant_id,request_id,seq,kind,actor_person_id,actor_side,to_state,evidence_refs)
      VALUES (${fx.tenantId},${shared},1,'submitted',${fx.parentId},'family','submitted',${JSON.stringify([{documentId:id}])}::jsonb)`;
    const retained = await erase(fx.tenantId, dsar);
    assert.equal(retained.json().ok,false,retained.body);
    assert.deepEqual(await readIepDocumentObject(document.storageKey), file.data);
    // Remove the test's school attachment binding, leaving a purely personal upload.
    await client`DELETE FROM sped_family_request_events WHERE request_id=${shared}`;
    const deleted = await erase(fx.tenantId, dsar);
    assert.equal(deleted.statusCode, 200, deleted.body);
    assert.equal(deleted.json().counts.iep_source_documents, 1);
    await assert.rejects(() => readIepDocumentObject(document.storageKey), { code: "ENOENT" });
    assert.equal((await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, id))).length, 0);
  } finally { await closeAll(); }
});

function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function startLoopbackVersionedS3(bucketName: string): Promise<string> {
  type Entry = { versionId: string; isDeleteMarker: boolean; body: Buffer; contentType: string };
  const store = new Map<string, Entry[]>();
  let seq = 1;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const prefix = `/${bucketName}`;
    const rawKey = url.pathname.startsWith(`${prefix}/`)
      ? decodeURIComponent(url.pathname.slice(prefix.length + 1))
      : "";
    if (req.method === "GET" && url.searchParams.has("versioning")) {
      res.writeHead(200, { "content-type": "application/xml" });
      res.end('<?xml version="1.0" encoding="UTF-8"?><VersioningConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Status>Enabled</Status></VersioningConfiguration>');
      return;
    }
    if (req.method === "GET" && url.searchParams.has("versions")) {
      const keyPrefix = url.searchParams.get("prefix") ?? "";
      const chunks = ['<?xml version="1.0" encoding="UTF-8"?><ListVersionsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">', `<Name>${xmlEscape(bucketName)}</Name>`, "<IsTruncated>false</IsTruncated>"];
      for (const [key, entries] of store.entries()) {
        if (keyPrefix && !key.startsWith(keyPrefix)) continue;
        entries.forEach((e, idx) => {
          const isLatest = idx === entries.length - 1 ? "true" : "false";
          if (e.isDeleteMarker) {
            chunks.push(`<DeleteMarker><Key>${xmlEscape(key)}</Key><VersionId>${xmlEscape(e.versionId)}</VersionId><IsLatest>${isLatest}</IsLatest></DeleteMarker>`);
          } else {
            chunks.push(`<Version><Key>${xmlEscape(key)}</Key><VersionId>${xmlEscape(e.versionId)}</VersionId><IsLatest>${isLatest}</IsLatest><Size>${e.body.length}</Size></Version>`);
          }
        });
      }
      chunks.push("</ListVersionsResult>");
      res.writeHead(200, { "content-type": "application/xml" });
      res.end(chunks.join(""));
      return;
    }
    if (req.method === "PUT" && rawKey) {
      const parts: Buffer[] = [];
      req.on("data", (c) => parts.push(Buffer.from(c)));
      req.on("end", () => {
        const versionId = `v-${seq++}`;
        const list = store.get(rawKey) ?? [];
        list.push({ versionId, isDeleteMarker: false, body: Buffer.concat(parts), contentType: String(req.headers["content-type"] ?? "application/octet-stream") });
        store.set(rawKey, list);
        res.writeHead(200, { "x-amz-version-id": versionId, etag: `"${versionId}"` });
        res.end();
      });
      return;
    }
    if ((req.method === "GET" || req.method === "HEAD") && rawKey) {
      const entries = store.get(rawKey) ?? [];
      const versionId = url.searchParams.get("versionId");
      const entry = versionId ? entries.find((e) => e.versionId === versionId) : entries[entries.length - 1];
      if (!entry || entry.isDeleteMarker) {
        res.writeHead(404, { "content-type": "application/xml" });
        res.end(req.method === "HEAD" ? undefined : "<Error><Code>NoSuchKey</Code></Error>");
        return;
      }
      res.writeHead(200, { "content-type": entry.contentType, "content-length": String(entry.body.length), "x-amz-version-id": entry.versionId });
      res.end(req.method === "HEAD" ? undefined : entry.body);
      return;
    }
    if (req.method === "DELETE" && rawKey) {
      const entries = store.get(rawKey) ?? [];
      const versionId = url.searchParams.get("versionId");
      if (versionId) {
        const next = entries.filter((e) => e.versionId !== versionId);
        if (next.length > 0) store.set(rawKey, next);
        else store.delete(rawKey);
        res.writeHead(204, { "x-amz-version-id": versionId });
        res.end();
        return;
      }
      const markerId = `dm-${seq++}`;
      entries.push({ versionId: markerId, isDeleteMarker: true, body: Buffer.alloc(0), contentType: "" });
      store.set(rawKey, entries);
      res.writeHead(204, { "x-amz-delete-marker": "true", "x-amz-version-id": markerId });
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as net.AddressInfo;
  closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return `http://127.0.0.1:${addr.port}/`;
}

// Uses an external loopback S3 server when AIVO_TEST_IEP_S3_ENDPOINT is set, or
// starts a disposable in-process loopback versioned S3 server otherwise so DB
// certification verifies versioned S3 erasure with zero skips.
test("versioned S3 erasure purges all child attachment versions and preserves the sibling's copies", {
  skip: SKIP,
}, async () => {
  assert.ok(process.env.DATABASE_URL, "Set DATABASE_URL to the migrated assessment test database");
  const hasExternal = Boolean(process.env.AIVO_TEST_IEP_S3_ENDPOINT);
  const bucket = hasExternal ? process.env.AIVO_TEST_IEP_S3_BUCKET! : "iep-test-versioned";
  const endpoint = new URL(hasExternal ? process.env.AIVO_TEST_IEP_S3_ENDPOINT! : await startLoopbackVersionedS3(bucket));
  assert.ok(["http:", "https:"].includes(endpoint.protocol)
    && ["127.0.0.1", "[::1]", "localhost"].includes(endpoint.hostname)
    && !endpoint.username && !endpoint.password && endpoint.pathname === "/" && !endpoint.search && !endpoint.hash,
  "AIVO_TEST_IEP_S3_ENDPOINT must name a local disposable S3 server");
  const accessKeyId = hasExternal ? process.env.AIVO_TEST_IEP_S3_ACCESS_KEY_ID : "test-access-key";
  const secretAccessKey = hasExternal ? process.env.AIVO_TEST_IEP_S3_SECRET_ACCESS_KEY : "test-secret-key";
  assert.ok(bucket && accessKeyId && secretAccessKey, "Set the local versioned bucket and its test access keys");

  const { S3Client, GetBucketVersioningCommand, ListObjectVersionsCommand, DeleteObjectCommand } =
    await import("@aws-sdk/client-s3");
  const { putIepDocumentObject, readIepDocumentObject, resetIepDocumentS3Client } =
    await import("../src/lib/iep-document-storage.js");
  const client = new S3Client({ endpoint: endpoint.origin, region: "us-east-1", forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey } });
  const keys: string[] = [];
  async function versions(key: string) {
    const page = await client.send(new ListObjectVersionsCommand({ Bucket: bucket, Prefix: key }));
    assert.ok(!page.IsTruncated, "Each generated key has at most three physical entries");
    const exactIds = (entries: { Key?: string; VersionId?: string }[] = []) =>
      entries.filter(entry => entry.Key === key).map(entry => {
        assert.ok(entry.VersionId && entry.VersionId !== "null");
        return entry.VersionId;
      }).sort();
    return { versions: exactIds(page.Versions), markers: exactIds(page.DeleteMarkers) };
  }

  const env = { IEP_DOCS_S3_ENDPOINT: endpoint.origin, IEP_DOCS_S3_BUCKET: bucket,
    IEP_DOCS_S3_ACCESS_KEY_ID: accessKeyId, IEP_DOCS_S3_SECRET_ACCESS_KEY: secretAccessKey,
    IEP_DOCS_S3_REGION: "us-east-1", IEP_DOCS_S3_FORCE_PATH_STYLE: "true", IEP_DOCS_S3_SSE: "none" };
  const previous = Object.keys(env).map(key => [key, process.env[key]] as const);
  try {
    assert.equal((await client.send(new GetBucketVersioningCommand({ Bucket: bucket }))).Status, "Enabled");
    for (const [key, value] of Object.entries(env)) setEnv(key, value);
    resetIepDocumentS3Client();
    setEnv("IEP_AV_REQUIRED", "true");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(await startClamd("ok")));
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const { users, learners, iepSourceDocuments } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [login] = await db.insert(users).values({ tenantId: fx.tenantId, role: "LEARNER",
      name: "Synthetic sibling", email: `sibling-${crypto.randomUUID()}@test.local` }).returning({ id: users.id });
    const [sibling] = await db.insert(learners).values({
      tenantId: fx.tenantId, userId: login.id, parentId: fx.parentId, name: "Synthetic sibling", gradeLevel: "3",
    }).returning({ id: learners.id });

    async function attachment(learnerId: string) {
      const body = Buffer.from(`Synthetic family attachment for ${learnerId}`);
      const response = await upload(app, fx.parentToken, { ...fx, learnerId },
        { filename: "synthetic.txt", contentType: "text/plain", data: body }, { purpose: "family_request_attachment" });
      assert.equal(response.statusCode, 200, response.body);
      const id = response.json().document.id;
      const [document] = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, id));
      const key = document.storageKey;
      keys.push(key);
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      await putIepDocumentObject(key, body, "text/plain");
      const before = await versions(key);
      assert.equal(before.versions.length, 2);
      assert.equal(before.markers.length, 1);
      return { id, key, body, before };
    }
    const childDoc = await attachment(fx.learnerId);
    const siblingDoc = await attachment(sibling.id);
    const dsarId = await seedFamilyErasure(db.$client, fx);
    const governance = (await import("fastify")).default();
    (governance as any).db = db;
    (await import("../src/routes/governance.js")).registerAssessmentGovernanceRoutes(governance);
    closers.push(() => governance.close());
    const { internalSenderSecret } = await import("@aivo/security/internal-service-token");
    const result = await governance.inject({ method: "POST", url: "/__governance/erase",
      headers: { "x-internal-key": internalSenderSecret("INTERNAL_SERVICE_KEY") },
      payload: { tenantId: fx.tenantId, subjectType: "learner", subjectId: fx.learnerId, dsarId } });
    assert.equal(result.statusCode, 200, result.body);
    const receipt = result.json();
    assert.equal(receipt.ok, true, result.body);
    assert.equal(receipt.dsarId, dsarId);
    assert.equal(receipt.subjectId, fx.learnerId);
    assert.equal(receipt.counts.iep_source_documents, 1);
    assert.deepEqual(await versions(childDoc.key), { versions: [], markers: [] });
    assert.deepEqual(await versions(siblingDoc.key), siblingDoc.before);
    assert.deepEqual(await readIepDocumentObject(siblingDoc.key), siblingDoc.body);
    assert.equal((await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, childDoc.id))).length, 0);
    assert.equal((await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, siblingDoc.id))).length, 1);
  } finally {
    try {
      for (const Key of keys) {
        const current = await versions(Key);
        for (const VersionId of [...current.versions, ...current.markers]) {
          await client.send(new DeleteObjectCommand({ Bucket: bucket, Key, VersionId }));
        }
      }
    } finally {
      client.destroy();
      resetIepDocumentS3Client();
      for (const [key, value] of previous) setEnv(key, value);
      await closeAll();
    }
  }
});

test("structural rejections: magic-byte spoof, encrypted PDF, active-content PDF, oversize", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    const clamdPort = await startClamd("ok");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(clamdPort));

    const { app, db } = await bootstrap();
    const fx = await seed(db);

    // A renamed executable posing as a PDF (bad magic bytes).
    const spoof = await upload(app, fx.parentToken, fx, {
      filename: "iep.pdf",
      contentType: "application/pdf",
      data: Buffer.from("MZ\x90\x00 not a pdf", "latin1"),
    });
    assert.equal(spoof.statusCode, 415);
    assert.equal(spoof.json().code, "magic_mismatch");

    const encrypted = await upload(app, fx.parentToken, fx, {
      filename: "iep.pdf",
      contentType: "application/pdf",
      data: Buffer.from("%PDF-1.6\ntrailer<</Root 1 0 R/Encrypt 9 0 R>>\n%%EOF", "latin1"),
    });
    assert.equal(encrypted.statusCode, 422);
    assert.equal(encrypted.json().code, "pdf_encrypted");

    const active = await upload(app, fx.parentToken, fx, {
      filename: "iep.pdf",
      contentType: "application/pdf",
      data: Buffer.from("%PDF-1.5\n1 0 obj<</S/JavaScript/JS(app.alert\\(1\\);)>>endobj\n%%EOF", "latin1"),
    });
    assert.equal(active.statusCode, 422);
    assert.equal(active.json().code, "pdf_active_content");

    const oversize = await upload(app, fx.parentToken, fx, {
      filename: "big.pdf",
      contentType: "application/pdf",
      data: Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(11 * 1024 * 1024, 0x20)]),
    });
    assert.equal(oversize.statusCode, 413);

    // Nothing was stored for any rejection.
    const { iepSourceDocuments } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const rows = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.learnerId, fx.learnerId));
    assert.equal(rows.length, 0);
  } finally {
    await closeAll();
  }
});

test("infected upload (mock clamd FOUND) → 422 av_infected, audited, nothing stored", { skip: SKIP }, async () => {
  try {
    const dir = await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    const clamdPort = await startClamd("found");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(clamdPort));

    const { app, db } = await bootstrap();
    const fx = await seed(db);

    const res = await upload(app, fx.parentToken, fx, {
      filename: "eicar.txt",
      contentType: "text/plain",
      data: Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"),
    });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().code, "av_infected");

    const { iepSourceDocuments, auditEvents } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const rows = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.learnerId, fx.learnerId));
    assert.equal(rows.length, 0, "no row for an infected upload");
    const stored = await fs.readdir(dir).catch(() => []);
    assert.equal(stored.length, 0, "no object for an infected upload");
    const audits = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.eventType, "IEP_SOURCE_DOCUMENT_REJECTED"), eq(auditEvents.tenantId, fx.tenantId)));
    assert.ok(audits.length >= 1, "infected rejection is audited");
  } finally {
    await closeAll();
  }
});

test("scanner down in required mode → 503 av_unavailable, upload HELD (no row, no object)", { skip: SKIP }, async () => {
  try {
    const dir = await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    setEnv("CLAMAV_HOST", undefined); // the closed WS7 hole: unset host must fail closed too
    const { app, db } = await bootstrap();
    const fx = await seed(db);

    const res = await upload(app, fx.parentToken, fx, { filename: "iep.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) });
    assert.equal(res.statusCode, 503);
    assert.equal(res.json().code, "av_unavailable");

    const { iepSourceDocuments } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const rows = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.learnerId, fx.learnerId));
    assert.equal(rows.length, 0, "held upload is never stored");
    assert.equal((await fs.readdir(dir).catch(() => [])).length, 0, "no bytes on disk for a held upload");

    // Unreachable scanner (host set, nothing listening) holds the upload too.
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", "1");
    setEnv("CLAMAV_TIMEOUT_MS", "300");
    const res2 = await upload(app, fx.parentToken, fx, { filename: "iep.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) });
    assert.equal(res2.statusCode, 503);
    assert.equal(res2.json().code, "av_unavailable");
  } finally {
    await closeAll();
  }
});

test("dev upload without a scanner → pending_scan row, download blocked (clean-only)", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", undefined);
    setEnv("CLAMAV_HOST", undefined);
    const { app, db } = await bootstrap();
    const fx = await seed(db);

    const res = await upload(app, fx.parentToken, fx, { filename: "iep.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().document.scanStatus, "pending_scan");

    const dl = await app.inject({
      method: "GET",
      url: `/api/iep/documents/${res.json().document.id}/download`,
      headers: { authorization: `Bearer ${fx.parentToken}` },
    });
    assert.equal(dl.statusCode, 404, "non-clean documents are never downloadable");
  } finally {
    await closeAll();
  }
});

test("cross-tenant + learner-role boundaries: 404/403, non-disclosing", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    const clamdPort = await startClamd("ok");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(clamdPort));
    const { app, db } = await bootstrap();
    const fx = await seed(db);

    const up = await upload(app, fx.parentToken, fx, { filename: "iep.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) });
    assert.equal(up.statusCode, 200);
    const docId = up.json().document.id;
    const ingId = up.json().ingestion.id;

    // A DISTRICT_ADMIN from ANOTHER tenant gets the same 404 as a missing id.
    for (const [method, url] of [
      ["GET", `/api/iep/documents/${docId}/download`],
      ["DELETE", `/api/iep/documents/${docId}`],
      ["GET", `/api/iep/ingestions/${ingId}`],
    ] as const) {
      const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fx.otherAdminToken}` } });
      assert.equal(res.statusCode, 404, `${method} ${url} must not disclose existence cross-tenant`);
    }

    // The learner can READ review state but never uploads.
    const learnerUp = await upload(app, fx.learnerToken, fx, { filename: "iep.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) });
    assert.equal(learnerUp.statusCode, 403);
    const learnerRead = await app.inject({ method: "GET", url: `/api/iep/ingestions/${ingId}`, headers: { authorization: `Bearer ${fx.learnerToken}` } });
    assert.equal(learnerRead.statusCode, 200);

    // No token at all → 401.
    const anon = await app.inject({ method: "GET", url: `/api/iep/documents/${docId}/download` });
    assert.equal(anon.statusCode, 401);
  } finally {
    await closeAll();
  }
});

test("delete: object destroyed + tombstone; legal_hold → 409", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    const clamdPort = await startClamd("ok");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(clamdPort));
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const { iepSourceDocuments } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { readIepDocumentObject } = await import("../src/lib/iep-document-storage.js");

    const up = await upload(app, fx.parentToken, fx, { filename: "iep.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) });
    const docId = up.json().document.id;
    const [row] = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, docId));

    // Legal hold blocks deletion.
    await db.update(iepSourceDocuments).set({ legalHold: true }).where(eq(iepSourceDocuments.id, docId));
    const held = await app.inject({ method: "DELETE", url: `/api/iep/documents/${docId}`, headers: { authorization: `Bearer ${fx.parentToken}` } });
    assert.equal(held.statusCode, 409);
    assert.equal(held.json().code, "legal_hold");

    await db.update(iepSourceDocuments).set({ legalHold: false }).where(eq(iepSourceDocuments.id, docId));
    const del = await app.inject({ method: "DELETE", url: `/api/iep/documents/${docId}`, headers: { authorization: `Bearer ${fx.parentToken}` } });
    assert.equal(del.statusCode, 200);
    const [after] = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, docId));
    assert.ok(after.deletedAt, "tombstoned");
    assert.equal(after.scanStatus, "deleted");
    await assert.rejects(() => readIepDocumentObject(row.storageKey), "object must be gone");

    // Tombstoned rows answer 404 everywhere.
    const dl = await app.inject({ method: "GET", url: `/api/iep/documents/${docId}/download`, headers: { authorization: `Bearer ${fx.parentToken}` } });
    assert.equal(dl.statusCode, 404);
  } finally {
    await closeAll();
  }
});

test("retention job: finalized transient_delete purged, legal_hold kept, retain_30d expiry purged", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    const clamdPort = await startClamd("ok");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(clamdPort));
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const { iepSourceDocuments, iepIngestions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { runIepDocumentRetentionOnce } = await import("../src/jobs/iep-document-retention.js");
    const { readIepDocumentObject } = await import("../src/lib/iep-document-storage.js");

    // Doc A: transient_delete + finalized review → purge.
    const upA = await upload(app, fx.parentToken, fx, { filename: "a.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) });
    const docA = upA.json().document.id;
    const ingA = upA.json().ingestion.id;
    await db.update(iepIngestions).set({ status: "done" }).where(eq(iepIngestions.id, ingA));

    // Doc B: transient_delete + finalized BUT legal hold → kept.
    const upB = await upload(app, fx.parentToken, fx, { filename: "b.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) });
    const docB = upB.json().document.id;
    await db.update(iepIngestions).set({ status: "done" }).where(eq(iepIngestions.id, upB.json().ingestion.id));
    await db.update(iepSourceDocuments).set({ legalHold: true }).where(eq(iepSourceDocuments.id, docB));

    // Doc C: retain_30d already past its horizon → purge.
    const upC = await upload(app, fx.parentToken, fx, { filename: "c.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) }, { retentionMode: "retain_30d" });
    const docC = upC.json().document.id;
    await db.update(iepSourceDocuments).set({ retainUntil: new Date(Date.now() - 1000) }).where(eq(iepSourceDocuments.id, docC));

    // Doc D: transient_delete with review still OPEN → kept.
    const upD = await upload(app, fx.parentToken, fx, { filename: "d.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT) });
    const docD = upD.json().document.id;

    const stats = await runIepDocumentRetentionOnce(db);
    // The pass is DB-global (finalized transient docs from other suites may
    // purge too) — the per-document assertions below are the real contract.
    assert.ok(stats.deleted >= 2, `at least A + C purged (got ${JSON.stringify(stats)})`);
    assert.ok(stats.skippedLegalHold >= 1, "legal hold skipped");

    const readRow = async (id: string) => (await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, id)))[0];
    const rowA = await readRow(docA);
    const rowB = await readRow(docB);
    const rowC = await readRow(docC);
    const rowD = await readRow(docD);
    assert.equal(rowA.scanStatus, "deleted");
    await assert.rejects(() => readIepDocumentObject(rowA.storageKey));
    assert.equal(rowB.deletedAt, null, "legal-hold doc intact");
    assert.ok((await readIepDocumentObject(rowB.storageKey)).length > 0, "legal-hold bytes intact");
    assert.equal(rowC.scanStatus, "deleted");
    assert.equal(rowD.deletedAt, null, "open-review transient doc intact");
  } finally {
    await closeAll();
  }
});

test("family request attachment: scanned and stored like any upload, never extracted or ingested, never purged by the retention clocks; an infected one is refused", { skip: SKIP }, async () => {
  try {
    await freshDataDir();
    setEnv("IEP_AV_REQUIRED", "true");
    const clamdPort = await startClamd("ok");
    setEnv("CLAMAV_HOST", "127.0.0.1");
    setEnv("CLAMAV_PORT", String(clamdPort));
    setEnv("CLAMAV_TIMEOUT_MS", "2000");
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const { iepSourceDocuments, iepIngestions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { runIepDocumentRetentionOnce } = await import("../src/jobs/iep-document-retention.js");

    // The same IEP-shaped text that the import pipeline turns into review items.
    const data = Buffer.from(IEP_TEXT, "utf8");
    const res = await upload(app, fx.parentToken, fx, { filename: "evaluation-letter.txt", contentType: "text/plain", data }, { purpose: "family_request_attachment", retentionMode: "transient_delete" });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.deepEqual(
      { scan: body.document.scanStatus, extraction: body.document.extractionStatus, retention: body.document.retentionMode, purpose: body.document.purpose, ingestion: body.ingestion },
      { scan: "clean", extraction: "skipped", retention: "record_attachment", purpose: "family_request_attachment", ingestion: null },
    );
    assert.equal((await db.select().from(iepIngestions).where(eq(iepIngestions.sourceDocumentId, body.document.id))).length, 0);

    // The guardian reads their own attachment back, byte for byte.
    const dl = await app.inject({ method: "GET", url: `/api/iep/documents/${body.document.id}/download`, headers: { authorization: `Bearer ${fx.parentToken}` } });
    assert.equal(dl.statusCode, 200);
    assert.ok(dl.rawPayload.equals(data));

    // Neither retention clock applies, even long after upload.
    await db.update(iepSourceDocuments).set({ createdAt: new Date(Date.now() - 400 * 86_400_000) }).where(eq(iepSourceDocuments.id, body.document.id));
    await runIepDocumentRetentionOnce(db);
    const [row] = await db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.id, body.document.id));
    assert.deepEqual({ deletedAt: row.deletedAt, scanStatus: row.scanStatus, retentionMode: row.retentionMode }, { deletedAt: null, scanStatus: "clean", retentionMode: "record_attachment" });

    // A client cannot ask for the attachment retention on an import, or invent a purpose.
    const sneaky = await upload(app, fx.parentToken, fx, { filename: "x.txt", contentType: "text/plain", data }, { retentionMode: "record_attachment" });
    assert.equal(sneaky.statusCode, 400);
    assert.equal(sneaky.json().code, "bad_retention_mode");
    const unknown = await upload(app, fx.parentToken, fx, { filename: "x.txt", contentType: "text/plain", data }, { purpose: "anything" });
    assert.equal(unknown.statusCode, 400);
    assert.equal(unknown.json().code, "bad_purpose");

    // An infected attachment is refused exactly like an infected import.
    await closeAll();
    await freshDataDir();
    const foundPort = await startClamd("found");
    setEnv("CLAMAV_PORT", String(foundPort));
    const second = await bootstrap();
    const fx2 = await seed(second.db);
    const infected = await upload(second.app, fx2.parentToken, fx2, { filename: "letter.txt", contentType: "text/plain", data }, { purpose: "family_request_attachment" });
    assert.equal(infected.statusCode, 422, infected.body);
    assert.equal(infected.json().code, "av_infected");
    assert.equal((await second.db.select().from(iepSourceDocuments).where(eq(iepSourceDocuments.learnerId, fx2.learnerId))).length, 0);
  } finally {
    await closeAll();
  }
});

// ── OCR contract (no DB needed) ──────────────────────────────────────────────

test("OCR contract: refuses non-https / non-in-cluster URLs before any bytes leave", async () => {
  const { ocrEndpoint, ocrExtractText } = await import("../src/lib/ocr-client.js");
  setEnv("OCR_SVC_URL", "http://evil.example.com/ocr");
  assert.deepEqual(ocrEndpoint(), { ok: false, reason: "invalid_url" });
  let called = false;
  const res = await ocrExtractText(Buffer.from("x"), "image/jpeg", (async () => {
    called = true;
    throw new Error("must not be called");
  }) as unknown as typeof fetch);
  assert.equal(called, false, "no request may be attempted to a non-allowlisted URL");
  assert.deepEqual(res, { ok: false, reason: "invalid_url" });

  setEnv("OCR_SVC_URL", "https://ocr.internal.example/ocr");
  assert.equal(ocrEndpoint().ok, true);
  setEnv("OCR_SVC_URL", "http://ocr-svc.aivo-prod.svc.cluster.local:8080/ocr");
  assert.equal(ocrEndpoint().ok, true);
  setEnv("OCR_SVC_URL", undefined);
  assert.deepEqual(ocrEndpoint(), { ok: false, reason: "not_configured" });
});

test("OCR contract: sends the internal bearer, consumes only `text`, times out honestly", async () => {
  const { ocrExtractText } = await import("../src/lib/ocr-client.js");
  let sawAuth: string | undefined;
  const server = http.createServer((req, res) => {
    sawAuth = req.headers.authorization;
    if (req.url === "/slow") return; // never respond → client must time out
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ text: "OCR TEXT", somethingElse: "ignored" }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as net.AddressInfo).port;
  try {
    setEnv("OCR_SVC_URL", `http://127.0.0.1:${port}/ocr`);
    setEnv("INTERNAL_SERVICE_TOKEN", "internal-test-token");
    const ok = await ocrExtractText(Buffer.from("img"), "image/jpeg");
    assert.deepEqual(ok, { ok: true, text: "OCR TEXT" });
    assert.equal(sawAuth, "Bearer internal-test-token");

    setEnv("OCR_SVC_URL", `http://127.0.0.1:${port}/slow`);
    setEnv("OCR_TIMEOUT_MS", "300");
    const timedOut = await ocrExtractText(Buffer.from("img"), "image/jpeg");
    assert.deepEqual(timedOut, { ok: false, reason: "unavailable" });
  } finally {
    setEnv("OCR_SVC_URL", undefined);
    setEnv("OCR_TIMEOUT_MS", undefined);
    setEnv("INTERNAL_SERVICE_TOKEN", undefined);
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test("filename sanitization + validation vocabulary (pure)", async () => {
  const { sanitizeFileName, validateIepUpload } = await import("../src/routes/iep-documents.js");
  // Path separators and shell metacharacters collapse to underscores; the
  // name is display-only (storage keys are server-generated uuids).
  assert.equal(sanitizeFileName("../../../etc/passwd.pdf"), ".._.._.._etc_passwd.pdf");
  assert.equal(sanitizeFileName('a<b>"c|d?.pdf'), "a_b_c_d_.pdf");
  assert.ok(sanitizeFileName("x".repeat(500)).length <= 160);
  assert.equal(sanitizeFileName("///"), "_"); // never empty

  // Declared-MIME ↔ extension disagreement rejects.
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from("rest")]);
  assert.equal(validateIepUpload("scan.png", "image/png", png).ok, true);
  const mismatch = validateIepUpload("scan.png", "application/pdf", png);
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.equal(mismatch.code, "mime_mismatch");
  // Unsupported extension rejects even with a valid image payload.
  const unsupported = validateIepUpload("scan.gif", "image/gif", png);
  assert.equal(unsupported.ok, false);
  if (!unsupported.ok) assert.equal(unsupported.code, "unsupported_type");
  // Binary payload renamed .txt rejects (NUL sniff).
  const binTxt = validateIepUpload("notes.txt", "text/plain", Buffer.from([0x41, 0x00, 0x42]));
  assert.equal(binTxt.ok, false);
  if (!binTxt.ok) assert.equal(binTxt.code, "magic_mismatch");
  // A real PDF signature passes validation (structural safety runs separately).
  assert.equal(validateIepUpload("iep.pdf", "application/pdf", Buffer.from("%PDF-1.4 body")).ok, true);
});
