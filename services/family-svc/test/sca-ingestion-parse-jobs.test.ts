/**
 * Syllabus → classroom alignment, SG01–SG04: the parse-job runner against
 * real Postgres (migration 0403). The ai-svc term parser is stubbed at the
 * fetch boundary with its real response shape; extraction, storage, the
 * lease and the draft-tree transaction are the real code. DB-gated.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const realFetch = globalThis.fetch;
let _db: any = null;
let _teardown: (() => Promise<void>) | null = null;

async function database() {
  if (_db) return _db;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { db, teardown } = await provisionTestDatabase();
  _db = db;
  _teardown = teardown;
  return db;
}

// T3: every tenant this suite creates, so `after` can delete what it wrote
// (rows and stored files). Left behind, a job this suite parked in backoff
// came due in the NEXT run and was parsed through that run's stub.
const createdTenants: string[] = [];
const storedKeys: string[] = [];
// Tenants that stand in for another suite's (or a killed run's) rows: they
// are cleaned up like the rest but never passed to the runner's scope.
const foreignTenants = new Set<string>();
/** The runner's claim scope: this suite's own tenants only. */
const scope = () => ({ tenantIds: createdTenants.filter((t) => !foreignTenants.has(t)) });

async function cleanup(db: any) {
  if (createdTenants.length === 0) return;
  const { sql } = await import("drizzle-orm");
  const t = createdTenants;
  await db.execute(sql`DELETE FROM curriculum_unit_objectives WHERE unit_id IN (
    SELECT u.id FROM curriculum_version_units u JOIN curriculum_versions v ON v.id = u.version_id WHERE v.tenant_id IN ${t})`);
  await db.execute(sql`DELETE FROM curriculum_version_units WHERE version_id IN (SELECT id FROM curriculum_versions WHERE tenant_id IN ${t})`);
  await db.execute(sql`DELETE FROM curriculum_parse_jobs WHERE tenant_id IN ${t}`);
  await db.execute(sql`DELETE FROM curriculum_versions WHERE tenant_id IN ${t}`);
  await db.execute(sql`DELETE FROM curriculum_documents WHERE tenant_id IN ${t}`);
  await db.execute(sql`DELETE FROM curriculum_sources WHERE tenant_id IN ${t}`);
  await db.execute(sql`DELETE FROM users WHERE tenant_id IN ${t}`);
  await db.execute(sql`DELETE FROM tenants WHERE id IN ${t}`);
  const { deleteCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  for (const key of storedKeys) await deleteCurriculumDocument(key);
}

after(async () => {
  globalThis.fetch = realFetch;
  if (_db) await cleanup(_db);
  if (_teardown) await _teardown();
});

let n = 0;
const RUN = crypto.randomUUID();
const uniq = (p: string) => `${p}-${RUN}-${++n}`;

const SYLLABUS = [
  "Term 1",
  "Week 1: Alpha",
  "Students will describe a food web.",
  "Method: inquiry before explanation",
  "Week 2: Beta",
  "Students will explain photosynthesis.",
  "Week 3: Gamma",
  "Students will classify rocks by texture.",
  "",
  "Term 2",
  "Week 1: Delta",
  "Students will read a rain gauge.",
  "",
].join("\n");

/** The ai-svc heuristic answer for SYLLABUS (shape of ParseTermResponse). */
function parserAnswer(text: string) {
  const span = (needle: string) => ({ char_start: text.indexOf(needle), char_end: text.indexOf(needle) + needle.length });
  const unit = (title: string, objective: string, constraints: string[] = []) => ({
    title,
    duration_weeks: 1,
    topics: [],
    learning_objectives: [objective],
    objective_standards: [[]],
    standards_addressed: [],
    key_vocabulary: [],
    objective_anchors: [span(objective)],
    teacher_constraints: constraints,
    source_span: span(objective),
    heading: text.split("\n").find((l) => l.endsWith(title)) ?? null,
    start_date: title === "Alpha" ? "2026-09-08" : null,
    end_date: title === "Alpha" ? "2026-09-12" : null,
  });
  return {
    subject: "science",
    total_terms: 2,
    unit_count: 4,
    parse_mode: "heuristic",
    term_boundaries: "explicit",
    parser_version: "term-syllabus-parser/test",
    coverage: { chars_total: text.length, omitted: [] },
    terms: [
      {
        term_number: 1,
        title: "Term 1",
        label: "Term 1",
        explicit: true,
        units: [
          unit("Alpha", "Students will describe a food web.", ["Method: inquiry before explanation"]),
          unit("Beta", "Students will explain photosynthesis."),
          unit("Gamma", "Students will classify rocks by texture."),
        ],
      },
      { term_number: 2, title: "Term 2", label: "Term 2", explicit: true, units: [unit("Delta", "Students will read a rain gauge.")] },
    ],
  };
}

/** What the installed parser stub has been sent so far (see `runFor`). */
let parserCalls: string[] = [];

function stubParser(handler: (text: string) => Promise<Response> | Response) {
  const calls: string[] = [];
  parserCalls = calls;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (!url.includes("/api/ai/curriculum/parse-term")) return new Response("{}", { status: 200 });
    const text = JSON.parse(String(init?.body ?? "{}")).text as string;
    calls.push(text);
    return handler(text);
  }) as typeof fetch;
  return calls;
}
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

async function makeDocument(db: any, opts: { filename: string; contentType: string; body: Buffer }) {
  const { tenants, users, curriculumSources, curriculumDocuments } = await import("@aivo/db");
  const { storeCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  const { createHash } = await import("node:crypto");
  const [tenant] = await db.insert(tenants).values({ name: uniq("sca"), type: "B2C_FAMILY" } as any).returning();
  createdTenants.push(tenant.id);
  const [teacher] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Ms Rivera", role: "TEACHER", email: `${uniq("t")}@test.local`, emailVerified: true } as any)
    .returning();
  const [source] = await db
    .insert(curriculumSources)
    .values({ tenantId: tenant.id, authorityType: "classroom_teacher", authorityName: "Ms Rivera", authorityRef: teacher.id, sourceType: "teacher_upload", createdBy: teacher.id } as any)
    .returning();
  const stored = await storeCurriculumDocument(tenant.id, teacher.id, opts.filename, opts.body, opts.contentType);
  storedKeys.push(stored.key);
  const sha256 = createHash("sha256").update(opts.body).digest("hex");
  const [doc] = await db
    .insert(curriculumDocuments)
    .values({ sourceId: source.id, tenantId: tenant.id, storageKey: stored.key, originalFileName: opts.filename, mimeType: opts.contentType, byteSize: opts.body.length, sha256, uploadedBy: teacher.id, malwareScanStatus: "clean" } as any)
    .returning();
  return { tenant, teacher, doc, sha256 };
}

async function tree(db: any, documentId: string) {
  const { curriculumVersions, curriculumVersionUnits, curriculumUnitObjectives } = await import("@aivo/db");
  const { eq, asc, inArray } = await import("drizzle-orm");
  const versions = await db.select().from(curriculumVersions).where(eq(curriculumVersions.documentId, documentId));
  const units = versions.length
    ? await db
        .select()
        .from(curriculumVersionUnits)
        .where(inArray(curriculumVersionUnits.versionId, versions.map((v: any) => v.id)))
        .orderBy(asc(curriculumVersionUnits.termNumber), asc(curriculumVersionUnits.orderIndex))
    : [];
  const objectives = units.length
    ? await db.select().from(curriculumUnitObjectives).where(inArray(curriculumUnitObjectives.unitId, units.map((u: any) => u.id)))
    : [];
  return { versions, units, objectives };
}

async function reload(db: any, docId: string) {
  const { curriculumDocuments, curriculumParseJobs } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [doc] = await db.select().from(curriculumDocuments).where(eq(curriculumDocuments.id, docId));
  const jobs = await db.select().from(curriculumParseJobs).where(eq(curriculumParseJobs.documentId, docId));
  return { doc, jobs };
}

/**
 * Run the runner until THIS document's job is the one that ran. The runner is scoped to this
 * suite's tenants (T3), so a job another suite or a killed run left due in a shared or reused
 * database is neither parsed through this suite's stub nor written to; among this suite's own
 * jobs it takes whichever is due first, and that traffic is dropped from the recorded calls,
 * which then hold only what was sent for the job under test.
 */
async function runFor(db: any, jobId: string, now?: Date, opts?: any) {
  const { runOneParseJob } = await import("../src/lib/curriculum-parse.js");
  for (let i = 0; i < 50; i++) {
    const sentBefore = parserCalls.length;
    const r = await runOneParseJob(db, now ?? new Date(), { ...scope(), ...opts });
    if (!r.ran) return r;
    if (r.jobId === jobId) return r;
    parserCalls.length = sentBefore;
  }
  throw new Error("job never ran");
}

test("SG01: an unreadable document with a subject-rich filename produces no version, units or objectives", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob } = await import("../src/lib/curriculum-parse.js");
  const ole = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(128)]);
  const { doc, tenant, teacher, sha256 } = await makeDocument(db, {
    filename: "grade-six-science-complete-term-two-syllabus.doc",
    contentType: "application/msword",
    body: ole,
  });
  const calls = stubParser((text) => ok(parserAnswer(text)));
  const { jobId } = await enqueueParseJob(db, { documentId: doc.id, tenantId: tenant.id, sha256, requestedBy: teacher.id });
  const out = await runFor(db, jobId!);
  assert.equal(out.ran && out.outcome, "dead_letter", "unsupported format is terminal on the first attempt, not retried");
  assert.equal((out as any).error, "extraction_unreadable:unsupported_format");
  assert.deepEqual(calls, [], "the filename was never sent to the parser");

  const { doc: after, jobs } = await reload(db, doc.id);
  assert.equal(after.extractedText, null);
  assert.equal(after.extractionStatus, "failed");
  assert.equal(after.extractionFidelity, "unreadable");
  assert.equal(after.extractionOrigin, "none");
  assert.deepEqual(after.extractionOmitted, [{ label: "Document body", reason: "unsupported_format" }]);
  assert.equal(after.parseStatus, "failed");
  assert.equal(after.errorMeta.code, "extraction_unreadable");
  assert.equal(jobs[0].attempts, 1);
  assert.equal(jobs[0].leaseOwner, null);
  const t = await tree(db, doc.id);
  assert.deepEqual([t.versions.length, t.units.length, t.objectives.length], [0, 0, 0]);

  const { documentExtractionInfo } = await import("../src/lib/source-fidelity.js");
  assert.deepEqual(documentExtractionInfo(after), {
    status: "unreadable",
    origin: "none",
    coverage: null,
    omitted: [{ label: "Document body", reason: "unsupported_format" }],
  });
});

test("SG02/SG03: unequal stated terms, order, anchors, dates and constraints are stored as parsed", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob } = await import("../src/lib/curriculum-parse.js");
  const { doc, tenant, teacher, sha256 } = await makeDocument(db, {
    filename: "science-scheme-of-work.txt",
    contentType: "text/plain",
    body: Buffer.from(SYLLABUS.replace(/\n/g, "\r\n")),
  });
  const calls = stubParser((text) => ok(parserAnswer(text)));
  const { jobId } = await enqueueParseJob(db, { documentId: doc.id, tenantId: tenant.id, sha256, requestedBy: teacher.id });
  const out = await runFor(db, jobId!);
  assert.equal(out.ran && out.outcome, "succeeded");
  assert.equal(calls.length, 1);
  assert.equal(calls[0], SYLLABUS.trim(), "body text only: line endings normalised, no filename");

  const { doc: after, jobs } = await reload(db, doc.id);
  assert.equal(after.extractedText, SYLLABUS.trim());
  assert.equal(after.extractionFidelity, "full");
  assert.equal(after.extractionOrigin, "text");
  assert.equal(jobs[0].status, "succeeded");
  assert.equal(jobs[0].leaseOwner, null);

  const t = await tree(db, doc.id);
  assert.equal(t.versions.length, 1);
  const version = t.versions[0];
  assert.equal(version.status, "NEEDS_REVIEW", "a parse never publishes");
  assert.equal(version.termCount, 2);
  assert.equal(version.provenance.termBoundaries, "explicit");
  assert.equal(version.provenance.extraction.status, "full");
  assert.equal(jobs[0].resultVersionId, version.id);
  assert.deepEqual(
    t.units.map((u: any) => [u.termNumber, u.orderIndex, u.title, u.termLabel]),
    [
      [1, 0, "Alpha", "Term 1"],
      [1, 1, "Beta", "Term 1"],
      [1, 2, "Gamma", "Term 1"],
      [2, 0, "Delta", "Term 2"],
    ],
  );
  const alpha = t.units[0];
  assert.equal(alpha.sourceStartDate, "2026-09-08");
  assert.equal(alpha.sourceEndDate, "2026-09-12");
  assert.deepEqual(alpha.teacherConstraints, ["Method: inquiry before explanation"]);
  assert.equal(t.units[1].sourceStartDate, null);
  assert.equal(t.objectives.length, 4);

  const { sourceExcerptFor, objectiveSourceAnchor, sourceInfoForVersion } = await import("../src/lib/source-fidelity.js");
  for (const o of t.objectives) {
    assert.equal(after.extractedText.slice(o.sourceAnchor.charStart, o.sourceAnchor.charEnd), o.objectiveText);
    const wire = objectiveSourceAnchor(o.sourceAnchor)!;
    assert.deepEqual(Object.keys(wire).sort(), ["label", "locator", "page"]);
    assert.equal(wire.page, null, "a text upload has no pages");
    assert.match(wire.locator!, /^line:\d+$/);
    assert.equal(sourceExcerptFor(after.extractedText, o.sourceAnchor, version.provenance.inputHash)!.excerpt, o.objectiveText);
    assert.equal(sourceExcerptFor(`${after.extractedText}\nedited`, o.sourceAnchor, version.provenance.inputHash), null, "stale text is never quoted");
  }
  const alphaObjective = t.objectives.find((o: any) => o.unitId === alpha.id);
  assert.deepEqual(alphaObjective.teacherConstraints, ["Method: inquiry before explanation"]);
  assert.equal(alphaObjective.sourceAnchor.label, "Week 1: Alpha");
  assert.equal(alphaObjective.sourceAnchor.locator, "line:3");
  assert.deepEqual(sourceInfoForVersion(version, after), {
    documentId: doc.id,
    fileName: "science-scheme-of-work.txt",
    extraction: { status: "full", origin: "text", coverage: { unitsRead: SYLLABUS.length + 12, unitsTotal: SYLLABUS.length + 12, unit: "char" }, omitted: [] },
  });
});

test("SG03: an anchor that does not point at the objective's own words is dropped, never guessed", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob } = await import("../src/lib/curriculum-parse.js");
  const { doc, tenant, teacher, sha256 } = await makeDocument(db, { filename: "plan.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  stubParser((text) => {
    const answer = parserAnswer(text);
    answer.terms[0]!.units[0]!.objective_anchors = [{ char_start: 0, char_end: 6 }]; // "Term 1"
    answer.terms[0]!.units[1]!.objective_anchors = [{ char_start: 5, char_end: 999_999 }];
    return ok(answer);
  });
  const { jobId } = await enqueueParseJob(db, { documentId: doc.id, tenantId: tenant.id, sha256, requestedBy: teacher.id });
  assert.equal(((await runFor(db, jobId!)) as any).outcome, "succeeded");
  const t = await tree(db, doc.id);
  const byUnit = (title: string) => t.objectives.find((o: any) => o.unitId === t.units.find((u: any) => u.title === title).id);
  assert.equal(byUnit("Alpha").sourceAnchor, null);
  assert.equal(byUnit("Beta").sourceAnchor, null);
  assert.ok(byUnit("Gamma").sourceAnchor, "the anchors that check out are kept");
});

test("SG04: concurrent enqueues for the same content create one job (unique idempotency key)", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob } = await import("../src/lib/curriculum-parse.js");
  const { doc, tenant, teacher, sha256 } = await makeDocument(db, { filename: "plan.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  const input = { documentId: doc.id, tenantId: tenant.id, sha256, requestedBy: teacher.id };
  const results = await Promise.all(Array.from({ length: 8 }, () => enqueueParseJob(db, input)));
  const { jobs } = await reload(db, doc.id);
  assert.equal(jobs.length, 1);
  assert.equal(results.filter((r) => !r.deduped).length, 1);
  assert.ok(results.every((r) => r.jobId === jobs[0].id));

  const { curriculumParseJobs } = await import("@aivo/db");
  await assert.rejects(
    db.insert(curriculumParseJobs).values({ documentId: doc.id, tenantId: tenant.id, idempotencyKey: jobs[0].idempotencyKey, status: "pending" }),
    "the database itself refuses a second row for the key",
  );
});

test("SG04: a job whose worker died is reclaimed after the lease expires and finishes once", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob } = await import("../src/lib/curriculum-parse.js");
  const { curriculumParseJobs } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { doc, tenant, teacher, sha256 } = await makeDocument(db, { filename: "plan.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  stubParser((text) => ok(parserAnswer(text)));
  const { jobId } = await enqueueParseJob(db, { documentId: doc.id, tenantId: tenant.id, sha256, requestedBy: teacher.id });
  // A pod claimed the job and died: running, lease in the future, no result.
  const claimedAt = new Date();
  await db
    .update(curriculumParseJobs)
    .set({ status: "running", attempts: 1, leaseOwner: "dead-pod", leaseExpiresAt: new Date(claimedAt.getTime() + 60_000), heartbeatAt: claimedAt })
    .where(eq(curriculumParseJobs.id, jobId!));

  // While the lease is live nobody else may take it.
  assert.deepEqual(await runFor(db, jobId!, new Date(claimedAt.getTime() + 30_000), { workerId: "pod-b" }), { ran: false });
  // After expiry another worker reclaims and completes it.
  const out = await runFor(db, jobId!, new Date(claimedAt.getTime() + 61_000), { workerId: "pod-b" });
  assert.equal(out.ran && out.outcome, "succeeded");
  const { jobs } = await reload(db, doc.id);
  assert.equal(jobs[0].status, "succeeded");
  assert.equal(jobs[0].attempts, 2, "the reclaim is a counted attempt");
  assert.equal(jobs[0].lastError, "lease_expired_reclaimed");
  assert.equal((await tree(db, doc.id)).versions.length, 1);
});

test("SG04: a reclaimed job with no attempts left is dead-lettered, and a pre-lease running row is recovered too", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob } = await import("../src/lib/curriculum-parse.js");
  const { curriculumParseJobs } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const a = await makeDocument(db, { filename: "a.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  stubParser((text) => ok(parserAnswer(text)));
  const jobA = (await enqueueParseJob(db, { documentId: a.doc.id, tenantId: a.tenant.id, sha256: a.sha256, requestedBy: a.teacher.id })).jobId!;
  const past = new Date(Date.now() - 10 * 60_000);
  await db
    .update(curriculumParseJobs)
    .set({ status: "running", attempts: 3, leaseOwner: "dead-pod", leaseExpiresAt: past })
    .where(eq(curriculumParseJobs.id, jobA));
  const dead = await runFor(db, jobA);
  assert.equal(dead.ran && dead.outcome, "dead_letter");
  const afterA = await reload(db, a.doc.id);
  assert.equal(afterA.jobs[0].status, "dead_letter");
  assert.equal(afterA.jobs[0].lastError, "lease_expired");
  assert.equal(afterA.doc.parseStatus, "failed");
  assert.equal((await tree(db, a.doc.id)).versions.length, 0);

  // A row a pre-0403 pod left `running` has no lease at all.
  const b = await makeDocument(db, { filename: "b.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  const jobB = (await enqueueParseJob(db, { documentId: b.doc.id, tenantId: b.tenant.id, sha256: b.sha256, requestedBy: b.teacher.id })).jobId!;
  await db.update(curriculumParseJobs).set({ status: "running", attempts: 1, updatedAt: past }).where(eq(curriculumParseJobs.id, jobB));
  const recovered = await runFor(db, jobB);
  assert.equal(recovered.ran && recovered.outcome, "succeeded");
});

test("SG04: a worker that lost its lease mid-parse writes nothing; the new holder's draft is the only one", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob, runOneParseJob } = await import("../src/lib/curriculum-parse.js");
  const { curriculumParseJobs } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { doc, tenant, teacher, sha256 } = await makeDocument(db, { filename: "plan.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  stubParser((text) => ok(parserAnswer(text)));
  const { jobId } = await enqueueParseJob(db, { documentId: doc.id, tenantId: tenant.id, sha256, requestedBy: teacher.id });
  // pod-a stalls after the parser answered; meanwhile its lease expires and
  // pod-b reclaims the job and finishes it. pod-a then tries to commit.
  let podB: any = null;
  const podA = await runFor(db, jobId!, new Date(), {
    workerId: "pod-a",
    beforeCommit: async () => {
      await db.update(curriculumParseJobs).set({ leaseExpiresAt: new Date(Date.now() - 1000) }).where(eq(curriculumParseJobs.id, jobId!));
      for (let i = 0; i < 50 && !(podB?.ran && podB.jobId === jobId); i++) podB = await runOneParseJob(db, new Date(), { ...scope(), workerId: "pod-b" });
    },
  });
  assert.equal(podB.outcome, "succeeded");
  assert.equal(podA.ran && podA.outcome, "lease_lost");
  const t = await tree(db, doc.id);
  assert.equal(t.versions.length, 1, "exactly one draft");
  assert.equal(t.units.length, 4);
  assert.equal(t.objectives.length, 4);
  const { jobs } = await reload(db, doc.id);
  assert.equal(jobs[0].status, "succeeded");
  assert.equal(jobs[0].resultVersionId, podB.versionId);
});

test("SG04: a failure inside the draft-tree write leaves no partial draft and the retry creates one", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob } = await import("../src/lib/curriculum-parse.js");
  const { curriculumParseJobs } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { doc, tenant, teacher, sha256 } = await makeDocument(db, { filename: "plan.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  // The second unit's objective breaks the insert (a NUL byte Postgres
  // refuses) AFTER the version and the first unit were written.
  let broken = true;
  stubParser((text) => {
    const answer = parserAnswer(text);
    if (broken) (answer.terms[0]!.units[1] as any).learning_objectives = ["Students will explain \u0000 photosynthesis."];
    return ok(answer);
  });
  const { jobId } = await enqueueParseJob(db, { documentId: doc.id, tenantId: tenant.id, sha256, requestedBy: teacher.id });
  const first = await runFor(db, jobId!);
  assert.equal(first.ran && first.outcome, "retry");
  let t = await tree(db, doc.id);
  assert.deepEqual([t.versions.length, t.units.length, t.objectives.length], [0, 0, 0], "nothing half-built survives");
  let state = await reload(db, doc.id);
  assert.equal(state.jobs[0].status, "pending");
  assert.equal(state.jobs[0].leaseOwner, null);
  assert.equal(state.doc.parseStatus, "queued");

  broken = false;
  await db.update(curriculumParseJobs).set({ nextAttemptAt: new Date() }).where(eq(curriculumParseJobs.id, jobId!));
  const second = await runFor(db, jobId!);
  assert.equal(second.ran && second.outcome, "succeeded");
  t = await tree(db, doc.id);
  assert.deepEqual([t.versions.length, t.units.length, t.objectives.length], [1, 4, 4]);
});

test("SG04: a parser that never answers is cut off at the deadline and retried", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob } = await import("../src/lib/curriculum-parse.js");
  const { doc, tenant, teacher, sha256 } = await makeDocument(db, { filename: "plan.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  process.env.CURRICULUM_PARSE_TIMEOUT_MS = "1000";
  globalThis.fetch = ((_input: any, init?: any) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal.reason));
    })) as typeof fetch;
  try {
    const { jobId } = await enqueueParseJob(db, { documentId: doc.id, tenantId: tenant.id, sha256, requestedBy: teacher.id });
    const out = await runFor(db, jobId!);
    assert.equal(out.ran && out.outcome, "retry");
    assert.equal((out as any).error, "parse_timeout");
    const { jobs } = await reload(db, doc.id);
    assert.equal(jobs[0].status, "pending");
    assert.ok(jobs[0].nextAttemptAt.getTime() > Date.now(), "backoff before the next attempt");
  } finally {
    delete process.env.CURRICULUM_PARSE_TIMEOUT_MS;
  }
});

test("T3: a job of a tenant outside the runner's scope stays untouched while the suite's own job runs", { skip: SKIP }, async () => {
  const db = await database();
  const { enqueueParseJob } = await import("../src/lib/curriculum-parse.js");
  // Stands in for a job another suite or a killed run left due: enqueued
  // first, so an unscoped runner would claim it before this suite's own.
  const foreign = await makeDocument(db, { filename: "plan.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  foreignTenants.add(foreign.tenant.id);
  const mine = await makeDocument(db, { filename: "plan.txt", contentType: "text/plain", body: Buffer.from(SYLLABUS) });
  stubParser((text) => ok(parserAnswer(text)));
  const theirs = await enqueueParseJob(db, { documentId: foreign.doc.id, tenantId: foreign.tenant.id, sha256: foreign.sha256, requestedBy: foreign.teacher.id });
  const ours = await enqueueParseJob(db, { documentId: mine.doc.id, tenantId: mine.tenant.id, sha256: mine.sha256, requestedBy: mine.teacher.id });
  const past = new Date(Date.now() - 60_000);
  const { curriculumParseJobs } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(curriculumParseJobs).set({ nextAttemptAt: past }).where(eq(curriculumParseJobs.id, theirs.jobId!));
  const out = await runFor(db, ours.jobId!);
  assert.equal(out.ran && out.outcome, "succeeded");
  const other = await reload(db, foreign.doc.id);
  assert.equal(other.jobs[0].status, "pending", "the foreign job was not claimed");
  assert.equal(other.jobs[0].attempts, 0);
  assert.equal(other.jobs[0].leaseOwner, null);
  assert.deepEqual((await tree(db, foreign.doc.id)).versions, [], "and no draft was written for its document");
});

test("legacy rows: a filename-only extraction is unreadable; a filename-prefixed one is parsed without the filename", { skip: SKIP }, async () => {
  const { legacyBodyText } = await import("../src/lib/curriculum-parse.js");
  assert.equal(legacyBodyText("grade six science complete term two syllabus", "grade-six-science-complete-term-two-syllabus.pdf"), "");
  assert.equal(legacyBodyText("math plan Week 1: Fractions", "math-plan.txt"), "Week 1: Fractions");
  assert.equal(legacyBodyText("Week 1: Fractions", "math-plan.txt"), "Week 1: Fractions");
});
