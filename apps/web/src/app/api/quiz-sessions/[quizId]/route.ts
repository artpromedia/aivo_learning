/**
 * Quiz attempt state (D10): GET/POST /api/quiz-sessions/:quizId.
 *
 * The quiz runner used to hold the whole attempt in React state: a reload lost
 * every answer, and "flag this and come back" had nowhere to live. These two
 * routes are the durable half, cloned from the proven web-local homework
 * item-progress ledger (/api/homework/assignments/:id/items[...]): a real
 * local store, zod .strict() bodies, learner-self scope, FERPA audit.
 *
 * WHAT THIS IS NOT: grading. Submission stays the one-shot family-svc write
 * (POST /api/family/quizzes/:id/submit) that owns scoring and the submission
 * record. Nothing here carries a score, and `status: "submitted"` records only
 * that this local attempt is finished. It is never a claim that family-svc
 * accepted anything.
 *
 * Scope: learner-self ONLY, in both directions. A learner keeps their own
 * attempt; an adult never types answers for a child, so a non-learner actor
 * gets an honest 403 rather than a row they should not own. A cross-learner
 * call 404s (F-15: existence stays hidden), matching the homework sibling.
 *
 * GET answers the IN-FLIGHT attempt or null. A submitted attempt reads as
 * null: the in-flight ledger has nothing more to restore, and the result the
 * learner should see comes from family-svc, not from here.
 */
import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { and, eq } from "drizzle-orm";
import { webQuizSessions, type WebQuizSession } from "@/server/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Local attempt states. Closed set; nothing here describes a grade. */
const QUIZ_SESSION_STATUSES = ["in_progress", "submitted"] as const;
type QuizSessionStatus = (typeof QUIZ_SESSION_STATUSES)[number];

/**
 * Storage bounds. A quiz body lives in family-svc, so this route cannot check
 * an answer against a real question; what it CAN do is refuse to become
 * unbounded storage for a learner-supplied blob.
 */
const MAX_QUESTIONS = 300;
const MAX_ID_LENGTH = 200;
const MAX_ANSWER_LENGTH = 4000;

const Body = z
  .object({
    learnerId: z.string().min(1),
    /** questionId -> the learner's current response text. */
    answers: z
      .record(z.string().min(1).max(MAX_ID_LENGTH), z.string().max(MAX_ANSWER_LENGTH))
      .refine((a) => Object.keys(a).length <= MAX_QUESTIONS, {
        message: `answers may cover at most ${MAX_QUESTIONS} questions`,
      }),
    /** Question ids the learner marked to come back to. */
    flaggedQuestionIds: z.array(z.string().min(1).max(MAX_ID_LENGTH)).max(MAX_QUESTIONS),
    /** Defaults to in_progress: saving is not submitting. */
    status: z.enum(QUIZ_SESSION_STATUSES).optional(),
  })
  // .strict(): a body smuggling a score, a result or any other field is
  // rejected, not silently ignored. Grading is not this route's to accept.
  .strict();

/**
 * The wire view. Not exported: a Next route module may only export handlers
 * and route config, so the client mirrors this shape in lib/api (the same
 * split lib/api/wire/*.ts already makes for every server view).
 */
interface QuizSessionWire {
  quizId: string;
  answers: Record<string, string>;
  flaggedQuestionIds: string[];
  status: QuizSessionStatus;
  updatedAt: string;
}

/** Read-side fail-closed coercion: stored JSON is shaped by the writer above. */
function storedAnswers(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw === "string") out[key] = raw;
  }
  return out;
}

function storedFlags(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}

function toWire(row: WebQuizSession): QuizSessionWire {
  const status = (QUIZ_SESSION_STATUSES as readonly string[]).includes(row.status)
    ? (row.status as QuizSessionStatus)
    : "in_progress";
  return {
    quizId: row.quizId,
    answers: storedAnswers(row.answers),
    flaggedQuestionIds: storedFlags(row.flaggedQuestionIds),
    status,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET(req: Request, { params }: { params: Promise<{ quizId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;

    // A learner's own attempt, and nobody else's, in either direction.
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "Quiz attempts belong to the learner taking them", 403);
    }
    const asked = new URL(req.url).searchParams.get("learnerId");
    if (asked && asked !== auth.actor.id) return fail("NOT_FOUND", "Learner not found", 404);

    const { quizId } = await params;
    const db = await getDb();
    const [row] = await db
      .select()
      .from(webQuizSessions)
      .where(
        and(
          eq(webQuizSessions.tenantId, auth.actor.tenantId),
          eq(webQuizSessions.learnerId, auth.actor.id),
          eq(webQuizSessions.quizId, quizId),
        ),
      );

    // No row = no attempt started; a settled attempt has nothing left to
    // restore. Both answer null rather than an invented empty attempt.
    const session = row && row.status === "in_progress" ? toWire(row) : null;
    return ok({ session });
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ quizId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const body = parsed.data;

    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "Quiz attempts are saved by the learner taking them", 403);
    }
    // F-15: a cross-learner write 404s so existence stays hidden.
    if (auth.actor.id !== body.learnerId) return fail("NOT_FOUND", "Learner not found", 404);

    const { quizId } = await params;
    const status: QuizSessionStatus = body.status ?? "in_progress";
    // Order is the learner's flag order; duplicates are a client retry, not a
    // second flag.
    const flaggedQuestionIds = [...new Set(body.flaggedQuestionIds)];
    const now = new Date();

    const db = await getDb();
    const [row] = await db
      .insert(webQuizSessions)
      .values({
        tenantId: auth.actor.tenantId,
        learnerId: body.learnerId,
        quizId,
        answers: body.answers,
        flaggedQuestionIds,
        status,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [webQuizSessions.tenantId, webQuizSessions.learnerId, webQuizSessions.quizId],
        set: { answers: body.answers, flaggedQuestionIds, status, updatedAt: now },
      })
      .returning();

    // FERPA: every child-record mutation is audited, same convention as the
    // homework item ledger. Counts only: an audit trail records that work was
    // saved, never what the learner wrote.
    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "quiz_session_saved",
      resource: `quiz/${quizId}/session`,
      subjectId: body.learnerId,
      outcome: "OK",
      details: {
        status,
        answered: Object.keys(body.answers).length,
        flagged: flaggedQuestionIds.length,
      },
    });

    return ok({ session: toWire(row) });
  });
}
