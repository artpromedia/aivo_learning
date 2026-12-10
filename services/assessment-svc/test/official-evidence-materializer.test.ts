/**
 * Official-record evidence materialization (finalize → assessment_evidence).
 *
 * Integration tests against a REAL Postgres (SKIPPED without DATABASE_URL),
 * the LOCAL storage backend and a mock clamd — same harness as
 * test/iep-documents.test.ts. Pins:
 *   · finalize materializes accepted/amended/rejected reviewed items with the
 *     correct verificationStatus and full provenance pins (documentSha256,
 *     ingestionItemId, reviewerId). All extracted claims require a decision
 *   · a retried finalize inserts ZERO duplicates (materialization keys
 *     replay) and reuses the bundle snapshot
 *   · a changed review decision appends a NEW superseding row — the old row
 *     stays intact forever
 *   · the bundle snapshot pins exactly the non-rejected evidence ids
 *   · the shared bundle loader returns current heads only (rejected and
 *     superseded rows excluded) and feeds the baseline access context
 *   · an iep_document readiness requirement is satisfied by reviewed official
 *     evidence rows (no iep_profiles row needed)
 *   · the legacy write routes answer an authenticated caller typed 410s
 *     (401 to an anonymous one), audit each refusal, and never write
 *     learners.functioningLevel from parsed payloads
 *   · loadIepContext reads finalised profiles only and no longer forwards
 *     recommendedFunctioningLevel
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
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

async function startClamd(): Promise<number> {
  const server = net.createServer((socket) => {
    socket.on("error", () => {});
    let answered = false;
    socket.on("data", () => {
      if (answered) return;
      answered = true;
      socket.write("stream: OK\0");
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
  const boundary = "----aivo-official-evidence-test-boundary";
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

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const multipart = (await import("@fastify/multipart")).default;
  const { createDb } = await import("@aivo/db");
  const { registerIepDocumentRoutes } = await import("../src/routes/iep-documents.js");
  const { registerIepRoutes } = await import("../src/routes/iep.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
  (app as any).db = db;
  await registerIepDocumentRoutes(app);
  await registerIepRoutes(app);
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
  parentId: string;
  learnerId: string;
  parentToken: string;
}

async function seed(db: any): Promise<Fixture> {
  const { tenants, users, learners } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = Date.now() + Math.floor(Math.random() * 1_000_000);
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `oem-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any)
      .returning();
    return u.id as string;
  };
  const parentId = await mkUser("PARENT", "oem-parent");
  const learnerUserId = await mkUser("LEARNER", "oem-learner-user");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUserId, parentId, name: "OEM Learner", gradeLevel: "3" } as any)
    .returning();
  // Guardian consent — readiness fails closed without it (BD-1 item 2).
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: learner.id, tenantId: tenant.id, parentId });
  return {
    tenantId: tenant.id as string,
    parentId,
    learnerId: learner.id as string,
    parentToken: await signJWT({ sub: parentId, role: "PARENT", tenantId: tenant.id }, "5m"),
  };
}

async function freshDataDir(): Promise<void> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "official-evidence-"));
  process.env.IEP_DOCS_DATA_DIR = dir;
  closers.push(() => fs.rm(dir, { recursive: true, force: true }).catch(() => {}));
}

async function cleanScanEnv() {
  await freshDataDir();
  setEnv("IEP_AV_REQUIRED", "true");
  const clamdPort = await startClamd();
  setEnv("CLAMAV_HOST", "127.0.0.1");
  setEnv("CLAMAV_PORT", String(clamdPort));
  setEnv("CLAMAV_TIMEOUT_MS", "2000");
  setEnv("OCR_SVC_URL", undefined);
}

/** Upload the fixture IEP text and decide items by kind:
 *  accommodation → accepted, goal → amended, service → rejected. */
async function uploadAndReview(app: any, fx: Fixture, amendedText: string) {
  const { payload, headers } = multipartPayload(
    { learnerId: fx.learnerId },
    { filename: "liam-iep.txt", contentType: "text/plain", data: Buffer.from(IEP_TEXT, "utf8") },
  );
  const up = await app.inject({
    method: "POST",
    url: "/api/iep/documents",
    headers: { ...headers, authorization: `Bearer ${fx.parentToken}` },
    payload,
  });
  assert.equal(up.statusCode, 200, up.body);
  const body = up.json();
  assert.ok(body.ingestion, "review-ready ingestion expected");

  const byKind = (kind: string) => body.ingestion.items.find((i: any) => i.kind === kind);
  const accommodation = byKind("accommodation");
  const goal = byKind("goal");
  const service = byKind("service");
  assert.ok(accommodation && goal && service, `need accommodation+goal+service items, got ${JSON.stringify(body.ingestion.items.map((i: any) => i.kind))}`);

  const decide = async (itemId: string, decision: string, editedText?: string) => {
    const res = await app.inject({
      method: "POST",
      url: `/api/iep/ingestions/${body.ingestion.id}/items/${itemId}/decision`,
      headers: { authorization: `Bearer ${fx.parentToken}`, "content-type": "application/json" },
      payload: JSON.stringify({ decision, ...(editedText ? { editedText } : {}) }),
    });
    assert.equal(res.statusCode, 200, res.body);
  };
  await decide(accommodation.id, "accepted");
  await decide(goal.id, "amended", amendedText);
  await decide(service.id, "rejected");
  for (const item of body.ingestion.items) {
    if (![goal.id, accommodation.id, service.id].includes(item.id)) await decide(item.id, "rejected");
  }

  return { document: body.document, ingestion: body.ingestion, accommodation, goal, service };
}

function finalize(app: any, fx: Fixture, ingestionId: string) {
  return app.inject({
    method: "POST",
    url: `/api/iep/ingestions/${ingestionId}/finalize`,
    headers: { authorization: `Bearer ${fx.parentToken}`, "content-type": "application/json" },
    payload: JSON.stringify({}),
  });
}

test("finalize materializes reviewed items with pins + verificationStatus; retry replays with zero duplicates", { skip: SKIP }, async () => {
  try {
    await cleanScanEnv();
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const { assessmentEvidence, assessmentBundleSnapshots } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");

    const amendedText = "By May 2026 the student will decode multisyllabic words with 90% accuracy.";
    const { document, ingestion, accommodation, goal, service } = await uploadAndReview(app, fx, amendedText);

    const fin = await finalize(app, fx, ingestion.id);
    assert.equal(fin.statusCode, 200, fin.body);
    const out = fin.json().officialEvidence;
    assert.deepEqual(
      { inserted: out.inserted, replayed: out.replayed, superseded: out.superseded, rejected: out.rejected },
      { inserted: ingestion.items.length, replayed: 0, superseded: 0, rejected: ingestion.items.length - 2 },
    );
    assert.ok(out.bundleSnapshotId, "bundle snapshot pinned");

    const rows = await db
      .select()
      .from(assessmentEvidence)
      .where(eq(assessmentEvidence.learnerId, fx.learnerId));
    assert.equal(rows.length, ingestion.items.length, "one reviewed row per extracted claim");
    const byItem = new Map(rows.map((r: any) => [r.ingestionItemId, r]));
    const acc: any = byItem.get(accommodation.id);
    const goalRow: any = byItem.get(goal.id);
    const svc: any = byItem.get(service.id);
    assert.ok(acc && goalRow && svc, "every reviewed item pinned by ingestionItemId");

    // Provenance pins on every row.
    for (const r of [acc, goalRow, svc]) {
      assert.equal(r.contributorRole, "official");
      assert.equal(r.evidenceKind, "official_iep_504");
      assert.equal(r.domain, "official_record");
      assert.equal(r.documentSha256, document.sha256);
      assert.equal(r.sourceDocumentId, document.id);
      assert.equal(r.ingestionId, ingestion.id);
      assert.equal(r.reviewerId, fx.parentId);
      assert.ok(r.reviewedAt, "reviewedAt pinned from decidedAt");
      assert.equal(r.extractorVersion, "iep-extractor/1");
      assert.match(r.materializationKey, /^[0-9a-f]{64}$/);
    }
    assert.equal(acc.verificationStatus, "verified_official");
    assert.equal(acc.constructId, "IEP-ACCOMMODATIONS");
    assert.equal(goalRow.verificationStatus, "reviewer_amended");
    assert.equal(goalRow.constructId, "IEP-GOALS");
    assert.equal((goalRow.value as any).text, amendedText, "amended row carries the reviewer's text");
    assert.equal(svc.verificationStatus, "rejected", "rejected decisions ARE persisted");
    assert.equal(svc.constructId, "IEP-SERVICES");

    // Bundle snapshot pins exactly the non-rejected ids.
    const [snap] = await db
      .select()
      .from(assessmentBundleSnapshots)
      .where(eq(assessmentBundleSnapshots.id, out.bundleSnapshotId));
    assert.ok(snap, "snapshot row exists");
    assert.deepEqual([...(snap.evidenceIds as string[])].sort(), [acc.id, goalRow.id].sort());
    assert.match(snap.contentHash, /^[0-9a-f]{64}$/);
    assert.equal((snap.selectionRules as any).source, "official_record_finalize");
    assert.equal((snap.selectionRules as any).ingestionId, ingestion.id);

    // Retried finalize: identical keys replay, zero duplicates, same snapshot.
    const fin2 = await finalize(app, fx, ingestion.id);
    assert.equal(fin2.statusCode, 200, fin2.body);
    assert.equal(fin2.json().alreadyFinalized, true);
    const out2 = fin2.json().officialEvidence;
    assert.deepEqual(
      { inserted: out2.inserted, replayed: out2.replayed, superseded: out2.superseded, rejected: out2.rejected },
      { inserted: 0, replayed: ingestion.items.length, superseded: 0, rejected: ingestion.items.length - 2 },
    );
    assert.equal(out2.bundleSnapshotId, out.bundleSnapshotId, "snapshot reused on replay");
    const rowsAfter = await db
      .select()
      .from(assessmentEvidence)
      .where(eq(assessmentEvidence.learnerId, fx.learnerId));
    assert.equal(rowsAfter.length, ingestion.items.length, "no duplicate rows on retried finalize");

    // The concurrent-race arm: a duplicate INSERT with the same
    // materializationKey must no-op via the PARTIAL unique index (the
    // conflict target's predicate has to be inferred by Postgres).
    const { sql } = await import("drizzle-orm");
    const dup = await db
      .insert(assessmentEvidence)
      .values({
        tenantId: fx.tenantId,
        learnerId: fx.learnerId,
        contributorRole: "official",
        constructId: acc.constructId,
        domain: "official_record",
        evidenceKind: "official_iep_504",
        materializationKey: acc.materializationKey,
      })
      .onConflictDoNothing({
        target: assessmentEvidence.materializationKey,
        where: sql`${assessmentEvidence.materializationKey} IS NOT NULL`,
      })
      .returning({ id: assessmentEvidence.id });
    assert.equal(dup.length, 0, "conflicting materialization key absorbed by the partial index");
  } finally {
    await closeAll();
  }
});

test("re-review with a changed decision appends a superseding row; bundle loader returns current heads only", { skip: SKIP }, async () => {
  try {
    await cleanScanEnv();
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const { assessmentEvidence } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");

    const amendedText = "Amended goal text for the supersession test.";
    const { ingestion, accommodation, goal } = await uploadAndReview(app, fx, amendedText);
    const fin1 = await finalize(app, fx, ingestion.id);
    assert.equal(fin1.statusCode, 200, fin1.body);

    const [oldHead] = await db
      .select()
      .from(assessmentEvidence)
      .where(
        and(
          eq(assessmentEvidence.learnerId, fx.learnerId),
          eq(assessmentEvidence.ingestionItemId, accommodation.id),
        ),
      );
    assert.equal(oldHead.verificationStatus, "verified_official");

    // The reviewer changes their mind: the accepted accommodation is amended.
    const reReviewText = "Extended time (2x) and text-to-speech on all assessments.";
    const decide = await app.inject({
      method: "POST",
      url: `/api/iep/ingestions/${ingestion.id}/items/${accommodation.id}/decision`,
      headers: { authorization: `Bearer ${fx.parentToken}`, "content-type": "application/json" },
      payload: JSON.stringify({ decision: "amended", editedText: reReviewText }),
    });
    assert.equal(decide.statusCode, 200, decide.body);

    const fin2 = await finalize(app, fx, ingestion.id);
    assert.equal(fin2.statusCode, 200, fin2.body);
    const out = fin2.json().officialEvidence;
    assert.equal(out.inserted, 1, "changed decision appends ONE new row");
    assert.equal(out.replayed, ingestion.items.length - 1, "all unchanged decisions replay");
    assert.equal(out.superseded, 1, "the old head is superseded");
    assert.notEqual(out.bundleSnapshotId, fin1.json().officialEvidence.bundleSnapshotId);

    const accRows = await db
      .select()
      .from(assessmentEvidence)
      .where(
        and(
          eq(assessmentEvidence.learnerId, fx.learnerId),
          eq(assessmentEvidence.ingestionItemId, accommodation.id),
        ),
      );
    assert.equal(accRows.length, 2, "old row intact — history is never rewritten");
    const newRow = accRows.find((r: any) => r.id !== oldHead.id)!;
    assert.equal(newRow.supersedesEvidenceId, oldHead.id);
    assert.equal(newRow.verificationStatus, "reviewer_amended");
    assert.equal((newRow.value as any).text, reReviewText);
    const oldAfter = accRows.find((r: any) => r.id === oldHead.id)!;
    assert.equal(oldAfter.verificationStatus, "verified_official", "old row unchanged");

    // Shared bundle loader: current heads only — the superseding amended row
    // and the amended goal; never the superseded head or the rejected service.
    const { loadOfficialEvidenceBundle } = await import("../src/services/evidence-bundle-loader.js");
    const bundle = await loadOfficialEvidenceBundle(db, fx.learnerId);
    const bundleIds = bundle.evidence.map((e) => e.id).sort();
    const goalRows = await db
      .select()
      .from(assessmentEvidence)
      .where(
        and(eq(assessmentEvidence.learnerId, fx.learnerId), eq(assessmentEvidence.ingestionItemId, goal.id)),
      );
    assert.deepEqual(bundleIds, [newRow.id, goalRows[0].id].sort());
    assert.ok(bundle.evidence.every((e) => e.verificationStatus !== "rejected"));

    // Access context consumes the reviewed accommodation (text-to-speech →
    // read-aloud) with row-level provenance.
    const { loadBaselineAccessContext } = await import("../src/services/baseline-access-context.js");
    const ctx = await loadBaselineAccessContext(db, fx.learnerId, fx.tenantId);
    assert.equal(ctx.requiresReadAloud, true, "reviewed official accommodation feeds access");
    assert.deepEqual(ctx.sources.officialEvidenceIds, [newRow.id]);
    assert.deepEqual(ctx.sources.iepProfileIds, []);
  } finally {
    await closeAll();
  }
});

test("readiness: an iep_document requirement is satisfied by reviewed official evidence", { skip: SKIP }, async () => {
  try {
    await cleanScanEnv();
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const { parentAssessments, baselineRequirements, learners } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { loadBaselineReadiness } = await import("../src/services/baseline-readiness.js");
    const { getActiveSet } = await import("../src/services/baseline-requirement-policy.js");

    await db.insert(parentAssessments).values({
      tenantId: fx.tenantId,
      learnerId: fx.learnerId,
      submittedBy: fx.parentId,
      submitterRelationship: "parent",
      verifiedEducationDecisionAuthority: true,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
      responses: {},
      completedAt: new Date(),
    } as any);

    const [learner] = await db.select().from(learners).where(eq(learners.id, fx.learnerId));
    const set = await getActiveSet(db, learner);
    await db.insert(baselineRequirements).values({
      requirementSetId: set.id,
      learnerId: fx.learnerId,
      evidenceType: "iep_document",
      requirementScope: "member_specific",
      required: true,
      source: "parent",
      waiverAllowed: true,
    } as any);

    // No finalised iep_profiles row and no evidence yet — fail closed.
    const blocked = await loadBaselineReadiness(db, { learnerId: fx.learnerId });
    assert.equal(blocked.readiness.canStart, false);
    assert.ok(
      blocked.readiness.blockers.some((b) => b.code === "required_document_missing"),
      JSON.stringify(blocked.readiness.blockers),
    );

    const { ingestion } = await uploadAndReview(app, fx, "Amended goal for readiness test.");
    const fin = await finalize(app, fx, ingestion.id);
    assert.equal(fin.statusCode, 200, fin.body);

    const ready = await loadBaselineReadiness(db, { learnerId: fx.learnerId });
    assert.equal(ready.readiness.canStart, true, JSON.stringify(ready.readiness.blockers));
    assert.equal(ready.readiness.canFinalize, true);
    const entry = ready.readiness.required.find((e) => e.evidenceType === "iep_document")!;
    assert.equal(entry.completionStatus, "completed");
    // The evidence link cites the assessment_evidence row (support_plan style).
    const draft = ready.satisfiedEvidence.find(
      (d) => d.canonicalSourceType === "assessment_evidence",
    )!;
    assert.ok(draft, "iep_document satisfied via assessment_evidence");
    assert.match(draft.contentHash, /^sha256:[0-9a-f]{64}$/);
  } finally {
    await closeAll();
  }
});

test("legacy write routes answer 410 and never write learners.functioningLevel", { skip: SKIP }, async () => {
  try {
    await cleanScanEnv();
    const { app, db } = await bootstrap();
    const fx = await seed(db);
    const { learners, learnerFunctioningLevels, iepProfiles, iepDocuments } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");

    const parsedPayload = {
      learnerId: fx.learnerId,
      fileName: "legacy.pdf",
      parsedData: {
        recommendedFunctioningLevel: "NON_VERBAL",
        accommodations: ["extended time"],
        goals: [{ text: "goal", domain: "reading" }],
      },
    };
    const upload = await app.inject({
      method: "POST",
      url: "/api/iep/upload",
      headers: { authorization: `Bearer ${fx.parentToken}`, "content-type": "application/json" },
      payload: JSON.stringify(parsedPayload),
    });
    assert.equal(upload.statusCode, 410);
    assert.equal(upload.json().error, "gone");
    assert.equal(upload.json().replacement, "/api/iep/documents");

    // A retired surface is not an anonymous one (c16e1d532): the stubs
    // authenticate first, so an anonymous caller gets 401, never the 410.
    const anonymousParse = await app.inject({
      method: "POST",
      url: "/api/iep/parse",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({ learnerId: fx.learnerId, documentText: IEP_TEXT }),
    });
    assert.equal(anonymousParse.statusCode, 401);

    const parse = await app.inject({
      method: "POST",
      url: "/api/iep/parse",
      headers: { authorization: `Bearer ${fx.parentToken}`, "content-type": "application/json" },
      payload: JSON.stringify({ learnerId: fx.learnerId, documentText: IEP_TEXT }),
    });
    assert.equal(parse.statusCode, 410);
    assert.equal(parse.json().error, "gone");
    assert.equal(parse.json().replacement, "/api/iep/documents");

    const { payload, headers } = multipartPayload(
      { learnerId: fx.learnerId },
      { filename: "legacy.pdf", contentType: "application/pdf", data: Buffer.from("%PDF-1.4 x") },
    );
    const uploadPdf = await app.inject({
      method: "POST",
      url: "/api/iep/upload-pdf",
      headers: { ...headers, authorization: `Bearer ${fx.parentToken}` },
      payload,
    });
    assert.equal(uploadPdf.statusCode, 410);
    assert.equal(uploadPdf.json().replacement, "/api/iep/documents");

    // Each authenticated refusal is audited as a stale-client signal, naming
    // the caller and the retired path; the anonymous 401 never reaches it.
    const { auditEvents } = await import("@aivo/db");
    const { and } = await import("drizzle-orm");
    const refusals = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, fx.tenantId), eq(auditEvents.eventType, "LEGACY_IEP_INGESTION_REFUSED")));
    assert.deepEqual(
      refusals.map((r: any) => r.details.path).sort(),
      ["/api/iep/parse", "/api/iep/upload", "/api/iep/upload-pdf"],
    );
    for (const r of refusals) {
      assert.equal(r.userId, fx.parentId);
      assert.equal(r.resourceType, "iep_legacy_ingestion");
    }

    // NOTHING was written: learner level untouched, no derived rows.
    const [learner] = await db.select().from(learners).where(eq(learners.id, fx.learnerId));
    assert.equal(learner.functioningLevel, "STANDARD", "functioningLevel never written from parsed content");
    assert.equal(
      (await db.select().from(learnerFunctioningLevels).where(eq(learnerFunctioningLevels.learnerId, fx.learnerId))).length,
      0,
    );
    assert.equal(
      (await db.select().from(iepProfiles).where(eq(iepProfiles.learnerId, fx.learnerId))).length,
      0,
    );
    assert.equal(
      (await db.select().from(iepDocuments).where(eq(iepDocuments.learnerId, fx.learnerId))).length,
      0,
    );

    // The compatibility READ path stays live.
    const read = await app.inject({
      method: "GET",
      url: `/api/iep/learner/${fx.learnerId}`,
      headers: { authorization: `Bearer ${fx.parentToken}` },
    });
    assert.equal(read.statusCode, 200, read.body);
    assert.deepEqual(read.json().profiles, []);
  } finally {
    await closeAll();
  }
});

test("loadIepContext: finalised profiles only, recommendedFunctioningLevel never forwarded", { skip: SKIP }, async () => {
  try {
    await cleanScanEnv();
    const { db } = await bootstrap();
    const fx = await seed(db);
    const { iepProfiles } = await import("@aivo/db");
    const { loadIepContext } = await import("../src/routes/learner-baseline.js");

    // Draft upload only → no context at all (drafts never steer generation).
    await db.insert(iepProfiles).values({
      learnerId: fx.learnerId,
      accommodations: ["extended time"],
      recommendedFunctioningLevel: "NON_VERBAL",
      lifecycleState: "draft",
    } as any);
    assert.equal(await loadIepContext(db, fx.learnerId), null);

    await db.insert(iepProfiles).values({
      learnerId: fx.learnerId,
      accommodations: ["text-to-speech"],
      communicationSystem: "AAC device",
      recommendedFunctioningLevel: "NON_VERBAL",
      lifecycleState: "finalised",
    } as any);
    const ctx = await loadIepContext(db, fx.learnerId);
    assert.ok(ctx, "finalised profile produces context");
    assert.deepEqual(ctx!.accommodations, ["text-to-speech"]);
    assert.equal(ctx!.communicationSystem, "AAC device");
    assert.equal(
      "recommendedFunctioningLevel" in (ctx as Record<string, unknown>),
      false,
      "an imported document must never steer ability/level",
    );
  } finally {
    await closeAll();
  }
});
