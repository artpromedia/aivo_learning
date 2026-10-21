/**
 * N2 homework capture policy: `GET /api/family/learner/capture-policy` with
 * `context=homework` (a learner's open homework session, one problem) and
 * `context=homework_intake` (before any session exists).
 *
 * Locks: the same organization flag and purpose consent as a lesson; a homework
 * session that is another learner's, ended or unknown is indistinguishable
 * (`capture_turn_inactive`); partial or mixed context never downgrades; the
 * response language comes from the learner's canonical language settings and
 * fails closed when they cannot be read; lesson and legacy replies are unchanged.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as s from "@aivo/db";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { readSpeechCapturePolicy } from "../src/services/speech-capture-policy.js";
import { learnerCapturePolicySchema } from "../src/routes/next-stage-schemas.js";

const skip = dbSuiteSkip();
const FLAG = "AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE";

async function roundTrip(payload: unknown) {
  const Fastify = (await import("fastify")).default;
  const app = Fastify({ logger: false });
  try {
    app.get("/read", { schema: learnerCapturePolicySchema }, async () => payload);
    const result = await app.inject("/read");
    assert.equal(result.statusCode, 200, result.body);
    assert.deepEqual(result.json(), JSON.parse(JSON.stringify(payload)));
  } finally {
    await app.close();
  }
}

async function seedLearner(db: any, tenantId: string) {
  const [user] = await db
    .insert(s.users)
    .values({ tenantId, name: "Synthetic", role: "LEARNER", email: `${randomUUID()}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(s.learners)
    .values({ tenantId, userId: user.id, parentId: user.id, name: "Synthetic" } as any)
    .returning();
  return learner;
}

async function seedHomework(db: any, learnerId: string, problems: number) {
  const [assignment] = await db
    .insert(s.homeworkAssignments)
    .values({
      learnerId,
      subject: "math",
      homeworkMode: "STANDARD",
      status: "READY",
      adaptedProblems: Array.from({ length: problems }, (_, i) => ({ problem_number: i + 1, adapted: `Problem ${i + 1}` })),
    } as any)
    .returning();
  const [session] = await db
    .insert(s.homeworkSessions)
    .values({ homeworkAssignmentId: assignment.id, learnerId } as any)
    .returning();
  return session;
}

async function grantConsent(db: any, tenantId: string, learnerId: string, extra: Record<string, unknown> = {}) {
  const [consent] = await db
    .insert(s.consents)
    .values({ tenantId, subjectId: learnerId, consentType: "speech_capture", granted: true, ...extra } as any)
    .returning();
  return consent;
}

async function withFixture(fn: (f: { db: any; tenant: any; learner: any; other: any }) => Promise<void>) {
  const db = s.createDb(process.env.DATABASE_URL!);
  const previous = process.env[FLAG];
  process.env[FLAG] = "true";
  try {
    const [tenant] = await db
      .insert(s.tenants)
      .values({ name: "N2 homework synthetic", type: "B2C_FAMILY" } as any)
      .returning();
    const learner = await seedLearner(db, tenant.id);
    const other = await seedLearner(db, tenant.id);
    await fn({ db, tenant, learner, other });
  } finally {
    if (previous === undefined) delete process.env[FLAG];
    else process.env[FLAG] = previous;
    await (db as any).$client?.end?.();
  }
}

/** The real database, except that reading `language_profiles` fails. */
function languageStoreUnreadable(db: any) {
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop !== "select") return Reflect.get(target, prop, receiver);
      return (...args: unknown[]) => {
        const builder = target.select(...args);
        return new Proxy(builder, {
          get(b, p) {
            if (p === "from")
              return (table: unknown) => {
                if (table === s.languageProfiles) throw new Error("language store unreadable");
                return b.from(table);
              };
            const value = Reflect.get(b, p);
            return typeof value === "function" ? value.bind(b) : value;
          },
        });
      };
    },
  });
}

test("homework: the learner's open session and an existing problem allow capture in the learner's instruction language", { skip }, async () => {
  await withFixture(async ({ db, tenant, learner }) => {
    const session = await seedHomework(db, learner.id, 3);
    await grantConsent(db, tenant.id, learner.id);
    const input = { context: "homework", homeworkSessionId: session.id, problemIndex: 2 };

    // No language settings at all: the resolver's default, exactly as a lesson serves.
    const permitted = await readSpeechCapturePolicy(db, learner.id, input);
    assert.deepEqual(permitted, {
      version: "speech-capture/v1",
      allowed: true,
      reason: "permitted",
      learnerId: learner.id,
      tenantId: tenant.id,
      responseLanguage: "en",
      context: "homework",
      homeworkSessionId: session.id,
      problemIndex: 2,
    });
    await roundTrip(permitted);

    // The learner's own instructional axis wins.
    await db.insert(s.languageProfiles).values({
      learnerId: learner.id,
      primaryLanguage: "es",
      preferredInstructionLanguage: "es",
    } as any);
    assert.equal((await readSpeechCapturePolicy(db, learner.id, input)).responseLanguage, "es");

    // The organization allow list still narrows it.
    await db.insert(s.organizationLanguagePolicies).values({
      organizationId: tenant.id,
      defaultLocale: "fr",
      allowedLocales: ["fr"],
      fallbackLocale: "fr",
    } as any);
    assert.equal((await readSpeechCapturePolicy(db, learner.id, input)).responseLanguage, "fr");
  });
});

test("homework: another learner's, ended, unknown or out-of-range all read capture_turn_inactive", { skip }, async () => {
  await withFixture(async ({ db, tenant, learner, other }) => {
    const mine = await seedHomework(db, learner.id, 2);
    const theirs = await seedHomework(db, other.id, 2);
    await grantConsent(db, tenant.id, learner.id);
    const reason = async (input: Record<string, unknown>) => {
      const policy = await readSpeechCapturePolicy(db, learner.id, { context: "homework", ...input } as any);
      assert.equal(policy.allowed, false);
      assert.equal(policy.responseLanguage, null);
      return policy.reason;
    };

    assert.equal(await reason({ homeworkSessionId: theirs.id, problemIndex: 0 }), "capture_turn_inactive");
    assert.equal(await reason({ homeworkSessionId: randomUUID(), problemIndex: 0 }), "capture_turn_inactive");
    assert.equal(await reason({ homeworkSessionId: mine.id, problemIndex: 2 }), "capture_turn_inactive");
    assert.equal((await readSpeechCapturePolicy(db, learner.id, { context: "homework", homeworkSessionId: mine.id, problemIndex: 1 })).allowed, true);

    await db.update(s.homeworkSessions).set({ endedAt: new Date() }).where(eq(s.homeworkSessions.id, mine.id));
    const ended = await readSpeechCapturePolicy(db, learner.id, { context: "homework", homeworkSessionId: mine.id, problemIndex: 1 });
    assert.deepEqual(ended, {
      version: "speech-capture/v1",
      allowed: false,
      reason: "capture_turn_inactive",
      learnerId: learner.id,
      tenantId: tenant.id,
      responseLanguage: null,
      context: "homework",
    });
    await roundTrip(ended);
  });
});

test("homework and intake: organization flag and purpose consent gate both, consent rechecked every call", { skip }, async () => {
  await withFixture(async ({ db, tenant, learner }) => {
    const session = await seedHomework(db, learner.id, 1);
    const homework = { context: "homework", homeworkSessionId: session.id, problemIndex: 0 };
    const intake = { context: "homework_intake" };

    assert.equal((await readSpeechCapturePolicy(db, learner.id, homework)).reason, "purpose_consent_required");
    assert.equal((await readSpeechCapturePolicy(db, learner.id, intake)).reason, "purpose_consent_required");

    const consent = await grantConsent(db, tenant.id, learner.id);
    const intakeAllowed = await readSpeechCapturePolicy(db, learner.id, intake);
    assert.deepEqual(intakeAllowed, {
      version: "speech-capture/v1",
      allowed: true,
      reason: "permitted",
      learnerId: learner.id,
      tenantId: tenant.id,
      responseLanguage: "en",
      context: "homework_intake",
    });
    await roundTrip(intakeAllowed);
    assert.equal((await readSpeechCapturePolicy(db, learner.id, homework)).allowed, true);

    process.env[FLAG] = "false";
    assert.equal((await readSpeechCapturePolicy(db, learner.id, homework)).reason, "organization_disabled");
    assert.equal((await readSpeechCapturePolicy(db, learner.id, intake)).reason, "organization_disabled");
    process.env[FLAG] = "true";

    await db.update(s.consents).set({ revokedAt: new Date() }).where(eq(s.consents.id, consent.id));
    assert.equal((await readSpeechCapturePolicy(db, learner.id, homework)).reason, "purpose_consent_required");
    assert.equal((await readSpeechCapturePolicy(db, learner.id, intake)).reason, "purpose_consent_required");

    // A newer grant whose window has closed is not current consent either.
    await grantConsent(db, tenant.id, learner.id, { effectiveUntil: new Date(Date.now() - 60_000) });
    assert.equal((await readSpeechCapturePolicy(db, learner.id, intake)).reason, "purpose_consent_required");
  });
});

test("partial or mixed context never downgrades, in any direction", { skip }, async () => {
  await withFixture(async ({ db, tenant, learner }) => {
    const session = await seedHomework(db, learner.id, 2);
    await grantConsent(db, tenant.id, learner.id);
    const reason = async (input: Record<string, unknown>) =>
      (await readSpeechCapturePolicy(db, learner.id, input as any)).reason;

    // context=homework needs both fields, a real uuid and a non-negative integer.
    assert.equal(await reason({ context: "homework", homeworkSessionId: session.id }), "session_context_required");
    assert.equal(await reason({ context: "homework", problemIndex: 0 }), "session_context_required");
    assert.equal(await reason({ context: "homework", homeworkSessionId: "not-a-uuid", problemIndex: 0 }), "session_context_required");
    assert.equal(await reason({ context: "homework", homeworkSessionId: session.id, problemIndex: -1 }), "session_context_required");
    assert.equal(await reason({ context: "homework", homeworkSessionId: session.id, problemIndex: "1.5" }), "session_context_required");
    // Lesson fields never ride on a homework check.
    assert.equal(await reason({ context: "homework", homeworkSessionId: session.id, problemIndex: 0, sessionId: randomUUID(), turnId: "t" }), "session_context_required");
    assert.equal(await reason({ context: "homework", homeworkSessionId: session.id, problemIndex: 0, legacy: "true" }), "session_context_required");
    // Intake carries no session at all.
    assert.equal(await reason({ context: "homework_intake", homeworkSessionId: session.id }), "session_context_required");
    assert.equal(await reason({ context: "homework_intake", problemIndex: 0 }), "session_context_required");
    assert.equal(await reason({ context: "homework_intake", legacy: "true" }), "session_context_required");
    // A lesson (or legacy) check carrying homework fields is refused, not answered without them.
    assert.equal(await reason({ legacy: "true", homeworkSessionId: session.id, problemIndex: 0 }), "session_context_required");
    assert.equal(await reason({ context: "lesson", legacy: "true", problemIndex: 0 }), "session_context_required");
    assert.equal(await reason({ context: "unknown" }), "session_context_required");
  });
});

test("an unreadable language store fails closed with response_language_unavailable", { skip }, async () => {
  await withFixture(async ({ db, tenant, learner }) => {
    const session = await seedHomework(db, learner.id, 1);
    await grantConsent(db, tenant.id, learner.id);
    const broken = languageStoreUnreadable(db);
    for (const input of [{ context: "homework", homeworkSessionId: session.id, problemIndex: 0 }, { context: "homework_intake" }]) {
      const policy = await readSpeechCapturePolicy(broken, learner.id, input);
      assert.equal(policy.allowed, false);
      assert.equal(policy.reason, "response_language_unavailable");
      assert.equal(policy.responseLanguage, null);
    }
  });
});

test("lesson and legacy replies are unchanged: same shape, no context field", { skip }, async () => {
  await withFixture(async ({ db, tenant, learner }) => {
    await grantConsent(db, tenant.id, learner.id);
    for (const context of [undefined, "lesson"]) {
      const legacy = await readSpeechCapturePolicy(db, learner.id, { context, legacy: "true" });
      assert.deepEqual(legacy, {
        version: "speech-capture/legacy-v1",
        allowed: true,
        reason: "legacy_client_compatibility",
        learnerId: learner.id,
        tenantId: tenant.id,
        responseLanguage: null,
      });
      const missing = await readSpeechCapturePolicy(db, learner.id, { context });
      assert.deepEqual(missing, {
        version: "speech-capture/v1",
        allowed: false,
        reason: "session_context_required",
        learnerId: learner.id,
        tenantId: tenant.id,
        responseLanguage: null,
      });
    }
  });
});

test("the querystring contract: context defaults to lesson, problemIndex is a non-negative integer", async () => {
  const Fastify = (await import("fastify")).default;
  const app = Fastify({ logger: false });
  try {
    app.get("/q", { schema: { querystring: learnerCapturePolicySchema.querystring } }, async (request) => request.query);
    const id = randomUUID();
    const homework = await app.inject(`/q?context=homework&homeworkSessionId=${id}&problemIndex=2`);
    assert.equal(homework.statusCode, 200, homework.body);
    assert.deepEqual(homework.json(), { context: "homework", homeworkSessionId: id, problemIndex: 2 });
    const lesson = await app.inject("/q?sessionId=s&turnId=t");
    assert.deepEqual(lesson.json(), { context: "lesson", sessionId: "s", turnId: "t" });
    assert.equal((await app.inject("/q?context=homework_intake")).statusCode, 200);
    assert.equal((await app.inject("/q?context=voice")).statusCode, 400);
    assert.equal((await app.inject(`/q?context=homework&homeworkSessionId=${id}&problemIndex=-1`)).statusCode, 400);
    assert.equal((await app.inject(`/q?context=homework&homeworkSessionId=${id}&problemIndex=1.5`)).statusCode, 400);
  } finally {
    await app.close();
  }
});
