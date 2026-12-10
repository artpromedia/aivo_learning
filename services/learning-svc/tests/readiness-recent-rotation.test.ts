/**
 * The readiness projection and /prepare's planner rotate away from the same
 * recently taught skills.
 *
 * Staging deploy 48542185869: the hub named learner.alpha's next Nova
 * objective as 4.NF.B.3b "Break a fraction into smaller sums", while the
 * lesson /prepare built was held to a decimals objective. The planner walks
 * with the skills of the tutor's last three completed sessions as
 * `recentSkillIds` and picks the first candidate not among them; the
 * projection walked without them, so after a 4.NF.B.3b session the two
 * named different skills.
 *
 * Pure proofs here; the loader's database read is proven at the end when
 * DATABASE_URL is set.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { getTutorShell } from "@aivo/lesson-shell";
import { decideNextSkill } from "../src/services/skill-sequencer.js";
import {
  RECENT_ROTATION_SESSIONS,
  decideLessonReadiness,
  loadEvidenceByTutorSku,
  recentSkillIdsOf,
  type LessonReadinessInput,
} from "../src/services/lesson-readiness.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const NOW = new Date("2026-12-10T12:00:00Z");

function input(overrides: Partial<LessonReadinessInput> = {}): LessonReadinessInput {
  const shell = getTutorShell("nova")!;
  return {
    tutorSlug: "nova",
    subject: shell.subject,
    learner: { gradeLevel: "4", curriculumAlignment: { grade_band: "4", delivery_level: "4" } },
    masteredSkillIds: new Set<string>(),
    hasEvidence: true,
    evidenceFingerprint: "3:2026-12-10T11:00:00.000Z",
    scriptMode: "llm_required",
    generatedOnly: true,
    servingDecision: null,
    entitlement: "entitled",
    baselineCompleted: true,
    consentReady: true,
    certifiedAvailable: null,
    preparation: null,
    now: NOW,
    ...overrides,
  };
}

/** The walk /prepare's planner runs for the same learner (generated-only: no authored preference). */
function plannerPick(recentSkillIds: ReadonlySet<string>): string | null {
  return (
    decideNextSkill({
      subject: getTutorShell("nova")!.subject,
      deliveryLevel: "4",
      gradeTarget: "4",
      masteredSkillIds: new Set<string>(),
      recentSkillIds,
    }).selected?.skillId ?? null
  );
}

test("recentSkillIdsOf reads the newest sessions' skill codes and graph ids only", () => {
  const ids = recentSkillIdsOf([
    { skillCode: "4.NF.B.3b", graphSkillIds: ["ccss-math.4.NF.B.3b"] },
    { skillCode: "4.NF.B.3c", graphSkillIds: null },
    null,
    { skillCode: "4.NF.C.5", graphSkillIds: ["ccss-math.4.NF.C.5"] },
  ]);
  assert.equal(RECENT_ROTATION_SESSIONS, 3);
  assert.deepEqual([...ids], ["4.NF.B.3b", "ccss-math.4.NF.B.3b", "4.NF.B.3c"], "a fourth session is outside the window");
  assert.deepEqual(
    [...recentSkillIdsOf([{ skillCode: 7, graphSkillIds: ["", 3, "ccss-math.4.OA.A.1"] }])],
    ["ccss-math.4.OA.A.1"],
    "only non-empty strings count",
  );
  assert.equal(recentSkillIdsOf([]).size, 0);
});

test("readiness names the skill /prepare's planner picks after a recent session taught the first one", () => {
  const fresh = decideLessonReadiness(input());
  const first = fresh.readinessV2.objective?.id ?? null;
  assert.ok(first, "grade-4 Nova projects a first objective");
  assert.equal(first, plannerPick(new Set()), "without recent sessions both walks agree");

  const recent = new Set([first!]);
  const rotated = decideLessonReadiness(input({ recentSkillIds: recent }));
  const next = rotated.readinessV2.objective?.id ?? null;
  assert.ok(next, "the walk still has an objective");
  assert.notEqual(next, first, "a skill taught in the last sessions is rotated away from");
  assert.equal(next, plannerPick(recent), "the projection names the planner's pick");
  assert.equal(rotated.nextLessonTitle, rotated.target?.title, "the hub's title is the rotated objective's");
  assert.notEqual(rotated.readinessV2.etag, fresh.readinessV2.etag, "a different objective is a different etag");
});

test("rotation is soft: when every candidate is recent, the walk keeps its first pick", () => {
  const all = new Set<string>();
  // Mark the whole grade-4 walk recent by repeatedly rotating.
  for (let i = 0; i < 200; i++) {
    const pick = plannerPick(all);
    if (!pick || all.has(pick)) break;
    all.add(pick);
  }
  const d = decideLessonReadiness(input({ recentSkillIds: all }));
  assert.equal(d.readinessV2.objective?.id ?? null, plannerPick(all));
  assert.ok(d.readinessV2.objective, "an all-recent window still projects an objective");
});

const SKIP = dbSuiteSkip();

test("loadEvidenceByTutorSku carries each tutor's recent skills from its three newest completed sessions", { skip: SKIP }, async () => {
  const dbmod = await import("@aivo/db");
  const db = dbmod.createDb(process.env.DATABASE_URL!);
  try {
    const { tenants, users, learners, lessonSessions } = dbmod;
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tenants).values({ name: `rot-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "Synthetic Parent", email: `rot-p-${stamp}@test.local`, role: "PARENT" } as any)
      .returning();
    const [child] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "Synthetic Learner", email: `rot-l-${stamp}@test.local`, role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "4" } as any)
      .returning();
    const session = (tutorSku: string, minutesAgo: number, shell: Record<string, unknown> | null, status = "COMPLETED") => ({
      tenantId: t.id,
      learnerId: learner.id,
      tutorSku,
      subject: "math",
      status,
      masteryAfter: {},
      sessionData: shell ? { lessonShell: shell } : {},
      completedAt: new Date(NOW.getTime() - minutesAgo * 60_000),
    });
    await db.insert(lessonSessions).values([
      session("ADDON_TUTOR_MATH", 1, { lesson: { skillCode: "4.NF.B.3b" }, graphSkillIds: ["ccss-math.4.NF.B.3b"] }),
      session("ADDON_TUTOR_MATH", 2, { lesson: { skillCode: "4.NF.B.3c" } }),
      session("ADDON_TUTOR_MATH", 3, null),
      session("ADDON_TUTOR_MATH", 4, { lesson: { skillCode: "4.OA.A.1" }, graphSkillIds: ["ccss-math.4.OA.A.1"] }),
      session("ADDON_TUTOR_MATH", 0, { lesson: { skillCode: "4.MD.A.1" } }, "IN_PROGRESS"),
      session("ADDON_TUTOR_ELA", 1, { lesson: { skillCode: "4.RL.1" }, graphSkillIds: ["ccss-ela.4.RL.1"] }),
    ] as any);

    const evidence = await loadEvidenceByTutorSku(db, learner.id, NOW);
    assert.deepEqual(
      [...(evidence.get("ADDON_TUTOR_MATH")?.recentSkillIds ?? [])].sort(),
      ["4.NF.B.3b", "4.NF.B.3c", "ccss-math.4.NF.B.3b"],
      "the three newest completed Nova sessions; the fourth and the open one do not count",
    );
    assert.deepEqual([...(evidence.get("ADDON_TUTOR_ELA")?.recentSkillIds ?? [])].sort(), ["4.RL.1", "ccss-ela.4.RL.1"]);
  } finally {
    await dbmod.closeDb(db);
  }
});
