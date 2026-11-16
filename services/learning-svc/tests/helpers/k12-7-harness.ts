/**
 * K12-7 acceptance harness — the shared boot / seed / drive / receipt helpers
 * for the `k12-7-*.test.ts` suites. Same pattern as the neighbouring
 * real-Postgres integration suites (adaptive-teaching-prepare, a06, b11):
 * the REAL Fastify app from `buildApp()`, driven through `app.inject`, against
 * the database in DATABASE_URL. Synthetic identities only.
 *
 * Receipts: a test may hand its observed JSON to `writeReceipt(caseName, …)`.
 * Nothing is written unless `K12_7_WRITE_RECEIPTS=1` — the default test run
 * leaves the tree untouched. Every receipt is labelled
 * `evidenceClass: "ci-local-synthetic"`: a functional assertion over
 * synthetic rows, never a learner outcome.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";

export interface Harness {
  app: any;
  db: any;
  dbm: any;
  orm: any;
  close: () => Promise<void>;
}

export interface Family {
  tenantId: string;
  learnerId: string;
  parentId: string;
  childUserId: string;
  parentToken: string;
  learnerToken: string;
  grade: string;
}

export async function bootHarness(): Promise<Harness> {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbm = await import("@aivo/db");
  const orm = await import("drizzle-orm");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../../src/index.js");
  const app = await buildApp();
  await app.ready();
  return {
    app,
    db,
    dbm,
    orm,
    close: async () => {
      await app?.close?.();
      await dbm.closeDb(db);
    },
  };
}

export interface SeedOptions {
  grade?: string;
  /** `curriculum_alignment.delivery_level` (defaults to the grade). */
  deliveryLevel?: string;
  /** Extra / overriding alignment keys (delivery_levels, delivery_levels_status, …). */
  alignment?: Record<string, unknown>;
  functioningLevel?: string;
  activeAccommodations?: string[];
  label?: string;
  /** Skip the brain row (a learner with no approved teach gate). */
  noBrain?: boolean;
}

export async function seedFamily(h: Harness, opts: SeedOptions = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = h.dbm;
  const grade = opts.grade ?? "3";
  const label = opts.label ?? "k127";
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const alignment = { grade_band: grade, delivery_level: opts.deliveryLevel ?? grade, ...(opts.alignment ?? {}) };
  const [t] = await h.db.insert(tenants).values({ name: `${label}-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await h.db
    .insert(users)
    .values({ tenantId: t.id, name: "Synthetic Parent", email: `${label}-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await h.db
    .insert(users)
    .values({ tenantId: t.id, name: "Synthetic Learner", email: `${label}-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await h.db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: grade, curriculumAlignment: alignment } as any)
    .returning();
  if (!opts.noBrain) {
    await h.db.insert(brainStates).values({
      tenantId: t.id,
      learnerId: learner.id,
      masteryLevels: {},
      functioningLevelProfile: { level: opts.functioningLevel ?? "STANDARD" },
      activeAccommodations: opts.activeAccommodations ?? [],
      curriculumAlignment: alignment,
      approvalStatus: "approved",
      version: 1,
    } as any);
  }
  await h.db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await h.db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
  } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentId: parent.id,
    childUserId: child.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER", learnerId: learner.id }),
    grade,
  };
}

export interface CallResult {
  status: number;
  body: any;
  raw: string;
}

export async function call(
  h: Harness,
  token: string,
  method: string,
  url: string,
  payload?: unknown,
  headers: Record<string, string> = {},
): Promise<CallResult> {
  const res = await h.app.inject({ method, url, headers: { authorization: `Bearer ${token}`, ...headers }, payload });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body, raw: String(res.body) };
}

export const PREPARE = "/api/learning/lesson-shell/prepare";

export function prepare(h: Harness, fam: Family, body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return call(h, fam.parentToken, "POST", PREPARE, { learnerId: fam.learnerId, ...body }, headers);
}

/** The `/tutors?learnerId=` readiness projection for one tutor. */
export async function readiness(
  h: Harness,
  fam: Family,
  tutorSlug: string,
  clientCapabilities?: Record<string, unknown>,
): Promise<any> {
  const qs = clientCapabilities
    ? `&clientCapabilities=${encodeURIComponent(JSON.stringify(clientCapabilities))}`
    : "";
  const r = await call(h, fam.parentToken, "GET", `/api/learning/lesson-shell/tutors?learnerId=${fam.learnerId}${qs}`);
  assert.equal(r.status, 200, r.raw.slice(0, 300));
  return r.body.readiness[tutorSlug];
}

export async function sessionRow(h: Harness, sessionId: string): Promise<any> {
  const [row] = await h.db.select().from(h.dbm.lessonSessions).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
  return row;
}

export async function storedShell(h: Harness, sessionId: string): Promise<any> {
  return ((await sessionRow(h, sessionId)).sessionData as any).lessonShell;
}

export async function planRow(h: Harness, sessionId: string): Promise<any> {
  const [row] = await h.db
    .select()
    .from(h.dbm.adaptiveLessonPlans)
    .where(h.orm.eq(h.dbm.adaptiveLessonPlans.lessonSessionId, sessionId));
  return row ?? null;
}

export async function decisionRow(h: Harness, sessionId: string): Promise<any> {
  const [row] = await h.db
    .select()
    .from(h.dbm.adaptiveNextActionDecisions)
    .where(h.orm.eq(h.dbm.adaptiveNextActionDecisions.lessonSessionId, sessionId));
  return row ?? null;
}

export async function frontierRows(h: Harness, learnerId: string): Promise<any[]> {
  return h.db
    .select()
    .from(h.dbm.learnerPrerequisiteFrontiers)
    .where(h.orm.eq(h.dbm.learnerPrerequisiteFrontiers.learnerId, learnerId));
}

export async function sessionCount(h: Harness, learnerId: string): Promise<number> {
  const rows = await h.db
    .select({ id: h.dbm.lessonSessions.id })
    .from(h.dbm.lessonSessions)
    .where(h.orm.eq(h.dbm.lessonSessions.learnerId, learnerId));
  return rows.length;
}

export async function shellEvents(h: Harness, sessionId: string): Promise<any[]> {
  return h.db
    .select()
    .from(h.dbm.lessonShellEvents)
    .where(h.orm.eq(h.dbm.lessonShellEvents.lessonSessionId, sessionId))
    .orderBy(h.dbm.lessonShellEvents.createdAt);
}

export async function outboxRows(h: Harness, sessionId: string): Promise<any[]> {
  return h.db
    .select()
    .from(h.dbm.adaptiveEventOutbox)
    .where(
      h.orm.and(
        h.orm.eq(h.dbm.adaptiveEventOutbox.aggregateId, sessionId),
        h.orm.eq(h.dbm.adaptiveEventOutbox.sourceService, "learning-svc"),
      ),
    );
}

export interface AnswerObservation {
  stepId: string;
  stage: string;
  kind: string;
  isCheck: boolean;
  objectiveRole: string | null;
  constructId: string | null;
  result: string;
  practice: string | null;
  masteryDelta: number;
}

export async function answerStep(
  h: Harness,
  fam: Family,
  sessionId: string,
  step: Step,
  response: unknown,
  extra: Record<string, unknown> = {},
): Promise<CallResult> {
  return call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response,
    hintsUsed: 0,
    inputMode: "tap",
    clientEventId: `k127-${step.id.replace(/[^A-Za-z0-9]/g, "-")}-${Math.random().toString(16).slice(2, 10)}`,
    ...extra,
  });
}

/** A response the server's own key marks wrong (the first non-keyed choice). */
export function wrongAnswerFor(step: Step): unknown {
  const choices = (step as any).choices as Array<{ correct?: boolean }> | undefined;
  if (!choices?.length) return "definitely-not-the-answer";
  return { choiceIndex: choices.findIndex((c) => !c.correct) };
}

/** A TEACHER user with an ACCEPTED link to the learner (assignment create requires a real roster link). */
export async function seedTeacher(h: Harness, fam: Family): Promise<{ teacherId: string; teacherToken: string }> {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const email = `k127-t-${stamp}@test.local`;
  const [teacher] = await h.db
    .insert(h.dbm.users)
    .values({ tenantId: fam.tenantId, name: "Synthetic Teacher", email, role: "TEACHER" } as any)
    .returning();
  await h.db.insert(h.dbm.learnerTeachers).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    teacherEmail: email,
    teacherUserId: teacher.id,
    invitedBy: fam.parentId,
    status: "ACCEPTED",
  } as any);
  return { teacherId: teacher.id, teacherToken: await signJWT({ sub: teacher.id, tenantId: fam.tenantId, role: "TEACHER" }) };
}

/**
 * Answer the CURRENT step with the server's own key until the lesson's cursor
 * reaches `untilStepId` (exclusive) or the script ends. Returns one observation
 * per answered step — result, practice label and the step's role.
 */
export async function runCorrect(
  h: Harness,
  fam: Family,
  sessionId: string,
  untilStepId?: string,
): Promise<AnswerObservation[]> {
  const seen: AnswerObservation[] = [];
  for (let guard = 0; guard < 80; guard++) {
    const shell = await storedShell(h, sessionId);
    const cur: Step | undefined = shell.lesson.steps[shell.state.stepIndex];
    if (!cur || shell.state.completedAt) return seen;
    if (untilStepId && cur.id === untilStepId) return seen;
    const r = await answerStep(h, fam, sessionId, cur, correctAnswerFor(cur));
    assert.equal(r.status, 200, `answer ${cur.id}: ${r.raw.slice(0, 300)}`);
    seen.push({
      stepId: cur.id,
      stage: cur.stage,
      kind: cur.kind,
      isCheck: (cur as any).isCheck === true,
      objectiveRole: (cur as any).objectiveRole ?? null,
      constructId: (cur as any).constructId ?? null,
      result: r.body.result,
      practice: r.body.practice ?? null,
      masteryDelta: r.body.masteryDelta ?? 0,
    });
    if (r.body.completed) return seen;
  }
  assert.fail(`lesson ${sessionId} did not finish within the guard (until ${untilStepId ?? "end"})`);
}

export function complete(h: Harness, fam: Family, sessionId: string, headers: Record<string, string> = {}) {
  return call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {}, headers);
}

/** A COMPLETED lesson_sessions row carrying durable per-skill evidence (`masteryAfter`). */
export async function seedCompletedEvidence(
  h: Harness,
  fam: Family,
  args: { tutorSku: string; subject: string; masteryAfter: Record<string, number>; daysAgo: number },
): Promise<string> {
  const at = new Date(Date.now() - args.daysAgo * 864e5);
  const [row] = await h.db
    .insert(h.dbm.lessonSessions)
    .values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      tutorSku: args.tutorSku,
      subject: args.subject,
      status: "COMPLETED",
      contentType: "LESSON",
      startedAt: at,
      completedAt: at,
      masteryAfter: args.masteryAfter,
      sessionData: {},
    } as any)
    .returning();
  return row.id as string;
}

/** An APPROVED governing profile revision (`learner_adaptive_profiles`), the same shape the neighbouring suites seed. */
export async function approveRevision(h: Harness, fam: Family, extra: Record<string, unknown> = {}): Promise<any> {
  const [row] = await h.db
    .insert(h.dbm.learnerAdaptiveProfiles)
    .values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      profileVersion: 1,
      enrolledGrade: fam.grade,
      targetCurriculumGrade: fam.grade,
      accessProfile: {},
      cognitiveProfile: {},
      reviewStatus: "approved",
      accommodations: [],
      ...extra,
    } as any)
    .returning();
  return row;
}

/** Run `fn` with env overrides, restoring the previous values afterwards. */
export async function withEnv<T>(overrides: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const prior: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(overrides)) {
    prior[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(prior)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

/* ------------------------------- receipts ------------------------------- */

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * Replace every UUID with a stable per-receipt token (`id-1`, `id-2`, …) so a
 * receipt shows which rows were the same row without carrying a row id, and
 * drop volatile clock values.
 */
export function sanitize<T>(value: T): T {
  const tokens = new Map<string, string>();
  const text = JSON.stringify(value, (key, v) => {
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) return "<timestamp>";
    if (key === "etag" || key === "asOf") return undefined;
    return v;
  });
  return JSON.parse(
    text.replace(UUID_RE, (m) => {
      const k = m.toLowerCase();
      if (!tokens.has(k)) tokens.set(k, `id-${tokens.size + 1}`);
      return tokens.get(k)!;
    }),
  );
}

function gitSha(): string {
  if (process.env.GIT_SHA) return process.env.GIT_SHA;
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

function gitDirty(): boolean | null {
  try {
    // The receipts themselves are excluded: writing the first one would
    // otherwise make every later receipt of the same run say "uncommitted".
    return execFileSync("git", ["status", "--porcelain", "--", ":(top)", ":(top,exclude)docs/adaptive-learning/fixtures/k12-7"], { encoding: "utf8" }).trim().length > 0;
  } catch {
    return null;
  }
}

export const RECEIPTS_ENABLED = process.env.K12_7_WRITE_RECEIPTS === "1";

const RECEIPT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../docs/adaptive-learning/fixtures/k12-7");

/** The database a receipt was produced against (host/name only — never credentials). */
function databaseDescription(): string {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return `PostgreSQL at ${u.hostname}:${u.port || "5432"}${u.pathname} — local, migrated from the repository journal, synthetic rows only`;
  } catch {
    return "local PostgreSQL (DATABASE_URL not parseable)";
  }
}

/**
 * Write `<caseName>.receipt.json` — ONLY when K12_7_WRITE_RECEIPTS=1. The
 * observed JSON is sanitized; the header says exactly what kind of evidence
 * this is.
 */
export function writeReceipt(caseName: string, service: string, testFile: string, observed: Record<string, unknown>): void {
  if (!RECEIPTS_ENABLED) return;
  const dirty = gitDirty();
  const receipt = {
    receipt: caseName,
    evidenceClass: "ci-local-synthetic",
    statement:
      "Functional assertions observed by an automated test over synthetic rows. Not a learner outcome, not a measurement of learning, not an educator review.",
    service,
    producedBy: testFile,
    gitSha: gitSha(),
    workingTree: dirty === null ? "unknown" : dirty ? "uncommitted changes present (shared multi-agent tree)" : "clean",
    database: databaseDescription(),
    flags: {
      NODE_ENV: process.env.NODE_ENV ?? null,
      AIVO_LESSON_SCRIPT_MODE: process.env.AIVO_LESSON_SCRIPT_MODE ?? null,
      AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT: process.env.AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT ?? null,
      AIVO_DRAFT_CONCEPT_CONTENT: process.env.AIVO_DRAFT_CONCEPT_CONTENT ?? null,
      AIVO_DRAFT_TUTOR_CONTENT: process.env.AIVO_DRAFT_TUTOR_CONTENT ?? null,
    },
    observed: sanitize(observed),
  };
  mkdirSync(RECEIPT_DIR, { recursive: true });
  writeFileSync(resolve(RECEIPT_DIR, `${caseName}.receipt.json`), `${JSON.stringify(receipt, null, 2)}\n`);
}
