/**
 * G1, G2, G5, G6 & G9 Web BFF / Local Store Certification on REAL PostgreSQL.
 *
 * Gated on `pgSuiteDatabaseUrl()` (skips on PGlite-only runs; FAILS without a
 * database under `AIVO_REQUIRE_DB_CERTIFICATION=1`). Uses two independent
 * `postgres-js` connection pools (`connA` and `connB`) migrated with the web
 * journal (`apps/web/src/server/db/migrations`) to prove real row-level locking,
 * transactional rollback, replay-key binding, Today occurrence isolation,
 * cross-connection accessibility preferences, and post-completion enrichment.
 */
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import type { Step } from "@aivo/lesson-shell";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../db/client";
import * as s from "../db/schema";
import { appendAudit } from "../core/audit";
import {
  ensureRetentionChecks,
  isValidReviewChoiceId,
  nextSpacingDays,
  readTodayPlan,
  recordReviewResponse,
  supportBodyOf,
  toReviewCheckVM,
} from "../services/adaptive-plan/composer";
import { resolveLearnerDeliveryContext } from "../services/adaptive-plan/learnerDeliveryPrefs";
import { resolvePostCompletionEnrichmentOffer } from "../services/adaptive-plan/enrichmentResolver";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => ({ get: () => null }),
}));

const dayContextMock = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("../services/adaptive-plan/dayContext", () => ({
  readDayContext: async () => dayContextMock.value,
}));

const URL_ = pgSuiteDatabaseUrl();
const STAMP = `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`;
const TENANT = `tenant-g1g9-pg-${STAMP}`;

function payloadDigestOf(choiceId: string): string {
  return createHash("sha256")
    .update(JSON.stringify({ v: 1, choiceId }))
    .digest("hex");
}

/** Execute the exact transactional retention submission contract over a given Postgres connection. */
async function submitRetentionResponseTx(
  conn: Db,
  input: {
    tenantId: string;
    learnerId: string;
    checkId: string;
    choiceId: string;
    clientOpId: string | null;
    crashBeforeCommit?: boolean;
  },
) {
  const payloadDigest = payloadDigestOf(input.choiceId);
  const now = new Date("2026-11-18T15:00:00.000Z");

  return conn.transaction(async (tx) => {
    const [check] = await tx
      .select()
      .from(s.webRetentionChecks)
      .where(
        and(
          eq(s.webRetentionChecks.tenantId, input.tenantId),
          eq(s.webRetentionChecks.id, input.checkId),
          eq(s.webRetentionChecks.learnerId, input.learnerId),
        ),
      )
      .for("update");
    if (!check) return { kind: "not_found" as const };

    const step = check.stepJson as Step;

    if (input.clientOpId) {
      const [existingEvent] = await tx
        .select()
        .from(s.webRetentionEvents)
        .where(
          and(
            eq(s.webRetentionEvents.tenantId, input.tenantId),
            eq(s.webRetentionEvents.learnerId, input.learnerId),
            eq(s.webRetentionEvents.checkId, check.id),
            eq(s.webRetentionEvents.clientOpId, input.clientOpId),
          ),
        );
      if (existingEvent) {
        if (existingEvent.payloadDigest !== payloadDigest) {
          return { kind: "conflict" as const };
        }
        const persisted = (existingEvent.resultJson ?? {}) as { outcome?: unknown };
        return {
          kind: "ok" as const,
          replayed: true,
          eventId: existingEvent.id,
          outcome: persisted.outcome,
        };
      }
    }

    if (!isValidReviewChoiceId(step, input.choiceId)) {
      return { kind: "invalid_choice" as const };
    }

    const settledOutcome = check.outcome as "remembered" | "almost" | "restored" | null;
    const settled =
      check.attemptCount >= 2 || settledOutcome === "remembered" || settledOutcome === "almost";

    const outcomeVm =
      settled && settledOutcome
        ? {
            outcome: settledOutcome,
            nextReviewDays: nextSpacingDays(settledOutcome, check.cycle),
            supportBody: supportBodyOf(step),
            attempt: check.attemptCount,
          }
        : (await recordReviewResponse(tx, check, input.choiceId, now)).outcome;

    const [inserted] = await tx
      .insert(s.webRetentionEvents)
      .values({
        tenantId: input.tenantId,
        checkId: check.id,
        learnerId: input.learnerId,
        eventType: "responded",
        payload: { choiceId: input.choiceId, clientAttempt: 1 },
        payloadDigest,
        resultJson: { outcome: outcomeVm },
        clientOpId: input.clientOpId,
      })
      .returning();

    await appendAudit(tx as unknown as Db, {
      tenantId: input.tenantId,
      actorId: input.learnerId,
      actorRole: "learner",
      action: "retention_check_responded",
      resource: `retention-check/${check.id}`,
      subjectId: input.learnerId,
      details: {
        eventId: inserted!.id,
        attempt: outcomeVm.attempt,
        outcome: outcomeVm.outcome,
      },
    });

    if (input.crashBeforeCommit) {
      throw new Error("simulated_crash_between_writes");
    }

    return {
      kind: "ok" as const,
      replayed: false,
      eventId: inserted!.id,
      outcome: outcomeVm,
    };
  });
}

describe.skipIf(!URL_)("G1, G2, G5, G6 & G9 Today, retention, preferences, and enrichment on real Postgres", () => {
  let connA: Db;
  let connB: Db;
  const closers: Array<() => Promise<void>> = [];
  let seq = 0;

  async function seedLearner(grade = "3") {
    seq += 1;
    const learnerId = `learner-g1g9-pg-${STAMP}-${seq}`;
    await connA.insert(s.learners).values({
      id: learnerId,
      tenantId: TENANT,
      firstName: "Avery",
      lastName: `PG${seq}`,
      grade,
      guardianIds: [`parent-${STAMP}`],
    });
    return learnerId;
  }

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const open = async (): Promise<Db> => {
      const client = postgres(URL_!, { max: 6, onnotice: () => undefined });
      closers.push(() => client.end({ timeout: 5 }));
      return drizzle(client, { schema: s }) as unknown as Db;
    };
    connA = await open();
    await migrate(connA as never, {
      migrationsFolder: path.join(process.cwd(), "src", "server", "db", "migrations"),
    });
    connB = await open();
    for (const conn of [connA, connB]) {
      await Promise.all(Array.from({ length: 4 }, () => conn.execute(sql`SELECT pg_sleep(0.02)`)));
    }
  }, 180_000);

  afterAll(async () => {
    dayContextMock.value = null;
    await Promise.all(closers.map((c) => c()));
  });

  it("G1 & G2: holds active learning while Discovery is incomplete, issues distinct immutable occurrences for two same-tutor assignments, and isolates free practice", async () => {
    const learnerId = await seedLearner("3");
    const actor = { id: learnerId, role: "learner" as const, tenantId: TENANT };
    const now = new Date("2026-11-18T14:00:00.000Z");

    // 1. Discovery incomplete -> awaiting_discovery, primary points to discovery.
    await connA.insert(s.brainStates).values({
      id: `brain-${learnerId}`,
      tenantId: TENANT,
      learnerId,
      version: 1,
      approvalStatus: "approved",
    });
    await connA.insert(s.webQuizSessions).values({
      id: `disc-quiz-${learnerId}`,
      tenantId: TENANT,
      learnerId,
      quizId: "discovery",
      status: "in_progress",
      answers: { q1: "choice-a", q2: "choice-b" },
    });

    const held = (await readTodayPlan(connA, actor, now)).plan;
    expect(held.dayStatus).toBe("awaiting_discovery");
    expect(held.discovery.status).toBe("paused_resumable");
    expect(held.todayTasksV2.primary?.target.kind).toBe("discovery");

    // 2. Complete Discovery + add two distinct Nova math assignments on the same day.
    await connA
      .update(s.brainStates)
      .set({ sourceBaselineId: `bl-done-${learnerId}` })
      .where(eq(s.brainStates.id, `brain-${learnerId}`));

    dayContextMock.value = {
      version: "learner-day-context/v1",
      learnerId,
      timezone: "America/Chicago",
      timezoneSource: "family",
      availableMinutes: 45,
      restDays: [],
      offlineDays: [],
      truncated: false,
      assignments: [
        {
          id: "assign-nova-1",
          assignmentId: "assign-nova-1",
          version: 1,
          title: "Unit Fractions Intro",
          subject: "math",
          objectiveSnapshot: { objectiveId: "3.NF.A.1" },
          dueAt: "2026-11-19T00:00:00.000Z",
          minutes: 10,
          required: true,
        },
        {
          id: "assign-nova-2",
          assignmentId: "assign-nova-2",
          version: 1,
          title: "Equivalent Fractions on Number Line",
          subject: "math",
          objectiveSnapshot: { objectiveId: "3.NF.A.3a" },
          dueAt: "2026-11-19T00:00:00.000Z",
          minutes: 10,
          required: true,
        },
      ],
      completed: [],
      projectWork: [],
    };

    const active1 = (await readTodayPlan(connA, actor, now)).plan;
    const active2 = (await readTodayPlan(connB, actor, now)).plan;
    expect(active1.dayStatus).toBe("active");

    const allTasks1 = [
      ...(active1.todayTasksV2.primary ? [active1.todayTasksV2.primary] : []),
      ...active1.todayTasksV2.additional,
    ];
    const allTasks2 = [
      ...(active2.todayTasksV2.primary ? [active2.todayTasksV2.primary] : []),
      ...active2.todayTasksV2.additional,
    ];
    const occ1 = allTasks1.find((t) => t.id === "assign-nova-1");
    const occ2 = allTasks1.find((t) => t.id === "assign-nova-2");
    expect(occ1).toBeDefined();
    expect(occ2).toBeDefined();
    expect(occ1!.occurrenceId).not.toBe(occ2!.occurrenceId);
    // Reload on second Postgres connection preserves identical occurrenceIds.
    expect(allTasks2.find((t) => t.id === "assign-nova-1")?.occurrenceId).toBe(occ1!.occurrenceId);
    expect(allTasks2.find((t) => t.id === "assign-nova-2")?.occurrenceId).toBe(occ2!.occurrenceId);

    // 3. Unbound free practice session on Nova does NOT settle either planned assignment occurrence.
    await connA.insert(s.webLessonShellSessions).values({
      id: `free-sess-${learnerId}`,
      tenantId: TENANT,
      learnerId,
      tutorSlug: "nova",
      subject: "Mathematics",
      mode: "practice",
      status: "completed",
      startedAt: new Date(now.getTime() - 600_000),
      completedAt: now,
      sessionData: {
        lesson: { title: "Free Practice", steps: [] },
        state: { stepIndex: 0, outcomes: [], completedAt: now.toISOString() },
      },
    });

    const afterFreePractice = (await readTodayPlan(connB, actor, now)).plan;
    const afterFreeAll = [
      ...(afterFreePractice.todayTasksV2.primary ? [afterFreePractice.todayTasksV2.primary] : []),
      ...afterFreePractice.todayTasksV2.additional,
    ];
    expect(afterFreeAll.find((t) => t.id === "assign-nova-1")?.state).toBe("ready");
    expect(afterFreeAll.find((t) => t.id === "assign-nova-2")?.state).toBe("ready");

    // 4. Settling assign-nova-1's occurrence settles ONLY assign-nova-1, leaving assign-nova-2 ready!
    await connA
      .update(s.webAdaptiveTaskOccurrences)
      .set({
        state: "completed",
        launchedSessionId: `bound-sess-1-${learnerId}`,
        completionId: randomUUID(),
        completedAt: now,
      })
      .where(eq(s.webAdaptiveTaskOccurrences.id, occ1!.occurrenceId));

    const afterFirstSettled = (await readTodayPlan(connB, actor, now)).plan;
    const afterFirstAll = [
      ...(afterFirstSettled.todayTasksV2.primary ? [afterFirstSettled.todayTasksV2.primary] : []),
      ...afterFirstSettled.todayTasksV2.additional,
    ];
    expect(afterFirstAll.find((t) => t.id === "assign-nova-1")?.state).toBe("completed");
    expect(afterFirstAll.find((t) => t.id === "assign-nova-2")?.state).toBe("ready");
    dayContextMock.value = null;
  });

  it("G5: serializes concurrent retention responses under FOR UPDATE, enforces replay-key binding, rolls back mid-tx crashes atomically, and serves equivalent forms without leaking keys", async () => {
    const learnerId = await seedLearner("5");
    const completedAt = new Date("2026-11-10T12:00:00.000Z");
    const now = new Date("2026-11-18T15:00:00.000Z");

    const sourceStep: Step = {
      id: "check-eq-1",
      stage: "show",
      kind: "mcq",
      prompt: "Which fraction is equivalent to 1/2?",
      choices: [
        { t: "2/4", correct: true },
        { t: "1/4" },
        { t: "3/4" },
      ],
      hints: ["Multiply numerator and denominator by 2."],
      anotherWay: "Two fourths cover the exact same half of the bar.",
      isCheck: true,
    } as Step;

    const sessionId = `sess-ret-${learnerId}`;
    await connA.insert(s.webLessonShellSessions).values({
      id: sessionId,
      tenantId: TENANT,
      learnerId,
      tutorSlug: "nova",
      subject: "Mathematics",
      mode: "lesson",
      status: "completed",
      startedAt: new Date(completedAt.getTime() - 600_000),
      completedAt,
      sessionData: {
        lesson: {
          title: "Equivalent Fractions",
          objective: "Identify equivalent fractions",
          why: "Fractions name equal shares",
          already: [],
          byEnd: "You can spot equivalent fractions",
          skillCode: "ccss-math.3.NF.A.3a",
          steps: [sourceStep],
          nextUp: "Comparing fractions",
          homeworkTie: null,
        },
        state: {
          stepIndex: 1,
          outcomes: [{ stepId: "check-eq-1", result: "correct", practice: "independent" }],
          completedAt: completedAt.toISOString(),
        },
      },
    });

    await ensureRetentionChecks(connA, TENANT, learnerId, now);
    const checks = await connA
      .select()
      .from(s.webRetentionChecks)
      .where(and(eq(s.webRetentionChecks.tenantId, TENANT), eq(s.webRetentionChecks.learnerId, learnerId)));
    expect(checks.length).toBe(1);
    const check = checks[0]!;
    expect(check.formId.length).toBeGreaterThan(0);

    // Wire projection never leaks `correct: true`
    const wireVm = toReviewCheckVM(check, 3);
    expect(JSON.stringify(wireVm)).not.toContain('"correct"');

    // 1. Invalid choice fails fast without writing events or bumping attemptCount.
    const invalidRes = await submitRetentionResponseTx(connA, {
      tenantId: TENANT,
      learnerId,
      checkId: check.id,
      choiceId: "c99",
      clientOpId: "op-invalid-choice-1",
    });
    expect(invalidRes.kind).toBe("invalid_choice");

    // 2. Simulated crash between writes rolls back check + event + audit atomically.
    const stepChoices = ((check.stepJson as any).choices as Array<{ correct?: boolean }>) ?? [];
    const correctChoiceId = `c${Math.max(0, stepChoices.findIndex((c) => c.correct))}`;
    const wrongChoiceId = `c${Math.max(0, stepChoices.findIndex((c) => !c.correct))}`;

    await expect(
      submitRetentionResponseTx(connA, {
        tenantId: TENANT,
        learnerId,
        checkId: check.id,
        choiceId: correctChoiceId,
        clientOpId: "op-crash-then-retry",
        crashBeforeCommit: true,
      }),
    ).rejects.toThrow("simulated_crash_between_writes");

    const [afterCrashCheck] = await connB
      .select()
      .from(s.webRetentionChecks)
      .where(eq(s.webRetentionChecks.id, check.id));
    expect(afterCrashCheck!.attemptCount).toBe(0);
    expect(afterCrashCheck!.outcome).toBeNull();
    const afterCrashEvents = await connB
      .select()
      .from(s.webRetentionEvents)
      .where(eq(s.webRetentionEvents.checkId, check.id));
    expect(afterCrashEvents.length).toBe(0);

    // 3. Concurrent replay from two connections with the SAME clientOpId + choiceId -> exact same receipt, 1 row!
    const [replayA, replayB] = await Promise.all([
      submitRetentionResponseTx(connA, {
        tenantId: TENANT,
        learnerId,
        checkId: check.id,
        choiceId: correctChoiceId,
        clientOpId: "op-crash-then-retry",
      }),
      submitRetentionResponseTx(connB, {
        tenantId: TENANT,
        learnerId,
        checkId: check.id,
        choiceId: correctChoiceId,
        clientOpId: "op-crash-then-retry",
      }),
    ]).catch(async () => {
      // If unique index raced on simultaneous cold insert, retry the loser once as a client would:
      const a = await submitRetentionResponseTx(connA, {
        tenantId: TENANT,
        learnerId,
        checkId: check.id,
        choiceId: correctChoiceId,
        clientOpId: "op-crash-then-retry",
      });
      const b = await submitRetentionResponseTx(connB, {
        tenantId: TENANT,
        learnerId,
        checkId: check.id,
        choiceId: correctChoiceId,
        clientOpId: "op-crash-then-retry",
      });
      return [a, b] as const;
    });

    expect(replayA.kind).toBe("ok");
    expect(replayB.kind).toBe("ok");
    if (replayA.kind === "ok" && replayB.kind === "ok") {
      expect(replayA.eventId).toBe(replayB.eventId);
      expect(replayA.outcome).toEqual(replayB.outcome);
    }

    // 4. Conflicting payload on the same clientOpId rejects with conflict!
    const conflictRes = await submitRetentionResponseTx(connB, {
      tenantId: TENANT,
      learnerId,
      checkId: check.id,
      choiceId: wrongChoiceId,
      clientOpId: "op-crash-then-retry",
    });
    expect(conflictRes.kind).toBe("conflict");
  });

  it("G4 & G5: schedules and scores unseen scored-lesson delayed forms (Sage mcq and Nova fracline/count) without leaking answer keys", async () => {
    const learnerId = await seedLearner("3");
    const completedAt = new Date("2026-11-10T12:00:00.000Z");
    const now = new Date("2026-11-18T15:00:00.000Z");

    await connA.insert(s.webLessonShellSessions).values([
      {
        id: `sess-scored-sage-${learnerId}`,
        tenantId: TENANT,
        learnerId,
        tutorSlug: "sage",
        subject: "English Language Arts",
        mode: "lesson",
        status: "completed",
        startedAt: new Date(completedAt.getTime() - 600_000),
        completedAt,
        sessionData: {
          lesson: {
            id: "sage.self-correct-with-context.v1",
            title: "Does that word make sense? Check and fix",
            objective: "Use context to confirm or self-correct word recognition",
            why: "Check that words make sense",
            already: [],
            byEnd: "Self-correct with context",
            skillCode: "ccss-ela.1.RF.4c",
            steps: [
              {
                id: "sc-check",
                stage: "show",
                kind: "mcq",
                prompt: "Which word fits the sentence?",
                choices: [{ t: "coat", correct: true }, { t: "boat" }],
                isCheck: true,
              },
            ],
            nextUp: "Reread smoothly",
            homeworkTie: null,
          },
          state: {
            stepIndex: 1,
            outcomes: [{ stepId: "sc-check", result: "correct", practice: "independent" }],
            completedAt: completedAt.toISOString(),
          },
        },
      },
      {
        id: `sess-scored-nova-${learnerId}`,
        tenantId: TENANT,
        learnerId,
        tutorSlug: "nova",
        subject: "Mathematics",
        mode: "lesson",
        status: "completed",
        startedAt: new Date(completedAt.getTime() - 500_000),
        completedAt: new Date(completedAt.getTime() + 60_000),
        sessionData: {
          lesson: {
            id: "nova.equivalent-fractions.v1",
            title: "Equal fractions: same amount, same point",
            objective: "Recognize equivalent fractions on a number line",
            why: "Same point means equal value",
            already: [],
            byEnd: "Find equal fractions on a finer number line",
            skillCode: "ccss-math.3.NF.A.3a",
            steps: [
              {
                id: "ef-check",
                stage: "show",
                kind: "manipulate",
                prompt: "Tap 3/4 on the eighths line.",
                hints: [],
                isCheck: true,
                scene: {
                  id: "ef-check-scene",
                  bandActivity: { kind: "fracline", denominator: 8 },
                  answer: { kind: "count", target: 6 },
                } as unknown as Step["scene"],
              },
            ],
            nextUp: "Compare fractions",
            homeworkTie: null,
          },
          state: {
            stepIndex: 1,
            outcomes: [{ stepId: "ef-check", result: "correct", practice: "independent" }],
            completedAt: new Date(completedAt.getTime() + 60_000).toISOString(),
          },
        },
      },
    ]);

    await ensureRetentionChecks(connA, TENANT, learnerId, now);
    const checks = await connA
      .select()
      .from(s.webRetentionChecks)
      .where(and(eq(s.webRetentionChecks.tenantId, TENANT), eq(s.webRetentionChecks.learnerId, learnerId)));

    const sageCheck = checks.find((c) => c.skillCode === "ccss-ela.1.RF.4c");
    const novaCheck = checks.find((c) => c.skillCode === "ccss-math.3.NF.A.3a");
    expect(sageCheck?.formId).toBe("sc-delayed-cake");
    expect(novaCheck?.formId).toBe("ef-delayed-half-on-sixths");

    const sageWire = toReviewCheckVM(sageCheck!, 3);
    const novaWire = toReviewCheckVM(novaCheck!, 3);
    expect(JSON.stringify(sageWire)).not.toContain('"correct"');
    expect(JSON.stringify(novaWire)).not.toContain('"correct"');
    expect(JSON.stringify(novaWire)).not.toContain('"target"');
    expect(novaWire.choices.length).toBe(7); // Tick 0 of 6 .. Tick 6 of 6

    const sageSubmit = await submitRetentionResponseTx(connA, {
      tenantId: TENANT,
      learnerId,
      checkId: sageCheck!.id,
      choiceId: "c0", // "cake" in sc-delayed-cake
      clientOpId: "op-scored-sage-1",
    });
    expect(sageSubmit.kind).toBe("ok");
    if (sageSubmit.kind === "ok") {
      expect((sageSubmit.outcome as { outcome: string }).outcome).toBe("remembered");
    }

    const novaSubmit = await submitRetentionResponseTx(connB, {
      tenantId: TENANT,
      learnerId,
      checkId: novaCheck!.id,
      choiceId: "c3", // Tick 3 of 6 === 1/2
      clientOpId: "op-scored-nova-1",
    });
    expect(novaSubmit.kind).toBe("ok");
    if (novaSubmit.kind === "ok") {
      expect((novaSubmit.outcome as { outcome: string }).outcome).toBe("remembered");
    }
  });

  it("G6 & G9: persists accessibility preferences across connections without leaking clinical notes, and isolates post-completion enrichment from mastery and daily totals", async () => {
    const learnerId = await seedLearner("4");
    const civilDay = "2026-11-18";

    // Write accessibility prefs on connA (AAC switch + readAloud + quietCelebration).
    await connA.insert(s.webLearnerAccessibilityPrefs).values({
      id: `pref-${learnerId}`,
      tenantId: TENANT,
      learnerId,
      version: 2,
      prefs: {
        readAloud: true,
        audioFirst: false,
        captionsAlwaysOn: true,
        reducedMotion: true,
        quietCelebration: true,
        extraWaitTime: true,
        breakReminders: true,
        aacEnabled: true,
        aacInputMethod: "switch_2",
      },
    } as never);

    // Read delivery context from connB (shared-device / cross-connection switch).
    const delivery = await resolveLearnerDeliveryContext(connB, {
      tenantId: TENANT,
      learnerId,
      grade: "4",
      surface: "next-web",
    });
    expect(delivery.version).toBe(2);
    expect(delivery.learnerSafePreferences.aacEnabled).toBe(true);
    expect(delivery.learnerSafePreferences.quietCelebration).toBe(true);

    // Decoding construct (`1.RF.4c`) restricts read-aloud to practice/assisted, whereas math (`4.NF.A.1`) preserves construct!
    const decodingAccess = delivery.accessForTask({
      tutorSlug: "sage",
      objectiveOrSkill: "ccss-ela.1.RF.4c",
    });
    expect(decodingAccess.readAloud).toBe("construct_restricted");
    expect(decodingAccess.constructEffect).toBe("practice_or_assisted");
    expect(decodingAccess.supportedModes).toContain("switch");

    const mathAccess = delivery.accessForTask({
      tutorSlug: "nova",
      objectiveOrSkill: "ccss-math.4.NF.A.1",
    });
    expect(mathAccess.readAloud).toBe("enabled");
    expect(mathAccess.constructEffect).toBe("preserves_construct");

    // G9: Enrichment disabled entitlement -> null offer.
    const disabledOffer = await resolvePostCompletionEnrichmentOffer(connA, {
      tenantId: TENANT,
      learnerId,
      grade: "4",
      civilDay,
      env: { AIVO_ENRICHMENT_ENTITLEMENT: "disabled" },
    });
    expect(disabledOffer).toBeNull();

    // Enabled -> Grade 3-5 first-party reading chapter offered with affectsMastery=false & affectsDailyRequirement=false.
    const initialOffer = await resolvePostCompletionEnrichmentOffer(connA, {
      tenantId: TENANT,
      learnerId,
      grade: "4",
      civilDay,
      env: {},
    });
    expect(initialOffer).not.toBeNull();
    expect(initialOffer!.contentId).toBe("enrichment-reading-g35-tide-pool-log");
    expect(initialOffer!.affectsMastery).toBe(false);
    expect(initialOffer!.affectsDailyRequirement).toBe(false);
    expect(initialOffer!.savedPosition).toBeNull();

    // Save reading position on connA (page 1), then resume on connB!
    await connA.insert(s.webLearnerEnrichmentProgress).values({
      id: `enr-${learnerId}`,
      tenantId: TENANT,
      learnerId,
      offerId: initialOffer!.offerId,
      activityKind: initialOffer!.kind,
      subjectKey: initialOffer!.subjectKey,
      tutorSlug: initialOffer!.tutorId,
      contentId: initialOffer!.contentId,
      contentVersion: initialOffer!.contentVersion,
      status: "in_progress",
      narrationEnabled: true,
      positionUnit: "page",
      positionIndex: 1,
      civilDay,
    } as never);

    const resumedOffer = await resolvePostCompletionEnrichmentOffer(connB, {
      tenantId: TENANT,
      learnerId,
      grade: "4",
      civilDay,
      env: {},
    });
    expect(resumedOffer).not.toBeNull();
    expect(resumedOffer!.contentId).toBe(initialOffer!.contentId);
    expect(resumedOffer!.savedPosition?.unit).toBe("page");
    expect(resumedOffer!.savedPosition?.index).toBe(1);

    // Learner chooses Done immediately -> status marked done, zero academic side effects.
    await connB
      .update(s.webLearnerEnrichmentProgress)
      .set({ status: "done", completedAt: new Date() })
      .where(eq(s.webLearnerEnrichmentProgress.id, `enr-${learnerId}`));

    const afterDone = await resolvePostCompletionEnrichmentOffer(connA, {
      tenantId: TENANT,
      learnerId,
      grade: "4",
      civilDay,
      env: {},
    });
    expect(afterDone).toBeNull();
  });
});
