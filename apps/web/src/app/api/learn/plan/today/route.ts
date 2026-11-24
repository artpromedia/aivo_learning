/**
 * GET /api/learn/plan/today — the learner's Today Plan
 * (G1, G2, G5, G6, G8, G9).
 *
 * Supports version negotiation (`?schemaVersion=2` or
 * `x-aivo-today-schema-version: 2`) while retaining Today v1 compatibility
 * for previous app builds. Always sends `Cache-Control: private, no-store`
 * so shared-device account switches never serve a previous learner's plan.
 *
 * today-resume/v1 is additive and opt-in (`?resume=1` or
 * `x-aivo-today-resume: 1`): only then do the v2 lesson targets carry
 * `resume` (the saved work the task resumes) and `rewards` (the confirmed
 * recognition grant of a completed task), read for the signed-in learner
 * only. Without the opt-in, and always in the v1 projection, the response is
 * the shape every earlier build parses: the Today schemas are strict, so an
 * earlier build is never sent a key it does not know.
 */
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { readTodayPlan } from "@/server/services/adaptive-plan/composer";
import { readTodayResumeSource, wantsTodayResume } from "@/server/services/adaptive-plan/todayResume";
import { TodayTasksV2Schema, TodayTasksVMSchema, withTodayResume, withoutTodayResume } from "@aivo/tutor-surface-protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "The Today Plan is a learner surface", 403);
    }
    const wantsV2 =
      new URL(req.url).searchParams.get("schemaVersion") === "2" ||
      req.headers.get("x-aivo-today-schema-version") === "2";
    const wantsResume = wantsTodayResume(req);

    const db = await getDb();
    const [{ plan }, resumeSource] = await Promise.all([
      readTodayPlan(db, auth.actor, new Date()),
      wantsResume ? readTodayResumeSource() : Promise.resolve(null),
    ]);
    const parsedV1 = TodayTasksVMSchema.parse(plan.todayTasks);
    // The composed plan never carries the field; the strip keeps that true of
    // what an earlier build is sent whatever a later composer adds.
    const frozenV2 = withoutTodayResume(TodayTasksV2Schema.parse(plan.todayTasksV2));
    const parsedV2 = wantsResume
      ? withTodayResume(frozenV2, resumeSource, { learnerId: auth.actor.id })
      : frozenV2;

    const res = ok({
      state: plan.sourceState,
      data: {
        ...plan,
        todayTasks: wantsV2 ? parsedV2 : parsedV1,
        todayTasksV1: parsedV1,
        todayTasksV2: parsedV2,
      },
      asOf: plan.asOf,
    });
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    res.headers.set("Vary", "Cookie, Authorization, x-aivo-today-schema-version, x-aivo-today-resume");
    return res;
  });
}
