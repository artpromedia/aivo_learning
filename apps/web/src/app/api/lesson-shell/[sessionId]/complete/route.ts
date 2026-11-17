/**
 * POST /api/lesson-shell/:sessionId/complete — close the lesson: mark the
 * session completed, build + persist the one-payload SessionSummary (once),
 * and fold the session's graded correctness into the web-local mastery store
 * (brain_states.masteryLevels + MASTERY_UPDATED, the same seam the homework
 * and dyslexia writers use, so progressSync blends it onto IEP goals).
 * Idempotent: a repeated complete returns the same summary without
 * re-folding. Mirrors learning-svc's complete route (its usage-ledger
 * reconcile is covered here by active_seconds, which already carries the
 * final pause-aware clock).
 */
import { buildSessionSummary, getTutorShell, tickClock, type TutorShellDefinition } from "@aivo/lesson-shell/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { appendAudit } from "@/server/core/audit";
import {
  foldShellMasteryIntoBrain,
  getShellSession,
  learnerName,
  logShellEvent,
  saveShell,
  shellOf,
  withLockedShell,
} from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";
import * as s from "@/server/db/schema";
import { completeBrowserFocusSessionsForLesson } from "@/server/services/focus/browserSessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { sessionId } = await params;
    const row = await getShellSession(db, sessionId);
    if (!row) return fail("NOT_FOUND", "Session not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, row.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    if (!shellOf(row)) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);

    const now = new Date();
    // C04: the completion stamp is computed from the row RE-READ UNDER THE
    // LOCK and written in the same transaction (withLockedShell), so a
    // support event that committed meanwhile survives in the final state,
    // and a concurrent second completion sees the claimed row (idempotent
    // replay of the summary, never a second fold).
    const claimed = await withLockedShell(db, sessionId, async (tx, locked) => {
      const shell = locked ? shellOf(locked) : null;
      if (!locked || !shell) return null;
      const alreadyCompleted = locked.status === "completed";
      const state = tickClock(shell.state.completedAt ? shell.state : { ...shell.state, completedAt: now.toISOString() }, now);
      if (!alreadyCompleted) {
        // 1. Session row: completed + final state (active_seconds = the usage ledger's final word).
        await saveShell(tx, sessionId, { ...shell, state }, { status: "completed", completedAt: now });
      }
      return { shellData: shell, state, alreadyCompleted };
    });
    if (!claimed) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);
    const { shellData, state, alreadyCompleted } = claimed;

    try {
      await completeBrowserFocusSessionsForLesson(db, {
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        sessionRef: sessionId,
        actor: auth.actor,
      });
    } catch {
      // Focus settlement is non-fatal to lesson completion.
    }

    const mode = row.mode === "homework" ? "homework" : "lesson";
    const shellDef = getTutorShell(mode === "homework" ? "homework" : row.tutorSlug)!;
    const identityShell: TutorShellDefinition =
      mode === "homework"
        ? { ...shellDef, name: getTutorShell(row.tutorSlug)!.name, slug: row.tutorSlug as TutorShellDefinition["slug"] }
        : shellDef;

    const built = buildSessionSummary({
      learnerId: row.learnerId,
      learnerName: await learnerName(db, row.tenantId, row.learnerId),
      shell: identityShell,
      lesson: shellData.lesson,
      state,
      renderProfile: shellData.renderProfile,
      now,
      completed: true,
      // Spec 4 provenance: the exact template this session was composed from.
      // Agent-only fields (agentActionCount / servedTier / profileVersion) are
      // NOT derivable in the web-local topology (the agent surface lives in
      // tutor-svc) — they stay absent and the adult UI renders nothing.
      templateId: shellData.templateId,
    });
    // Honest lesson-source provenance for adult surfaces (ADR 0014 Decision
    // 6): the web-local engine composes ONLY human-authored templates from
    // the tutor shell registry — no generation path exists in-process — so
    // the summary truthfully carries contentSource="authored". The SourceLabel
    // renders from this enum; learning-svc-served summaries carry their own
    // persisted provenance instead.
    const summary = {
      ...built,
      contentSource: "authored" as const,
      // The web-local engine has no generation pipeline at all — its mode is
      // structurally authored_only, stamped so the adult SourceLabel renders
      // the complete, truthful provenance triple even on this degraded path.
      generationMode: "authored_only" as const,
    };

    if (!alreadyCompleted) {
      // 1. Session row: claimed completed + final state inside the locked
      //    transaction above.

      // 2. Mastery evidence → web-local brain store (existing writer seam).
      // HW14 / T04: homework mode and practice_only completions are scaffolded
      // practice on external tasks — never mutate brain_states.masteryLevels or
      // emit MASTERY_UPDATED into IEP goal sync.
      let fold: Awaited<ReturnType<typeof foldShellMasteryIntoBrain>> = null;
      const evidenceAuthority = (shellData.lesson as { evidenceAuthority?: string }).evidenceAuthority;
      const isPracticeOnlyCompletion =
        mode === "homework" ||
        evidenceAuthority === "practice_only" ||
        evidenceAuthority === "participation_only";
      if (!isPracticeOnlyCompletion) {
        try {
          fold = await foldShellMasteryIntoBrain(db, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            subject: row.subject,
            skillCode: shellData.lesson.skillCode,
            sessionId,
            state,
          });
        } catch {
          /* mastery fold is non-fatal — the summary is still the durable evidence */
        }
      }

      // 3. One-payload session summary for every adult dashboard (write once).
      await db
        .insert(s.webLessonShellSummaries)
        .values({
          tenantId: row.tenantId,
          sessionId,
          learnerId: row.learnerId,
          tutorSlug: row.tutorSlug,
          subject: row.subject,
          skillCode: shellData.lesson.skillCode,
          summary: summary as unknown as Record<string, unknown>,
        })
        .onConflictDoNothing();

      await logShellEvent(db, {
        sessionId,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        tutorSlug: row.tutorSlug,
        eventType: "lesson_completed",
        payload: {
          stars: state.stars,
          hintsUsed: state.hintsUsed,
          breaks: state.breaks,
          masteryFrom: summary.masteryFrom,
          masteryTo: summary.masteryTo,
        },
      });

      // FERPA: completing a lesson mutates the child's mastery record.
      await appendAudit(db, {
        tenantId: row.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "lesson_shell_completed",
        resource: `lesson-shell/${sessionId}`,
        subjectId: row.learnerId,
        details: {
          tutorSlug: row.tutorSlug,
          subject: row.subject,
          skillCode: shellData.lesson.skillCode,
          stars: state.stars,
          masteryFold: fold,
        },
      });
    }

    return ok({ sessionId, status: "COMPLETED", summary, settlement: "settlement-pending" as const });
  });
}
