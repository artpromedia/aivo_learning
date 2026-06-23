import { and, arrayContains, eq, inArray } from "drizzle-orm";
import { authorize, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { learners, iepProfiles } from "@/server/db/schema";
import type { FunctioningLevel, Learner } from "@/lib/contracts/types";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LEVEL: Record<string, FunctioningLevel> = {
  STANDARD: 1,
  SUPPORTED: 2,
  LOW_VERBAL: 3,
  NON_VERBAL: 4,
  PRE_SYMBOLIC: 5,
};

function gradeAge(grade: string): number {
  const n = Number(/\d+/.exec(grade)?.[0] ?? 0);
  if (n > 0) return n + 5;
  if (/k|kindergarten/i.test(grade)) return 5;
  return 0;
}

function gradeBand(grade: string): string {
  const n = Number(/\d+/.exec(grade)?.[0] ?? 0);
  if (!n) return grade;
  if (n <= 2) return "K-2";
  if (n <= 5) return "3-5";
  if (n <= 8) return "6-8";
  return "9-12";
}

/** GET /api/parent/learners - signed-in parent's scoped learner roster. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const rows = await db
      .select()
      .from(learners)
      .where(and(
        eq(learners.tenantId, auth.actor.tenantId),
        arrayContains(learners.guardianIds, [auth.actor.id]),
      ));

    const learnerIds = rows.map((row) => row.id);
    const ieps = learnerIds.length
      ? await db
        .select({ learnerId: iepProfiles.learnerId })
        .from(iepProfiles)
        .where(and(
          eq(iepProfiles.tenantId, auth.actor.tenantId),
          eq(iepProfiles.status, "active"),
          inArray(iepProfiles.learnerId, learnerIds),
        ))
      : [];
    const learnersWithIep = new Set(ieps.map((row) => row.learnerId));

    const data: Learner[] = rows.map((row) => ({
      id: row.id,
      firstName: row.firstName,
      lastName: row.lastName,
      age: gradeAge(row.grade),
      gradeBand: gradeBand(row.grade),
      functioningLevel: LEVEL[row.functioningLevel] ?? 1,
      status: learnersWithIep.has(row.id) ? "active" : "setup_needed",
      streakDays: 0,
      hasIep: learnersWithIep.has(row.id),
      guardianIds: row.guardianIds,
    }));

    return ok(data);
  });
}
