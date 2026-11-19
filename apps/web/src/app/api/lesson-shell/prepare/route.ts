/**
 * POST /api/lesson-shell/prepare — prepare (or resume) a structured adaptive
 * lesson for a tutor. Runs the full server-side gate chain (learner access →
 * entitlement → weekly usage → brain → baseline → resume → curriculum) and
 * returns the PrepareLessonResponse contract from @aivo/lesson-shell —
 * explicit shell states, never a bare chat prompt. Mirrors learning-svc's
 * /api/learning/lesson-shell/prepare against the web-local stores.
 *
 * What the mirror does NOT do (stated, never implied): it reads no governing
 * profile revision, enforces no required support (support-requirements/1),
 * binds no instruction contract and records no support decision. It is the
 * self-contained topology's engine only — a configured learning-svc's
 * refusals (typed 502/503 included) are never answered here
 * (lib/api/lesson-shell.ts dual()).
 */
import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { ExactResumeUnavailable, isTutorKey, prepareShellSession, TodayObjectiveUnconfirmed } from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  learnerId: z.string().min(1),
  tutorSlug: z.string().min(1),
  mode: z.enum(["lesson", "homework"]).optional(),
  resumeSessionId: z.string().min(1).max(200).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/).optional(),
  taskOccurrenceId: z.string().min(1).max(200).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/).optional(),
  todayCommandId: z.string().uuid().optional(),
  todayLessonId: z.string().min(1).max(200).optional(),
  todayObjectiveId: z.string().min(1).max(200).optional(),
  startFresh: z.boolean().optional(),
  // Objective-pinning entries learning-svc validates and binds (teacher
  // assignment, confirmed homework intake, holiday-plan item, resolved
  // concept). They are PARSED here only so the mirror can refuse them
  // honestly — zod would otherwise strip them and the fallback would serve
  // an ordinary lesson in place of the pinned objective.
  entrySource: z.string().optional(),
  assignmentId: z.string().min(1).max(200).optional(),
  assignmentVersion: z.number().int().positive().optional(),
  intakeId: z.string().optional(),
  holidayPlanItemId: z.string().optional(),
  conceptId: z.string().optional(),
  objectiveGraphSkillId: z.string().min(1).max(200).optional(),
});

const PINNED_ENTRY_FIELDS = [
  "entrySource",
  "assignmentId",
  "assignmentVersion",
  "intakeId",
  "holidayPlanItemId",
  "conceptId",
  "objectiveGraphSkillId",
] as const;

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const body = parsed.data;

    if (!isTutorKey(body.tutorSlug)) {
      return fail("UNKNOWN_TUTOR", `Unknown tutor: ${body.tutorSlug}`, 404);
    }
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, body.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    try {
      const response = await prepareShellSession(db, auth.actor, {
        learnerId: body.learnerId,
        tutorSlug: body.tutorSlug,
        mode: body.mode === "homework" ? "homework" : "lesson",
        resumeSessionId: body.resumeSessionId,
        taskOccurrenceId: body.taskOccurrenceId,
        todayCommandId: body.todayCommandId,
        todayLessonId: body.todayLessonId,
        todayObjectiveId: body.todayObjectiveId,
        objectiveGraphSkillId: body.objectiveGraphSkillId,
        startFresh: body.startFresh,
        intakeId: body.intakeId,
        pinnedEntryFields: PINNED_ENTRY_FIELDS.filter((f) => body[f] !== undefined && !(f === "objectiveGraphSkillId" && body.todayCommandId)),
      });
      return ok(response);
    } catch (error) {
      if (error instanceof TodayObjectiveUnconfirmed) {
        return fail("objective_unconfirmed", "This lesson doesn't match the selected Today task.", 409);
      }
      if (error instanceof ExactResumeUnavailable) {
        return NextResponse.json({ error: "resume_unavailable", code: "resume_unavailable", resumeUnavailable: error.resumeUnavailable }, { status: 409 });
      }
      throw error;
    }
  });
}
