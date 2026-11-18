/**
 * GET /api/learn/plan/today — the learner's Today Plan
 * (G1, G2, G5, G6, G8, G9).
 *
 * Supports version negotiation (`?schemaVersion=2` or
 * `x-aivo-today-schema-version: 2`) while retaining Today v1 compatibility
 * for previous app builds. Always sends `Cache-Control: private, no-store`
 * so shared-device account switches never serve a previous learner's plan.
 */
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { readTodayPlan } from "@/server/services/adaptive-plan/composer";
import { TodayTasksV2Schema, TodayTasksVMSchema } from "@aivo/tutor-surface-protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req?: Request) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "The Today Plan is a learner surface", 403);
    }
    const wantsV2 =
      req !== undefined &&
      (new URL(req.url).searchParams.get("schemaVersion") === "2" ||
        req.headers.get("x-aivo-today-schema-version") === "2");

    const db = await getDb();
    const { plan } = await readTodayPlan(db, auth.actor, new Date());
    const parsedV1 = TodayTasksVMSchema.parse(plan.todayTasks);
    const parsedV2 = TodayTasksV2Schema.parse(plan.todayTasksV2);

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
    res.headers.set("Vary", "Cookie, Authorization, x-aivo-today-schema-version");
    return res;
  });
}
