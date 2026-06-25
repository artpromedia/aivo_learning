import { and, arrayContains, eq, inArray } from "drizzle-orm";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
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

/** AddLearner grade-band choice → a representative `grade` string the readers understand. */
const GRADE_FROM_BAND: Record<string, string> = {
  preK: "PreK",
  k2: "Grade 1",
  g35: "Grade 4",
  g68: "Grade 7",
  g912: "Grade 10",
};

function toLearnerDto(row: {
  id: string;
  firstName: string;
  lastName: string;
  grade: string;
  functioningLevel: string;
  guardianIds: string[];
}, hasIep: boolean): Learner {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    age: gradeAge(row.grade),
    gradeBand: gradeBand(row.grade),
    functioningLevel: LEVEL[row.functioningLevel] ?? 1,
    status: hasIep ? "active" : "setup_needed",
    streakDays: 0,
    hasIep,
    guardianIds: row.guardianIds,
  };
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

    const data: Learner[] = rows.map((row) => toLearnerDto(row, learnersWithIep.has(row.id)));

    return ok(data);
  });
}

/**
 * POST /api/parent/learners — create a learner under the signed-in guardian.
 *
 * The onboarding "Add learner" step calls this so the child is a real, persisted
 * record (scoped to the actor's tenant + guardianIds) that the rest of the flow —
 * assessment, brain review, PIN, the learner stage — threads by id. No fixture.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;

    const body = (await req.json().catch(() => null)) as
      | { firstName?: string; lastName?: string; grade?: string; iep?: string }
      | null;
    const firstName = String(body?.firstName ?? "").trim();
    if (!firstName) return fail("INVALID_NAME", "A first name is required", 400);

    const grade = GRADE_FROM_BAND[String(body?.grade ?? "")] ?? "Grade 3";
    const db = await getDb();
    const [row] = await db
      .insert(learners)
      .values({
        tenantId: auth.actor.tenantId,
        firstName,
        lastName: String(body?.lastName ?? "").trim(),
        grade,
        guardianIds: [auth.actor.id],
      })
      .returning();

    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "learner_created",
      resource: `learner/${row.id}`,
      subjectId: row.id,
      details: { gradeBand: String(body?.grade ?? "") },
    });

    return ok(toLearnerDto(row, false));
  });
}
