/**
 * K3 — rubric review of Kindergarten summatives
 * (docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md § K3).
 *
 * A K summative answer is scored server-side by tutor-svc (the keyed choice)
 * and then CHECKED by an adult against the pack's accuracy + independence
 * rubric. Tutor-svc enqueues one intake row per summative answer
 * (`tutor.k_summative_review`); learning-svc lands it on the existing adult
 * review tables — `domain_items` (one row per K summative activity, schema
 * `k_summative`, the rubric on `domain_items.rubric`), `domain_item_responses`
 * (the learner's answer, `result "pending_review"`) and
 * `domain_response_reviews` (`pending`) — so the teacher queue, the B04
 * compare-and-set and the audit trail are the ones every other adult review
 * already uses.
 *
 * The decision is NOT the legacy boolean: the adult scores every rubric
 * criterion, and `confirm` turns that into exactly ONE mastery observation
 * (`correct` = the accuracy criterion is at its top level, `supported` = the
 * independence criterion is below its top level). `needs_another_look`
 * records the decision and moves nothing. Nothing else moves mastery for a
 * K summative — the learner's own answer never does (K2 stores the verdict
 * only).
 *
 * The skill of a K row is `domain_items.construct` (the K lesson's skill id):
 * there is no learning-svc lesson session behind a K answer, so the
 * lesson-shell binding (`resolveReviewSkillBinding`) does not apply.
 */
import { and, eq, sql } from "drizzle-orm";
import { domainItemResponses, domainItems, domainResponseReviews, learners, users } from "@aivo/db";

export const K_SUMMATIVE_SCHEMA = "k_summative";
export const K_SUMMATIVE_SURFACE = "k_lesson";
export const K_REVIEW_DECISIONS = ["confirm", "needs_another_look"] as const;
export type KReviewDecision = (typeof K_REVIEW_DECISIONS)[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface KRubricLevel {
  score: number;
  label: string;
  descriptor: string;
}
export interface KRubricCriterion {
  id: string;
  description: string;
  levels: KRubricLevel[];
}
export interface KRubric {
  version: string;
  criteria: KRubricCriterion[];
}

export interface KSummativeIntake {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  stepId: string;
  taskId: string;
  taskVersion: number;
  contentPackId: string;
  contentPackVersion: string;
  skillId: string;
  subject: string;
  title: string;
  prompt: string;
  response: {
    choiceId: string | null;
    choiceLabel: string;
    placements?: Record<string, string>;
    touchTrace?: Array<{ targetId: string; at: number }>;
  };
  serverVerdict: "correct" | "incorrect";
  rubric: KRubric;
  answeredAt: string;
  idempotencyKey: string;
}

export type KIntakeParse =
  | { ok: true; value: KSummativeIntake }
  | { ok: false; error: "invalid_intake"; missing: string[] };

const str = (v: unknown): string | null => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null);

/** The rubric as the intake body carries it, or null when it is not a usable rubric. */
export function parseKRubric(raw: unknown): KRubric | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const version = str(r.version);
  if (!version || !Array.isArray(r.criteria) || r.criteria.length === 0) return null;
  const criteria: KRubricCriterion[] = [];
  for (const c of r.criteria as unknown[]) {
    if (!c || typeof c !== "object") return null;
    const cr = c as Record<string, unknown>;
    const id = str(cr.id);
    if (!id || !Array.isArray(cr.levels) || cr.levels.length === 0) return null;
    const levels: KRubricLevel[] = [];
    for (const l of cr.levels as unknown[]) {
      if (!l || typeof l !== "object") return null;
      const lv = l as Record<string, unknown>;
      if (typeof lv.score !== "number" || !Number.isFinite(lv.score)) return null;
      levels.push({ score: lv.score, label: String(lv.label ?? ""), descriptor: String(lv.descriptor ?? "") });
    }
    criteria.push({ id, description: String(cr.description ?? ""), levels });
  }
  return { version, criteria };
}

/** Validate the intake body; every missing or malformed field is named. */
export function parseKSummativeIntake(body: unknown): KIntakeParse {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const missing: string[] = [];
  const uuid = (k: string) => {
    const v = str(b[k]);
    if (!v || !UUID_RE.test(v)) missing.push(k);
    return v ?? "";
  };
  const text = (k: string) => {
    const v = str(b[k]);
    if (!v) missing.push(k);
    return v ?? "";
  };
  const tenantId = uuid("tenantId");
  const learnerId = uuid("learnerId");
  const sessionId = uuid("sessionId");
  const stepId = text("stepId");
  const taskId = text("taskId");
  const taskVersion = typeof b.taskVersion === "number" && Number.isInteger(b.taskVersion) ? b.taskVersion : (missing.push("taskVersion"), 0);
  const contentPackId = text("contentPackId");
  const contentPackVersion = text("contentPackVersion");
  const skillId = text("skillId");
  const subject = text("subject");
  const title = text("title");
  const prompt = text("prompt");
  const idempotencyKey = text("idempotencyKey");
  const answeredAtRaw = str(b.answeredAt);
  const answeredAt = answeredAtRaw && !Number.isNaN(Date.parse(answeredAtRaw)) ? new Date(answeredAtRaw).toISOString() : (missing.push("answeredAt"), "");
  const serverVerdict = b.serverVerdict === "correct" || b.serverVerdict === "incorrect" ? b.serverVerdict : (missing.push("serverVerdict"), "incorrect" as const);
  const rubric = parseKRubric(b.rubric);
  if (!rubric) missing.push("rubric");

  const rawResponse = b.response && typeof b.response === "object" ? (b.response as Record<string, unknown>) : null;
  if (!rawResponse || typeof rawResponse.choiceLabel !== "string") missing.push("response");
  const response: KSummativeIntake["response"] = {
    choiceId: str(rawResponse?.choiceId),
    choiceLabel: typeof rawResponse?.choiceLabel === "string" ? rawResponse.choiceLabel : "",
  };
  if (rawResponse?.placements && typeof rawResponse.placements === "object" && !Array.isArray(rawResponse.placements)) {
    response.placements = rawResponse.placements as Record<string, string>;
  }
  if (Array.isArray(rawResponse?.touchTrace)) {
    const trace: Array<{ targetId: string; at: number }> = [];
    for (const t of rawResponse.touchTrace as unknown[]) {
      if (!t || typeof t !== "object") continue;
      const tt = t as Record<string, unknown>;
      if (typeof tt.targetId === "string" && typeof tt.at === "number") trace.push({ targetId: tt.targetId, at: tt.at });
    }
    response.touchTrace = trace.slice(0, 200);
  }

  if (missing.length > 0) return { ok: false, error: "invalid_intake", missing };
  return {
    ok: true,
    value: {
      tenantId, learnerId, sessionId, stepId, taskId, taskVersion, contentPackId, contentPackVersion, skillId, subject,
      title, prompt, response, serverVerdict, rubric: rubric!, answeredAt, idempotencyKey,
    },
  };
}

export const kSummativeItemKey = (packId: string, packVersion: string, activityId: string): string =>
  `k-lesson:${packId}@${packVersion}:${activityId}`;

export type KIntakeOutcome =
  | { ok: true; responseId: string; reviewId: string; itemId: string; deduped: boolean }
  | { ok: false; status: 404; error: "learner_not_found" };

/**
 * One transaction: upsert the K item, insert the response (idempotent on the
 * (tenant, session, step, idempotency_key) scope) and its pending review. A
 * replay of the same idempotency key returns the EXISTING ids with
 * `deduped: true` and writes nothing new.
 */
export async function intakeKSummativeReview(db: any, input: KSummativeIntake): Promise<KIntakeOutcome> {
  return db.transaction(async (tx: any) => {
    const [learner] = await tx
      .select({ id: learners.id })
      .from(learners)
      .where(and(eq(learners.id, input.learnerId), eq(learners.tenantId, input.tenantId)))
      .limit(1);
    if (!learner) return { ok: false as const, status: 404 as const, error: "learner_not_found" as const };

    const itemKey = kSummativeItemKey(input.contentPackId, input.contentPackVersion, input.taskId);
    const itemValues = {
      itemKey,
      version: 1,
      schema: K_SUMMATIVE_SCHEMA,
      construct: input.skillId,
      payload: { title: input.title, prompt: input.prompt },
      answerKey: null,
      scoringMode: "adult_review",
      rubric: input.rubric,
      status: "approved",
      subject: input.subject,
      grade: "K",
      surface: K_SUMMATIVE_SURFACE,
    };
    const [item] = await tx
      .insert(domainItems)
      .values({ ...itemValues, authoredBy: "tutor-svc", approvedAt: new Date() })
      .onConflictDoUpdate({
        target: [domainItems.itemKey, domainItems.version],
        set: {
          schema: itemValues.schema,
          construct: itemValues.construct,
          payload: itemValues.payload,
          scoringMode: itemValues.scoringMode,
          rubric: itemValues.rubric,
          status: itemValues.status,
          subject: itemValues.subject,
          grade: itemValues.grade,
          surface: itemValues.surface,
        },
      })
      .returning({ id: domainItems.id });

    const [inserted] = await tx
      .insert(domainItemResponses)
      .values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        sessionId: input.sessionId,
        stepId: input.stepId,
        itemId: item.id,
        itemVersion: 1,
        scorerVersion: null,
        response: {
          ...input.response,
          serverVerdict: input.serverVerdict,
          source: "k_lesson",
          taskId: input.taskId,
          taskVersion: input.taskVersion,
          answeredAt: input.answeredAt,
        },
        result: "pending_review",
        idempotencyKey: input.idempotencyKey,
      })
      .onConflictDoNothing({
        target: [domainItemResponses.tenantId, domainItemResponses.sessionId, domainItemResponses.stepId, domainItemResponses.idempotencyKey],
      })
      .returning({ id: domainItemResponses.id });

    if (!inserted) {
      const [existing] = await tx
        .select({ id: domainItemResponses.id, itemId: domainItemResponses.itemId })
        .from(domainItemResponses)
        .where(and(
          eq(domainItemResponses.tenantId, input.tenantId),
          eq(domainItemResponses.sessionId, input.sessionId),
          eq(domainItemResponses.stepId, input.stepId),
          eq(domainItemResponses.idempotencyKey, input.idempotencyKey),
        ))
        .limit(1);
      const [review] = await tx
        .select({ id: domainResponseReviews.id })
        .from(domainResponseReviews)
        .where(eq(domainResponseReviews.responseId, existing.id))
        .limit(1);
      return { ok: true as const, responseId: existing.id as string, reviewId: review?.id as string, itemId: (existing.itemId ?? item.id) as string, deduped: true };
    }

    const [review] = await tx
      .insert(domainResponseReviews)
      .values({ responseId: inserted.id, rubricVersion: input.rubric.version, status: "pending" })
      .returning({ id: domainResponseReviews.id });
    return { ok: true as const, responseId: inserted.id as string, reviewId: review.id as string, itemId: item.id as string, deduped: false };
  });
}

// ---------------------------------------------------------------------------
// Queue row projection
// ---------------------------------------------------------------------------

export interface KQueueRowExtras {
  kind: "k_summative" | "domain_item";
  rubric: { version: string | null; criteria: KRubricCriterion[] } | null;
  title: string | null;
  prompt: string | null;
  answer: string | null;
  touches: number | null;
  objects: number | null;
  subject: string | null;
  grade: string | null;
}

/**
 * The fields every queue row gains (contract K3 "Queue rows"). Pure: works
 * from the joined item columns and the response payload; a legacy row keeps
 * `kind "domain_item"` and null for whatever its item never recorded.
 */
export function kQueueRowExtras(row: {
  itemSchema?: string | null;
  itemRubric?: unknown;
  itemPayload?: unknown;
  itemSubject?: string | null;
  itemGrade?: string | null;
  rubricVersion?: string | null;
  response?: unknown;
}): KQueueRowExtras {
  const kind: KQueueRowExtras["kind"] = row.itemSchema === K_SUMMATIVE_SCHEMA ? "k_summative" : "domain_item";
  const payload = row.itemPayload && typeof row.itemPayload === "object" ? (row.itemPayload as Record<string, unknown>) : {};
  const response = row.response && typeof row.response === "object" ? (row.response as Record<string, unknown>) : {};
  let rubric: KQueueRowExtras["rubric"] = null;
  if (row.itemRubric && typeof row.itemRubric === "object") {
    const r = row.itemRubric as Record<string, unknown>;
    const parsed = parseKRubric(r);
    rubric = parsed ?? {
      version: typeof r.version === "string" ? r.version : (row.rubricVersion ?? null),
      criteria: [],
    };
  }
  const trace = Array.isArray(response.touchTrace) ? (response.touchTrace as Array<{ targetId?: unknown }>) : null;
  return {
    kind,
    rubric,
    title: typeof payload.title === "string" ? payload.title : null,
    prompt: typeof payload.prompt === "string" ? payload.prompt : null,
    answer: kind === "k_summative" && typeof response.choiceLabel === "string" ? response.choiceLabel : null,
    touches: trace ? trace.length : null,
    objects: trace ? new Set(trace.map((t) => String(t?.targetId ?? ""))).size : null,
    subject: row.itemSubject ?? null,
    grade: row.itemGrade ?? null,
  };
}

// ---------------------------------------------------------------------------
// Decision
// ---------------------------------------------------------------------------

export type KDecisionBody = { criteria: Array<{ id: string; score: number }>; decision: KReviewDecision };

/** True when the decide body is the K shape (criteria + confirm | needs_another_look). */
export function isKDecisionBody(body: unknown): body is KDecisionBody {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  return Array.isArray(b.criteria) && (K_REVIEW_DECISIONS as readonly unknown[]).includes(b.decision);
}

export type KScoreValidation =
  | { ok: true; scores: Array<{ id: string; score: number }> }
  | { ok: false; error: "rubric_incomplete"; missing: string[] };

/**
 * Every rubric criterion must carry exactly one of ITS level scores; an
 * unknown criterion id or a score the criterion does not define counts as
 * missing. The normalized list is in rubric order (what `score` stores).
 */
export function validateKRubricScores(rubric: KRubric, criteria: Array<{ id?: unknown; score?: unknown }>): KScoreValidation {
  const given = new Map<string, number>();
  for (const c of criteria) {
    if (c && typeof c.id === "string" && typeof c.score === "number") given.set(c.id, c.score);
  }
  const missing: string[] = [];
  const scores: Array<{ id: string; score: number }> = [];
  for (const criterion of rubric.criteria) {
    const score = given.get(criterion.id);
    if (score === undefined || !criterion.levels.some((l) => l.score === score)) {
      missing.push(criterion.id);
      continue;
    }
    scores.push({ id: criterion.id, score });
  }
  return missing.length > 0 ? { ok: false, error: "rubric_incomplete", missing } : { ok: true, scores };
}

/**
 * The observation a confirmed K review emits (contract K3 → Decide):
 * `correct` = the accuracy criterion is scored at its TOP level, `supported`
 * = the independence criterion is scored BELOW its top level. A rubric
 * without an accuracy criterion falls back to the server verdict for
 * `correct`; one without an independence criterion is unsupported.
 */
export function kObservationSignals(
  rubric: KRubric,
  scores: Array<{ id: string; score: number }>,
  serverVerdict: "correct" | "incorrect" | null,
): { correct: boolean; supported: boolean } {
  const top = (id: string) => {
    const criterion = rubric.criteria.find((c) => c.id === id);
    if (!criterion) return null;
    return Math.max(...criterion.levels.map((l) => l.score));
  };
  const scoreOf = (id: string) => scores.find((s) => s.id === id)?.score;
  const accuracyTop = top("accuracy");
  const independenceTop = top("independence");
  const accuracy = scoreOf("accuracy");
  const independence = scoreOf("independence");
  const correct = accuracyTop !== null && accuracy !== undefined ? accuracy === accuracyTop : serverVerdict === "correct";
  const supported = independenceTop !== null && independence !== undefined ? independence < independenceTop : false;
  return { correct, supported };
}

export type KDecideOutcome =
  | { ok: true; decision: KReviewDecision; reviewId: string; skillId: string; masteryEnqueued: boolean }
  | { ok: false; status: 404 | 409; error: "review_not_found" | "review_already_decided" };

/**
 * B04 atomic decision for a K row: SELECT … FOR UPDATE, the pending→decided
 * compare-and-set (exactly one winner), the response result and the ONE
 * mastery observation in the same transaction. `skillId` is the item's
 * construct — the K lesson's skill.
 */
export async function decideKSummativeReview(
  db: any,
  input: {
    responseId: string;
    reviewerId: string;
    decision: KReviewDecision;
    scores: Array<{ id: string; score: number }>;
    rubric: KRubric;
    skillId: string;
    subject: string | null;
    learnerId: string;
    tenantId: string;
    sessionId: string;
    stepId: string;
    itemId: string | null;
    itemVersion: number;
    serverVerdict: "correct" | "incorrect" | null;
  },
): Promise<KDecideOutcome> {
  const { emitMasteryObservations } = await import("./mastery-signal-emitter.js");
  return db.transaction(async (tx: any) => {
    const [review] = await tx
      .select()
      .from(domainResponseReviews)
      .where(eq(domainResponseReviews.responseId, input.responseId))
      .limit(1)
      .for("update");
    if (!review) return { ok: false as const, status: 404 as const, error: "review_not_found" as const };
    if (review.status !== "pending") return { ok: false as const, status: 409 as const, error: "review_already_decided" as const };

    const decidedAt = new Date();
    const status = input.decision === "confirm" ? "confirmed" : "needs_another_look";
    const [won] = await tx
      .update(domainResponseReviews)
      .set({
        status,
        reviewerId: input.reviewerId,
        score: { criteria: input.scores, decision: input.decision },
        reviewedAt: decidedAt,
      })
      .where(and(eq(domainResponseReviews.id, review.id), eq(domainResponseReviews.status, "pending")))
      .returning({ id: domainResponseReviews.id });
    if (!won) return { ok: false as const, status: 409 as const, error: "review_already_decided" as const };

    if (input.decision === "needs_another_look") {
      await tx.update(domainItemResponses).set({ result: "recorded" }).where(eq(domainItemResponses.id, input.responseId));
      return { ok: true as const, decision: input.decision, reviewId: review.id as string, skillId: input.skillId, masteryEnqueued: false };
    }

    await tx
      .update(domainItemResponses)
      .set({ result: input.serverVerdict ?? "recorded", scoredAt: decidedAt })
      .where(eq(domainItemResponses.id, input.responseId));

    const { correct, supported } = kObservationSignals(input.rubric, input.scores, input.serverVerdict);
    const scope = `review:${review.id}`;
    const enqueued = await emitMasteryObservations({
      db: tx,
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      sessionId: input.sessionId,
      movements: [],
      subject: input.subject ?? undefined,
      idempotencyScope: scope,
      steps: [{
        stepId: input.stepId,
        skillId: input.skillId,
        correct,
        supported,
        source: "adult_review",
        eventId: `${input.sessionId}:step:${input.stepId}:${scope}`,
        ...(input.itemId ? { itemId: input.itemId, itemVersion: input.itemVersion } : {}),
        meta: {
          reviewerId: input.reviewerId,
          reviewId: review.id,
          responseId: input.responseId,
          rubricVersion: review.rubricVersion ?? input.rubric.version,
          skillBinding: "construct",
          criteria: input.scores,
          serverVerdict: input.serverVerdict,
          surface: K_SUMMATIVE_SURFACE,
        },
      }],
    });
    return { ok: true as const, decision: input.decision, reviewId: review.id as string, skillId: input.skillId, masteryEnqueued: enqueued.enqueued };
  });
}

/**
 * Who decided a review and when (the 409 `review_already_decided` body for
 * K rows): the reviewer's display name from `users`, falling back to the
 * service name for a service decision and to the user's role when the row
 * carries no name.
 */
export async function reviewDecisionAttribution(
  db: any,
  responseId: string,
): Promise<{ decidedBy: string | null; decidedAt: string | null }> {
  const [row] = await db
    .select({
      reviewerId: domainResponseReviews.reviewerId,
      reviewedAt: domainResponseReviews.reviewedAt,
      name: users.name,
      role: users.role,
    })
    .from(domainResponseReviews)
    .leftJoin(users, eq(sql`${users.id}::text`, domainResponseReviews.reviewerId))
    .where(eq(domainResponseReviews.responseId, responseId))
    .limit(1);
  if (!row) return { decidedBy: null, decidedAt: null };
  const decidedAt = row.reviewedAt instanceof Date ? row.reviewedAt.toISOString() : (row.reviewedAt ?? null);
  const decidedBy =
    (typeof row.name === "string" && row.name.trim()) ||
    (row.reviewerId === "service" ? "service" : null) ||
    (typeof row.role === "string" ? row.role : null) ||
    (row.reviewerId ? "reviewer" : null);
  return { decidedBy, decidedAt };
}
