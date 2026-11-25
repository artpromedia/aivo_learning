/**
 * R15 / R6 — kindergarten artifact review (owner decision A) and
 * kindergarten photo capture (owner decision B), against REAL Postgres
 * through the mounted routes, with the scratch pad's real local-disk store
 * in a temporary directory. Synthetic learners only. Skipped without
 * DATABASE_URL.
 *
 *   - photo capture: refused without the guardian's k_photo_capture consent
 *     (typed code, the step's other options), size and type caps,
 *     EXIF / XMP / ICC / comment / PNG text chunks stripped before storage,
 *     the private key layout, no outbound call, no URL in the reply;
 *   - viewers: guardian and assigned teacher may list, open and review;
 *     an unrelated adult, platform staff, another tenant's adult, the
 *     learner and a service may not; the media read is bound to the adult
 *     who opened it, short-lived and re-authorized;
 *   - review: idempotent, audited, never a score; the learner's receipt
 *     moves from `available` to `reviewed` and nothing else changes;
 *   - retention sweep, guardian delete, the erasure deletion queue, and the
 *     discovery hold.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { mkdtemp, readFile, rm, stat, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import { K_ARTIFACT_READ_KEY_PURPOSE, kArtifactReadKey, mintKArtifactReadToken, openKArtifactReadToken, primeKArtifactReadKey, resetKArtifactReadKeyForTests } from "../src/lib/k-artifact-review.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { manageDiscovery } from "./helpers/discovery-release.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const DRAW_SKILL = "ccss-writing.K.W.1";
const HELD = { error: "discovery_review_required", state: "missing_brain" };
const confirmed = { status: "confirmed", text: null };

/* ------------------------------ image fixtures ----------------------------- */

const seg = (marker: number, payload: Buffer) => {
  const len = payload.length + 2;
  return Buffer.concat([Buffer.from([0xff, marker, len >> 8, len & 0xff]), payload]);
};
const SOI = Buffer.from([0xff, 0xd8]);
const EOI = Buffer.from([0xff, 0xd9]);
const JFIF = seg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1"));
const EXIF = seg(0xe1, Buffer.from("Exif\0\0MM\0*GPSLatitude=51.5014;GPSLongitude=-0.1419;Make=SyntheticCam", "latin1"));
const XMP = seg(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><exif:GPSLatitude>51,30N</exif:GPSLatitude></x:xmpmeta>", "latin1"));
const ICC = seg(0xe2, Buffer.from("ICC_PROFILE\0\x01\x01synthetic-profile-description", "latin1"));
const COMMENT = seg(0xfe, Buffer.from("taken at 12 Synthetic Street", "latin1"));
const DQT = seg(0xdb, Buffer.concat([Buffer.from([0]), Buffer.alloc(64, 1)]));
const SOF0 = seg(0xc0, Buffer.from([8, 0, 48, 0, 64, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1]));
const DHT = seg(0xc4, Buffer.concat([Buffer.from([0]), Buffer.alloc(16, 0)]));
const SOS = seg(0xda, Buffer.from([3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0]));
const SCAN = Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0x78, 0x9a]);
/** A JPEG carrying a GPS Exif block, XMP, an ICC profile and a comment. */
const JPEG_WITH_METADATA = Buffer.concat([SOI, JFIF, EXIF, XMP, ICC, COMMENT, DQT, SOF0, DHT, SOS, SCAN, EOI]);
/** What must be stored: the same picture with every metadata block removed. */
const JPEG_STRIPPED = Buffer.concat([SOI, JFIF, DQT, SOF0, DHT, SOS, SCAN, EOI]);

const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, Buffer.from(type, "latin1"), data, Buffer.alloc(4)]);
};
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const IHDR = (() => {
  const d = Buffer.alloc(13);
  d.writeUInt32BE(32, 0);
  d.writeUInt32BE(16, 4);
  d[8] = 8;
  d[9] = 2;
  return chunk("IHDR", d);
})();
const IDAT = chunk("IDAT", Buffer.from([0x78, 0x9c, 0x63, 0x60, 0x00, 0x00]));
const IEND = chunk("IEND", Buffer.alloc(0));
const PNG_WITH_METADATA = Buffer.concat([
  PNG_SIG,
  IHDR,
  chunk("tEXt", Buffer.from("Comment\0home address 12 Synthetic Street", "latin1")),
  chunk("eXIf", Buffer.from("MM\0*GPSLatitude", "latin1")),
  chunk("tIME", Buffer.from([7, 234, 11, 25, 9, 0, 0])),
  chunk("iTXt", Buffer.from("XML:com.adobe.xmp\0\0\0\0\0<gps/>", "latin1")),
  IDAT,
  IEND,
]);
const PNG_STRIPPED = Buffer.concat([PNG_SIG, IHDR, IDAT, IEND]);
const GIF = Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "latin1");

/* --------------------------------- harness --------------------------------- */

interface Family {
  tenantId: string;
  learnerId: string;
  childUserId: string;
  parentId: string;
  teacherId: string;
  unrelatedTeacherId: string;
  assignmentId: string;
}
interface Step { stepId: string; taskId: string; taskVersion: number; phase: string; interaction: string }
interface Lesson { sessionId: string; steps: Step[]; work: any }

let app: FastifyInstance;
let db: any;
let t: typeof import("@aivo/db");
let teardown: () => Promise<void>;
let storeDir: string;
let store: import("../src/lib/k-artifact-storage.js").KArtifactStore;
let auth: Record<string, unknown> = {};
let platformAdminId: string;
let otherTenantParentId: string;
let otherTenantId: string;
const realFetch = globalThis.fetch;
const outbound: string[] = [];
/** Recorded speech attempts the stubbed speech-eval lookup answers with (the relay keeps no audio). */
const speechAttempts = new Map<string, { attemptId: string; binding: { learnerId: string; sessionId: string; stepId: string }; receipt: { digest: string } }>();

before(async () => {
  if (SKIP) return;
  t = await import("@aivo/db");
  ({ db, teardown } = await t.provisionTestDatabase());
  storeDir = await mkdtemp(join(tmpdir(), "r15-k-photos-"));
  const { scratchPadKArtifactStore } = await import("../src/lib/k-artifact-storage.js");
  store = scratchPadKArtifactStore({ SCRATCH_PAD_LOCAL_DIR: storeDir });
  const { registerKLessonRoutes } = await import("../src/routes/kLessons.js");
  app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = auth;
  });
  registerKLessonRoutes(app, db, {
    async fetchBrainContext() {
      return { state: "usable", context: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } } } as never;
    },
    lessonShellGate: async () => ({ kind: "clear", source: "baseline_completed" }),
    speechEvalClient: {
      async getAttempt({ attemptId }) {
        const attempt = speechAttempts.get(attemptId);
        return attempt ? { ok: true, attempt } : { ok: false, code: "attempt_not_found" };
      },
    },
    kArtifactStore: store,
  });
  await app.ready();
  // Nothing a photo route does may leave the service: every outbound call is recorded and refused.
  globalThis.fetch = (async (input: any) => {
    outbound.push(String(input?.url ?? input));
    return new Response("{}", { status: 503, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const stamp = Date.now();
  const [platformTenant] = await db.insert(t.tenants).values({ name: `r15-platform-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [admin] = await db.insert(t.users).values({ tenantId: platformTenant.id, name: "R15 Staff", role: "PLATFORM_ADMIN", email: `r15-staff-${stamp}@test.local` } as any).returning();
  platformAdminId = admin.id;
  const [other] = await db.insert(t.tenants).values({ name: `r15-other-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  otherTenantId = other.id;
  const [otherParent] = await db.insert(t.users).values({ tenantId: other.id, name: "R15 Other Parent", role: "PARENT", email: `r15-op-${stamp}@test.local` } as any).returning();
  otherTenantParentId = otherParent.id;
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await app?.close();
  await teardown?.();
  await rm(storeDir, { recursive: true, force: true });
});

async function family(label: string, opts: { consent?: boolean } = { consent: true }): Promise<Family> {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(t.tenants).values({ name: `r15-${label}-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(t.users).values({ tenantId: tenant.id, name: "R15 Parent", role: "PARENT", email: `r15-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(t.users).values({ tenantId: tenant.id, name: "R15 Kinder", role: "LEARNER", email: `r15-k-${stamp}@test.local` } as any).returning();
  const [teacher] = await db.insert(t.users).values({ tenantId: tenant.id, name: "R15 Teacher", role: "TEACHER", email: `r15-t-${stamp}@test.local` } as any).returning();
  const [unrelated] = await db.insert(t.users).values({ tenantId: tenant.id, name: "R15 Other Teacher", role: "TEACHER", email: `r15-u-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(t.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "R15 Kinder", gradeLevel: "K" } as any).returning();
  await db.insert(t.learnerTeachers).values({ tenantId: tenant.id, learnerId: learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED" } as any);
  const [assignment] = await db
    .insert(t.teacherLessonAssignments)
    .values({
      tenantId: tenant.id, teacherId: teacher.id, title: "R15 draw", subject: "writing", status: "active",
      learnerIds: [learner.id], version: 1, objectiveSnapshot: { skillIds: [DRAW_SKILL] },
    } as any)
    .returning();
  const f: Family = {
    tenantId: tenant.id, learnerId: learner.id, childUserId: child.id, parentId: parent.id,
    teacherId: teacher.id, unrelatedTeacherId: unrelated.id, assignmentId: assignment.id,
  };
  if (opts.consent) await grantPhotoConsent(f);
  return f;
}

async function grantPhotoConsent(f: Family, extra: Record<string, unknown> = {}) {
  await db.insert(t.consents).values({
    tenantId: f.tenantId, subjectId: f.learnerId, subjectType: "learner", consentType: "k_photo_capture", granted: true,
    actorId: f.parentId, actorRole: "parent", method: "synthetic", createdAt: new Date(Date.now() + 1), ...extra,
  } as any);
}

const asLearner = (f: Family) => { auth = { sub: f.childUserId, role: "LEARNER", tenantId: f.tenantId }; };
const asParent = (f: Family) => { auth = { sub: f.parentId, role: "PARENT", tenantId: f.tenantId }; };
const asTeacher = (f: Family) => { auth = { sub: f.teacherId, role: "TEACHER", tenantId: f.tenantId }; };
const asUnrelated = (f: Family) => { auth = { sub: f.unrelatedTeacherId, role: "TEACHER", tenantId: f.tenantId }; };
const asPlatformStaff = () => { auth = { sub: platformAdminId, role: "PLATFORM_ADMIN", tenantId: undefined }; };
const asOtherTenant = () => { auth = { sub: otherTenantParentId, role: "PARENT", tenantId: otherTenantId }; };
const asService = (f: Family) => { auth = { sub: "service", role: "service", tenantId: f.tenantId, serviceName: "learning-svc" }; };

async function call(method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: Record<string, unknown>, headers: Record<string, string> = {}) {
  const res = await app.inject({ method, url, payload, headers });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.rawPayload;
  }
  return { status: res.statusCode, body, headers: res.headers, raw: res.rawPayload };
}

async function upload(l: Lesson, s: Step, bytes: Buffer, contentType: string) {
  const res = await app.inject({ method: "POST", url: stepUrl(l.sessionId, s.stepId, "photo"), payload: bytes, headers: { "content-type": contentType } });
  return { status: res.statusCode, body: res.json() as any };
}

const stepUrl = (sessionId: string, stepId: string, tail: string) => `/api/tutor/k-lessons/${sessionId}/steps/${encodeURIComponent(stepId)}/${tail}`;
const adultUrl = (f: Family, tail: string) => `/api/tutor/k-lessons/learners/${f.learnerId}/${tail}`;

async function openDrawLesson(f: Family): Promise<Lesson> {
  asLearner(f);
  const r = await call("POST", "/api/tutor/k-lessons/open", { learnerId: f.learnerId, tutorKey: "sage", assignmentId: f.assignmentId, assignmentVersion: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 400));
  return { sessionId: r.body.sessionId, steps: r.body.steps, work: r.body.work };
}

const drawStep = (l: Lesson, phase = "independent_practice"): Step => {
  const found = l.steps.find((s) => s.interaction === "draw" && s.phase === phase && !s.stepId.startsWith("reteach:"));
  assert.ok(found, `the lesson serves a ${phase} draw step`);
  return found!;
};

async function handInPhoto(f: Family, l: Lesson, s: Step, bytes = JPEG_WITH_METADATA, type = "image/jpeg") {
  asLearner(f);
  const up = await upload(l, s, bytes, type);
  assert.equal(up.status, 201, JSON.stringify(up.body));
  const ref = up.body.photo.artifactRef;
  const a = await call("POST", stepUrl(l.sessionId, s.stepId, "answer"), {
    taskId: s.taskId, taskVersion: s.taskVersion, attemptKey: `k-${randomUUID()}`, responseMode: "photo", artifactRef: ref, interpretation: confirmed,
  });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  return { ref, answer: a.body, upload: up.body };
}

/** A submitted scratch-pad drawing with a stored preview, handed in on `s`. */
async function handInInk(f: Family, l: Lesson, s: Step) {
  const padId = `pad-${randomUUID()}`;
  const artifactId = `art-${randomUUID()}`;
  const previewKey = `scratch-pad/${f.tenantId}/${f.learnerId}/${padId}/preview-1.svg`;
  await db.insert(t.scratchPadSessions).values({ id: padId, tenantId: f.tenantId, learnerId: f.learnerId, mode: "free_draw", template: "blank" } as any);
  await db.insert(t.scratchPadArtifacts).values({ id: artifactId, sessionId: padId, tenantId: f.tenantId, artifactRevision: 1, storageKey: `scratch-pad/${f.tenantId}/${f.learnerId}/${padId}/v1.json`, previewStorageKey: previewKey, strokeCount: 4 } as any);
  await db.insert(t.scratchPadActivityLinks).values({ id: `link-${randomUUID()}`, sessionId: padId, tenantId: f.tenantId, lessonSessionId: l.sessionId } as any);
  const path = join(storeDir, previewKey);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 10"/></svg>');
  await writeFile(`${path}.meta`, "image/svg+xml");
  const ref = { kind: "ink" as const, scratchPadSessionId: padId, artifactId, artifactRevision: 1 };
  asLearner(f);
  const a = await call("POST", stepUrl(l.sessionId, s.stepId, "answer"), {
    taskId: s.taskId, taskVersion: s.taskVersion, attemptKey: `k-${randomUUID()}`, responseMode: "ink", artifactRef: ref, interpretation: confirmed,
  });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  return { ref, answer: a.body };
}

async function auditCount(tenantId: string, eventType: string): Promise<number> {
  const rows = await db.select().from(t.auditEvents).where(and(eq(t.auditEvents.tenantId, tenantId), eq(t.auditEvents.eventType, eventType)));
  return rows.length;
}

async function photoRow(id: string) {
  const [row] = await db.select().from(t.tutorKPhotos).where(eq(t.tutorKPhotos.id, id));
  return row;
}

const exists = async (key: string) => stat(join(storeDir, key)).then(() => true, () => false);

describe("R15 / R6 kindergarten artifact review and photos (real Postgres)", { skip: SKIP }, () => {
  it("consent: no consent, a withdrawn one or one not recorded by a guardian refuses the photo with a typed code and the step's other options; nothing is stored", async () => {
    const f = await family("consent", { consent: false });
    const l = await openDrawLesson(f);
    assert.equal(l.work.photoCapture.status, "consent_required");
    assert.equal(l.work.photoCapture.reason, "no_record");
    assert.deepEqual(l.work.photoCapture.contentTypes, ["image/jpeg", "image/png"]);
    assert.equal(l.work.photoCapture.retentionDays, 90);
    const s = drawStep(l);
    asLearner(f);
    const none = await upload(l, s, JPEG_WITH_METADATA, "image/jpeg");
    assert.equal(none.status, 403);
    assert.equal(none.body.error, "photo_consent_required");
    assert.equal(none.body.reason, "no_record");
    assert.deepEqual(none.body.supportedModes, ["ink", "symbol", "observation", "defer", "capture_denied"]);

    // A support write (not the guardian's own decision) is not consent.
    await grantPhotoConsent(f, { actorRole: "platform_admin", actorId: platformAdminId, createdAt: new Date(Date.now() + 5) });
    const support = await upload(l, s, JPEG_WITH_METADATA, "image/jpeg");
    assert.equal(support.status, 403);
    assert.equal(support.body.reason, "not_recorded_by_guardian");

    // Granted, then withdrawn by the guardian: refused again.
    await grantPhotoConsent(f, { createdAt: new Date(Date.now() + 10) });
    asLearner(f);
    const steps = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/steps`);
    assert.equal(steps.body.work.photoCapture.status, "available");
    await grantPhotoConsent(f, { granted: false, createdAt: new Date(Date.now() + 20) });
    const withdrawn = await upload(l, s, JPEG_WITH_METADATA, "image/jpeg");
    assert.equal(withdrawn.status, 403);
    assert.equal(withdrawn.body.reason, "withdrawn");

    const rows = await db.select().from(t.tutorKPhotos).where(eq(t.tutorKPhotos.learnerId, f.learnerId));
    assert.equal(rows.length, 0, "no photo row");
    assert.equal(await exists(`scratch-pad/${f.tenantId}/${f.learnerId}`), false, "no object under the learner's prefix");
    assert.equal(await auditCount(f.tenantId, "TUTOR_K_PHOTO_CAPTURED"), 0);
  });

  it("limits: size cap, type allowlist (declared and sniffed), unreadable bytes and a step that takes no photo are refused before storage", async () => {
    const f = await family("limits");
    const l = await openDrawLesson(f);
    const s = drawStep(l);
    asLearner(f);
    const previous = process.env.K_PHOTO_MAX_BYTES;
    process.env.K_PHOTO_MAX_BYTES = String(64 * 1024);
    try {
      const big = Buffer.concat([SOI, JFIF, DQT, SOF0, DHT, SOS, Buffer.alloc(70 * 1024, 0x11), EOI]);
      const tooBig = await upload(l, s, big, "image/jpeg");
      assert.equal(tooBig.status, 413);
      assert.deepEqual(tooBig.body, { error: "photo_too_large", maxBytes: 64 * 1024, retryable: false });
    } finally {
      if (previous === undefined) delete process.env.K_PHOTO_MAX_BYTES;
      else process.env.K_PHOTO_MAX_BYTES = previous;
    }
    const gif = await upload(l, s, GIF, "image/png");
    assert.equal(gif.status, 415, "GIF bytes declared as PNG");
    assert.equal(gif.body.error, "photo_type_unsupported");
    const mismatch = await upload(l, s, PNG_WITH_METADATA, "image/jpeg");
    assert.equal(mismatch.status, 415, "PNG bytes declared as JPEG");
    const heic = await upload(l, s, Buffer.from("....ftypheic", "latin1"), "image/heic");
    assert.equal(heic.status, 415, "a type outside the allowlist");
    const truncated = await upload(l, s, JPEG_WITH_METADATA.subarray(0, JPEG_WITH_METADATA.length - 12), "image/jpeg");
    assert.equal(truncated.status, 422);
    assert.equal(truncated.body.error, "photo_unreadable");
    const json = await call("POST", stepUrl(l.sessionId, s.stepId, "photo"), { image: "base64..." });
    assert.equal(json.status, 415, "a JSON body is not a photo");
    const choice = l.steps.find((x) => x.interaction === "multiple_choice" && !x.stepId.startsWith("reteach:"));
    if (choice) {
      const wrongStep = await upload(l, choice, JPEG_WITH_METADATA, "image/jpeg");
      assert.equal(wrongStep.status, 422);
      assert.equal(wrongStep.body.error, "work_modality_unsupported");
    }
    const rows = await db.select().from(t.tutorKPhotos).where(eq(t.tutorKPhotos.learnerId, f.learnerId));
    assert.equal(rows.length, 0);
  });

  it("metadata stripping and storage privacy: only the picture is stored, under the learner's private scratch-pad prefix; no URL, no key, no outbound call", async () => {
    const f = await family("strip");
    const l = await openDrawLesson(f);
    const s = drawStep(l);
    asLearner(f);
    outbound.length = 0;
    const jpeg = await upload(l, s, JPEG_WITH_METADATA, "image/jpeg");
    assert.equal(jpeg.status, 201, JSON.stringify(jpeg.body));
    const png = await upload(l, s, PNG_WITH_METADATA, "image/png");
    assert.equal(png.status, 201, JSON.stringify(png.body));
    assert.deepEqual(outbound, [], "no model, recognizer or third party was called");
    for (const [res, expected, ext, w, h] of [[jpeg, JPEG_STRIPPED, "jpg", 64, 48], [png, PNG_STRIPPED, "png", 32, 16]] as const) {
      const id = res.body.photo.artifactRef.artifactId;
      assert.deepEqual(Object.keys(res.body.photo).sort(), ["artifactRef", "byteSize", "capturedAt", "contentType", "expiresAt", "height", "retentionDays", "width"]);
      assert.doesNotMatch(JSON.stringify(res.body), /scratch-pad|https?:|storage/i, "the reply names no key and no URL");
      assert.equal(res.body.photo.width, w);
      assert.equal(res.body.photo.height, h);
      const row = await photoRow(id);
      assert.equal(row.storageKey, `scratch-pad/${f.tenantId}/${f.learnerId}/k-photo-${id}/photo.${ext}`);
      const stored = await readFile(join(storeDir, row.storageKey));
      assert.ok(stored.equals(expected), "the stored bytes are the picture without its metadata");
      assert.doesNotMatch(stored.toString("latin1"), /GPS|Exif|xmpmeta|ICC_PROFILE|Synthetic Street|tEXt|eXIf|tIME|iTXt/);
      assert.equal(row.sha256, createHash("sha256").update(stored).digest("hex"));
      assert.equal(row.byteSize, stored.length);
      const days = (new Date(row.expiresAt).getTime() - new Date(row.capturedAt).getTime()) / 86_400_000;
      assert.equal(days, 90, "retention is 90 days from capture");
    }
    assert.equal(await auditCount(f.tenantId, "TUTOR_K_PHOTO_CAPTURED"), 2);
    const [audit] = await db.select().from(t.auditEvents).where(and(eq(t.auditEvents.tenantId, f.tenantId), eq(t.auditEvents.eventType, "TUTOR_K_PHOTO_CAPTURED")));
    assert.doesNotMatch(JSON.stringify(audit.details), /scratch-pad|k-photo-|artifactId/, "the audit row carries no key and no artifact id");
  });

  it("a photo is unscored work like a drawing: handed in it is kept with no verdict and review: available; a photo from another step or another learner is refused", async () => {
    const f = await family("handin");
    const l = await openDrawLesson(f);
    const s = drawStep(l);
    const { answer, ref } = await handInPhoto(f, l, s);
    assert.equal(answer.result, "recorded");
    assert.equal(answer.receipt.review, "available");
    assert.equal(answer.receipt.work.countsTowardMastery, false);
    assert.deepEqual(answer.receipt.artifact, { kind: "photo", interpretation: "confirmed" });
    // Another step of the same lesson cannot hand in this photo.
    const summative = drawStep(l, "summative");
    const other = await call("POST", stepUrl(l.sessionId, summative.stepId, "answer"), {
      taskId: summative.taskId, taskVersion: summative.taskVersion, attemptKey: `k-${randomUUID()}`, responseMode: "photo", artifactRef: ref, interpretation: confirmed,
    });
    assert.equal(other.status, 409);
    assert.equal(other.body.error, "work_artifact_step_mismatch");
    // Another learner cannot hand it in at all.
    const g = await family("handin-other");
    const gl = await openDrawLesson(g);
    const gs = drawStep(gl);
    const foreign = await call("POST", stepUrl(gl.sessionId, gs.stepId, "answer"), {
      taskId: gs.taskId, taskVersion: gs.taskVersion, attemptKey: `k-${randomUUID()}`, responseMode: "photo", artifactRef: ref, interpretation: confirmed,
    });
    assert.equal(foreign.status, 403);
    assert.equal(foreign.body.error, "work_artifact_not_authorized");
  });

  it("viewer matrix: guardian and assigned teacher list, open and read; an unrelated adult, platform staff, another tenant, the learner and a service are refused", async () => {
    const f = await family("viewers");
    const l = await openDrawLesson(f);
    const s = drawStep(l);
    const { ref } = await handInPhoto(f, l, s);
    const list = () => call("GET", adultUrl(f, "artifacts"));
    const open = (headers: Record<string, string> = {}) => call("POST", adultUrl(f, "artifacts/open"), { artifactRef: ref }, headers);

    for (const [who, as] of [["guardian", () => asParent(f)], ["assigned teacher", () => asTeacher(f)]] as const) {
      as();
      const r = await list();
      assert.equal(r.status, 200, `${who}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.items.length, 1);
      assert.equal(r.body.items[0].itemType, "k_artifact");
      assert.deepEqual(r.body.items[0].artifactRef, ref);
      assert.equal(r.body.items[0].review, "available");
      assert.equal(r.body.items[0].media.available, true);
      const o = await open();
      assert.equal(o.status, 200, `${who}: ${JSON.stringify(o.body)}`);
      assert.equal(o.body.media.available, true);
      assert.match(o.body.media.read.url, /^\/api\/tutor\/k-lessons\/artifact-reads\/v1\./);
      assert.doesNotMatch(o.body.media.read.url, new RegExp(`${ref.artifactId}|${f.learnerId}|${f.tenantId}`), "the read URL is opaque");
      const read = await call("GET", o.body.media.read.url);
      assert.equal(read.status, 200);
      assert.equal(read.headers["content-type"], "image/jpeg");
      assert.equal(read.headers["cache-control"], "private, no-store");
      assert.ok(Buffer.from(read.raw).equals(JPEG_STRIPPED), `${who} reads the stripped photo`);
    }

    const refused: Array<[string, () => void, Record<string, string>, number]> = [
      ["unrelated adult in the same tenant", () => asUnrelated(f), {}, 403],
      ["platform staff with a support reason", () => asPlatformStaff(), { "x-support-reason": "synthetic support ticket" }, 403],
      ["another tenant's adult", () => asOtherTenant(), {}, 403],
      ["the learner", () => asLearner(f), {}, 403],
      ["a service", () => asService(f), {}, 403],
    ];
    for (const [who, as, headers, status] of refused) {
      as();
      const r = await call("GET", adultUrl(f, "artifacts"), undefined, headers);
      assert.equal(r.status, status, `${who} list: ${JSON.stringify(r.body)}`);
      const o = await open(headers);
      assert.equal(o.status, status, `${who} open`);
      const rv = await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: ref, seen: true }, headers);
      assert.equal(rv.status, status, `${who} review`);
      const p = await call("GET", adultUrl(f, "photos"), undefined, headers);
      assert.equal(p.status, status, `${who} photo list`);
      const d = await call("DELETE", adultUrl(f, `photos/${ref.artifactId}`), undefined, headers);
      assert.equal(d.status, status, `${who} delete`);
    }
    assert.equal((await photoRow(ref.artifactId)).deletedAt, null, "no refused caller deleted anything");
    const reviews = await db.select().from(t.tutorKArtifactReviews).where(eq(t.tutorKArtifactReviews.learnerId, f.learnerId));
    assert.equal(reviews.length, 0, "no refused caller reviewed anything");
  });

  it("the media read is bound to the adult who opened it, expires, and is re-authorized when used", async () => {
    const f = await family("reads");
    const l = await openDrawLesson(f);
    const { ref } = await handInPhoto(f, l, drawStep(l));
    asParent(f);
    const o = await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: ref });
    const url: string = o.body.media.read.url;
    asTeacher(f);
    assert.equal((await call("GET", url)).status, 404, "another reviewer cannot use the guardian's read");
    asUnrelated(f);
    assert.equal((await call("GET", url)).status, 404, "nor can anyone else");
    asParent(f);
    const tampered = url.slice(0, -4) + (url.endsWith("AAAA") ? "BBBB" : "AAAA");
    assert.equal((await call("GET", tampered)).status, 404, "a tampered token reads nothing");
    const { mintKArtifactReadToken, kArtifactReadPath } = await import("../src/lib/k-artifact-review.js");
    const old = mintKArtifactReadToken({ kind: "photo", id: ref.artifactId, actorId: f.parentId }, new Date(Date.now() - 10 * 60_000))!;
    assert.equal((await call("GET", kArtifactReadPath(old.token))).status, 410, "an expired read");
    // The teacher's relationship ends after the open: the read the teacher holds stops working.
    asTeacher(f);
    const teacherOpen = await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: ref });
    await db.update(t.learnerTeachers).set({ status: "REVOKED" } as any).where(eq(t.learnerTeachers.learnerId, f.learnerId));
    assert.equal((await call("GET", teacherOpen.body.media.read.url)).status, 403);
    assert.ok((await auditCount(f.tenantId, "TUTOR_K_ARTIFACT_OPENED")) >= 2);
    assert.equal(await auditCount(f.tenantId, "TUTOR_K_ARTIFACT_READ"), 0, "no successful read happened in this case");
  });

  it("drawings and recordings: an ink item opens to its stored preview (sandboxed SVG); a recording has no audio to play", async () => {
    const f = await family("ink");
    const l = await openDrawLesson(f);
    const s = drawStep(l);
    const { ref } = await handInInk(f, l, s);
    asTeacher(f);
    const o = await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: ref });
    assert.equal(o.status, 200, JSON.stringify(o.body));
    assert.equal(o.body.item.artifactKind, "ink");
    assert.equal(o.body.media.contentType, "image/svg+xml");
    const read = await call("GET", o.body.media.read.url);
    assert.equal(read.status, 200);
    assert.equal(read.headers["content-type"], "image/svg+xml");
    assert.match(String(read.headers["content-security-policy"]), /default-src 'none'.*sandbox/);
    assert.equal(read.headers["x-content-type-options"], "nosniff");
    assert.equal(await auditCount(f.tenantId, "TUTOR_K_ARTIFACT_READ"), 1);
    // A recording: kept and reviewable, but the speech relay keeps no audio, so there is nothing to read.
    const voice = l.steps.find((x) => x.interaction === "voice" && !x.stepId.startsWith("reteach:"));
    assert.ok(voice, "the lesson serves a voice step");
    const attemptId = randomUUID();
    const digest = createHash("sha256").update(attemptId).digest("hex");
    speechAttempts.set(attemptId, { attemptId, binding: { learnerId: f.learnerId, sessionId: l.sessionId, stepId: voice!.stepId }, receipt: { digest } });
    const voiceRef = { kind: "voice", attemptId, digest };
    asLearner(f);
    const said = await call("POST", stepUrl(l.sessionId, voice!.stepId, "answer"), {
      taskId: voice!.taskId, taskVersion: voice!.taskVersion, attemptKey: `k-${randomUUID()}`, responseMode: "voice", artifactRef: voiceRef, interpretation: confirmed,
    });
    assert.equal(said.status, 200, JSON.stringify(said.body));
    assert.equal(said.body.receipt.review, "available");
    asTeacher(f);
    const heard = await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: voiceRef });
    assert.equal(heard.status, 200, JSON.stringify(heard.body));
    assert.deepEqual(heard.body.media, { available: false, reason: "audio_not_retained" });
    assert.equal(heard.body.item.artifactKind, "voice");
    const reviewedVoice = await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: voiceRef, seen: true, note: "Said it clearly." });
    assert.equal(reviewedVoice.status, 200, "a recording is reviewable without media");
    // A drawing that was never handed in is not an item.
    const loose = { kind: "ink", scratchPadSessionId: `pad-${randomUUID()}`, artifactId: `art-${randomUUID()}`, artifactRevision: 1 };
    assert.equal((await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: loose })).status, 404);
    assert.equal((await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: { kind: "ink" } })).status, 400);
  });

  it("review: a note and a seen mark, idempotent and audited, never a score; the learner's receipt moves from available to reviewed and nothing else changes", async () => {
    const f = await family("review");
    const l = await openDrawLesson(f);
    const s = drawStep(l);
    const photo = await handInPhoto(f, l, s);
    const summative = drawStep(l, "summative");
    const ink = await handInInk(f, l, summative);
    asLearner(f);
    const before = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/receipt`);
    const receiptOf = (body: any, stepId: string) => body.work.receipts.find((r: any) => r.work.stepId === stepId);
    assert.equal(receiptOf(before.body, s.stepId).review, "available");

    asParent(f);
    for (const body of [{ seen: true, score: 3 }, { seen: true, criteria: [{ id: "x", score: 1 }] }, { seen: true, decision: "confirm" }]) {
      const r = await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: photo.ref, ...body });
      assert.equal(r.status, 400);
      assert.equal(r.body.error, "review_is_not_a_score");
    }
    assert.equal((await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: photo.ref })).status, 400, "an empty review");
    assert.equal((await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: photo.ref, note: "x".repeat(1001) })).status, 400, "a note over 1000 characters");

    const first = await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: photo.ref, seen: true, note: "Lovely house with a red door." });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.changed, true);
    assert.equal(first.body.receiptReview, "reviewed");
    assert.deepEqual({ ...first.body.review, reviewedAt: undefined }, { reviewerRelationship: "guardian", seen: true, note: "Lovely house with a red door.", revision: 1, reviewedAt: undefined, mine: true });
    const again = await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: photo.ref, seen: true, note: "Lovely house with a red door." });
    assert.equal(again.body.changed, false, "the same review twice is one review");
    assert.equal(await auditCount(f.tenantId, "TUTOR_K_ARTIFACT_REVIEWED"), 1, "a replay writes no audit row");
    const edited = await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: photo.ref, seen: true, note: "Lovely house." });
    assert.equal(edited.body.review.revision, 2);
    assert.equal(await auditCount(f.tenantId, "TUTOR_K_ARTIFACT_REVIEWED"), 2);
    const audits = await db.select().from(t.auditEvents).where(and(eq(t.auditEvents.tenantId, f.tenantId), eq(t.auditEvents.eventType, "TUTOR_K_ARTIFACT_REVIEWED")));
    for (const audit of audits) {
      assert.doesNotMatch(JSON.stringify(audit.details), /Lovely|red door|artifactId|k-photo/, "the audit row carries the note's length, never its words");
      assert.equal((audit.details as any).scored, false);
    }
    assert.deepEqual(audits.map((a: any) => a.details.revision).sort(), [1, 2]);

    // The teacher reviews too: their row is separate, the guardian's is shown to them as not theirs.
    asTeacher(f);
    const teacher = await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: photo.ref, seen: true });
    assert.equal(teacher.body.review.reviewerRelationship, "teacher");
    const listed = await call("GET", adultUrl(f, "artifacts?state=reviewed"));
    assert.equal(listed.body.items.length, 1);
    assert.deepEqual(listed.body.items[0].reviews.map((r: any) => [r.reviewerRelationship, r.mine]).sort(), [["guardian", false], ["teacher", true]]);
    const pending = await call("GET", adultUrl(f, "artifacts?state=available"));
    assert.deepEqual(pending.body.items.map((i: any) => i.artifactKind), ["ink"], "the drawing is still waiting");

    // The learner's receipt: reviewed, and otherwise exactly what it was.
    asLearner(f);
    const afterRead = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/receipt`);
    const was = receiptOf(before.body, s.stepId);
    const now = receiptOf(afterRead.body, s.stepId);
    assert.equal(now.review, "reviewed");
    assert.deepEqual({ ...now, review: was.review }, was, "only the review state changed");
    assert.equal(now.work.countsTowardMastery, false);
    assert.equal(receiptOf(afterRead.body, summative.stepId).review, "available", "the unreviewed drawing still reads available");
    const resumed = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/steps`);
    assert.equal(resumed.body.work.receipts[s.stepId].review, "reviewed");
    assert.ok(ink.ref);
    // Nothing a review did reached mastery or an outcome.
    const mastery = await db.select().from(t.adaptiveMasteryEvidence).where(eq(t.adaptiveMasteryEvidence.learnerId, f.learnerId));
    assert.equal(mastery.length, 0);
    const outcomes = await db.select().from(t.tutorOutcomeRecords).where(eq(t.tutorOutcomeRecords.learnerId, f.learnerId));
    assert.equal(outcomes.length, 0);
  });

  it("retention: the sweep deletes a photo past its retention period, the bytes go, and the photo can no longer be read or handed in", async () => {
    const f = await family("retention");
    const l = await openDrawLesson(f);
    const s = drawStep(l);
    asLearner(f);
    const up = await upload(l, s, JPEG_WITH_METADATA, "image/jpeg");
    const id = up.body.photo.artifactRef.artifactId;
    const keep = await upload(l, s, PNG_WITH_METADATA, "image/png");
    const key = (await photoRow(id)).storageKey;
    assert.equal(await exists(key), true);
    await db.update(t.tutorKPhotos).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(t.tutorKPhotos.id, id));
    // Expiry is enforced on read before the sweep reaches it.
    asParent(f);
    const early = await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: up.body.photo.artifactRef });
    assert.deepEqual(early.body.media, { available: false, reason: "photo_expired" });
    const { runKPhotoRetentionSweep } = await import("../src/lib/k-photo-retention.js");
    const stats = await runKPhotoRetentionSweep(db, store);
    assert.ok(stats.expired >= 1 && stats.deleted >= 1, JSON.stringify(stats));
    const row = await photoRow(id);
    assert.equal(row.deletedReason, "retention");
    assert.equal(row.storageKey, null);
    assert.equal(await exists(key), false, "the object is gone");
    const queued = await db.select().from(t.tutorKPhotoObjectDeletions).where(eq(t.tutorKPhotoObjectDeletions.storageKey, key));
    assert.equal(queued.length, 0, "the queue row is removed once the object is confirmed gone");
    assert.equal(await exists((await photoRow(keep.body.photo.artifactRef.artifactId)).storageKey), true, "a photo inside its period is kept");
    asLearner(f);
    const late = await call("POST", stepUrl(l.sessionId, s.stepId, "answer"), {
      taskId: s.taskId, taskVersion: s.taskVersion, attemptKey: `k-${randomUUID()}`, responseMode: "photo", artifactRef: up.body.photo.artifactRef, interpretation: confirmed,
    });
    assert.equal(late.status, 403);
    assert.equal(late.body.error, "work_artifact_not_authorized");
    asParent(f);
    const photos = await call("GET", adultUrl(f, "photos"));
    assert.equal(photos.body.photos.find((p: any) => p.artifactRef.artifactId === id).state, "expired");
  });

  it("guardian delete: only a guardian, at once and idempotent, audited; the teacher cannot; the item then opens to nothing", async () => {
    const f = await family("delete");
    const l = await openDrawLesson(f);
    const { ref } = await handInPhoto(f, l, drawStep(l));
    const key = (await photoRow(ref.artifactId)).storageKey;
    asTeacher(f);
    const teacher = await call("DELETE", adultUrl(f, `photos/${ref.artifactId}`));
    assert.equal(teacher.status, 403);
    assert.equal(teacher.body.code, "guardian_only");
    asParent(f);
    const listed = await call("GET", adultUrl(f, "photos"));
    assert.equal(listed.body.canDelete, true);
    assert.equal(listed.body.photos[0].handedIn, true);
    const d = await call("DELETE", adultUrl(f, `photos/${ref.artifactId}`));
    assert.equal(d.status, 200, JSON.stringify(d.body));
    assert.equal(d.body.deleted, true);
    assert.equal(d.body.replayed, false);
    assert.equal(d.body.objectDeleted, true);
    assert.equal(await exists(key), false);
    const row = await photoRow(ref.artifactId);
    assert.equal(row.deletedReason, "guardian_deleted");
    assert.equal(row.deletedByRole, "guardian");
    const replay = await call("DELETE", adultUrl(f, `photos/${ref.artifactId}`));
    assert.equal(replay.body.replayed, true);
    assert.equal(await auditCount(f.tenantId, "TUTOR_K_PHOTO_DELETED"), 1);
    assert.equal((await call("DELETE", adultUrl(f, `photos/${randomUUID()}`))).status, 404);
    const o = await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: ref });
    assert.deepEqual(o.body.media, { available: false, reason: "photo_deleted" });
    assert.equal(o.body.item.review, "available", "the handed-in item stays reviewable, without its picture");
  });

  it("erasure: a queued erasure deletion removes the object through the photo sweep (the learning-svc erase queues it; see its own suite)", async () => {
    const f = await family("erasure");
    const l = await openDrawLesson(f);
    asLearner(f);
    const up = await upload(l, drawStep(l), JPEG_WITH_METADATA, "image/jpeg");
    const key = (await photoRow(up.body.photo.artifactRef.artifactId)).storageKey;
    // What learning-svc's governance erase does in its transaction: queue the key, delete the row.
    await db.insert(t.tutorKPhotoObjectDeletions).values({ tenantId: f.tenantId, storageKey: key, reason: "erasure" });
    await db.delete(t.tutorKPhotos).where(eq(t.tutorKPhotos.learnerId, f.learnerId));
    const { runKPhotoRetentionSweep } = await import("../src/lib/k-photo-retention.js");
    await runKPhotoRetentionSweep(db, store);
    assert.equal(await exists(key), false);
    assert.equal((await db.select().from(t.tutorKPhotoObjectDeletions).where(eq(t.tutorKPhotoObjectDeletions.storageKey, key))).length, 0);
  });

  it("discovery hold: capture, list, open, review and read are held for a learner in discovery; the photo list and a guardian's delete are not", async () => {
    const f = await family("hold");
    const l = await openDrawLesson(f);
    const s = drawStep(l);
    const { ref } = await handInPhoto(f, l, s);
    asParent(f);
    const opened = await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: ref });
    await manageDiscovery(db, f.tenantId, f.learnerId);
    asLearner(f);
    const capture = await upload(l, s, JPEG_WITH_METADATA, "image/jpeg");
    assert.equal(capture.status, 409);
    assert.deepEqual(capture.body, HELD);
    asParent(f);
    for (const [label, r] of [
      ["list", await call("GET", adultUrl(f, "artifacts"))],
      ["open", await call("POST", adultUrl(f, "artifacts/open"), { artifactRef: ref })],
      ["review", await call("PUT", adultUrl(f, "artifacts/review"), { artifactRef: ref, seen: true })],
      ["read", await call("GET", opened.body.media.read.url)],
    ] as const) {
      assert.equal(r.status, 409, label);
      assert.deepEqual(r.body, HELD, label);
    }
    assert.equal((await call("GET", adultUrl(f, "photos"))).status, 200, "the photo list stays open");
    const d = await call("DELETE", adultUrl(f, `photos/${ref.artifactId}`));
    assert.equal(d.status, 200, "a guardian can always delete");
    const rows = await db.select().from(t.tutorKPhotos).where(eq(t.tutorKPhotos.learnerId, f.learnerId));
    assert.equal(rows.length, 1, "the held capture stored nothing");
  });

  it("migration 0449: the down file drops exactly the three tables and the forward file restores them with their erasure fences (rolled back)", async () => {
    const { sql } = await import("drizzle-orm");
    const here = dirname(new URL(import.meta.url).pathname);
    const drizzleDir = join(here, "..", "..", "..", "packages", "db", "drizzle");
    const up = await readFile(join(drizzleDir, "0449_k_artifact_review_photos.sql"), "utf8");
    const down = await readFile(join(drizzleDir, "down", "0449_k_artifact_review_photos.down.sql"), "utf8");
    const tables = ["tutor_k_artifact_reviews", "tutor_k_photo_object_deletions", "tutor_k_photos"];
    const present = async (tx: any) =>
      ((await tx.execute(sql`SELECT relname FROM pg_class WHERE relkind = 'r' AND relname IN ('tutor_k_artifact_reviews', 'tutor_k_photo_object_deletions', 'tutor_k_photos') ORDER BY relname`)) as Array<{ relname: string }>).map((r) => r.relname);
    const fenced = async (tx: any) =>
      ((await tx.execute(sql`SELECT c.relname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid WHERE g.tgname = 'aivo_privacy_erasure_fence' AND c.relname IN ('tutor_k_artifact_reviews', 'tutor_k_photos') ORDER BY c.relname`)) as Array<{ relname: string }>).map((r) => r.relname);
    const rolledBack = new Error("rollback");
    await assert.rejects(
      db.transaction(async (tx: any) => {
        assert.deepEqual(await present(tx), tables);
        await tx.execute(sql.raw(down));
        assert.deepEqual(await present(tx), []);
        await tx.execute(sql.raw(up.replace(/-->\s*statement-breakpoint/g, "")));
        assert.deepEqual(await present(tx), tables);
        assert.deepEqual(await fenced(tx), ["tutor_k_artifact_reviews", "tutor_k_photos"]);
        await tx.execute(sql.raw(up.replace(/-->\s*statement-breakpoint/g, "")));
        assert.deepEqual(await present(tx), tables, "the forward file is idempotent");
        throw rolledBack;
      }),
      (err) => err === rolledBack,
    );
  });

  it("storage: the scratch-pad store refuses traversal and foreign content types, and a delete of a missing object is not an error", async () => {
    await assert.rejects(store.put("scratch-pad/../../etc/x/y", Buffer.from("x"), "image/jpeg"), /invalid_storage_key/);
    await assert.rejects(store.put("scratch-pad/a/b/c/d.svg", Buffer.from("x"), "image/svg+xml"), /unsupported_content_type/);
    assert.equal(await store.get("../outside"), null);
    await store.delete("scratch-pad/a/b/c/missing.jpg");
  });
  it("production read key: with no K_ARTIFACT_READ_KEY, replicas share one stored key, so a read minted on one opens on another", async () => {
    const prod = { NODE_ENV: "production" } as Record<string, string | undefined>;
    resetKArtifactReadKeyForTests();
    assert.equal(kArtifactReadKey(prod), null, "no key before the shared key loads");
    assert.equal(await primeKArtifactReadKey(db), true);
    const firstKey = kArtifactReadKey(prod);
    assert.ok(firstKey && firstKey.length === 32);
    const claims = { kind: "photo" as const, id: randomUUID(), actorId: randomUUID() };
    const minted = mintKArtifactReadToken(claims, new Date(), prod);
    assert.ok(minted);
    // A second replica starts cold and loads the same stored key.
    resetKArtifactReadKeyForTests();
    assert.equal(await primeKArtifactReadKey(db), true);
    assert.deepEqual(kArtifactReadKey(prod), firstKey);
    const opened = openKArtifactReadToken(minted!.token, new Date(), prod);
    assert.equal(opened.ok, true);
    // Exactly one stored row, 32 random bytes, never the derived key itself.
    const rows = (await db.execute(sql`SELECT key_bytes FROM tutor_service_keys WHERE purpose = ${K_ARTIFACT_READ_KEY_PURPOSE}`)) as any;
    const list = Array.isArray(rows) ? rows : rows.rows;
    assert.equal(list.length, 1);
    assert.equal(Buffer.from(list[0].key_bytes).length, 32);
    assert.notDeepEqual(Buffer.from(list[0].key_bytes), firstKey);
    // An explicit K_ARTIFACT_READ_KEY still takes precedence.
    const explicit = kArtifactReadKey({ ...prod, K_ARTIFACT_READ_KEY: "x".repeat(40) });
    assert.notDeepEqual(explicit, firstKey);
    resetKArtifactReadKeyForTests();
  });
});
