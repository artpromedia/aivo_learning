/**
 * Homework Teaching Studio — Degraded Local Intake, 16-Domain/14-Tutor Catalog,
 * and Learner Storage Hygiene Regression Suite.
 *
 * Covers:
 *  - HWI-02: Local durable homework intake lifecycle (pending -> confirmed -> prepare resolution,
 *            rejection invalidation, and cross-learner isolation) on real PGlite.
 *  - HWI-01 / HWI-04 / HWF-01: 16 canonical homework experiences across all 14 canonical TutorKeys
 *            with answer-withholding parallel models and Reading/Writing & Life-Skills/EF disambiguation.
 *  - HWF-06 / HW21: Scoped homework scratchpad & progress localStorage purging on sign-out and learner switch.
 */
import { describe, expect, it, beforeEach } from "vitest";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { createTestDb, type Db } from "../db/client";
import {
  createLocalHomeworkIntake,
  confirmLocalHomeworkIntake,
  rejectLocalHomeworkIntake,
  resolveConfirmedLocalHomeworkIntake,
} from "../services/lesson-shell/store";
import {
  HOMEWORK_DOMAIN_CATALOG,
  DETECTED_SUBJECT_TO_TUTOR_ALL,
  resolveHomeworkStudioDomain,
  extractOriginalVsAdaptedProblem,
} from "@/components/learner/homework/homeworkStudioModel";
import { scratchpadStorageKey } from "@/components/learner/homework/HomeworkScratchpadOverlay";
import { homeworkProgressCacheKey } from "@/components/learner/homework/useHomeworkItemProgress";
import {
  activateLessonShellAccount,
  purgeLessonShellClientStores,
} from "@/lib/lesson-shell/clientStoreScope";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
  };
}

describe("Homework Teaching Studio — Local Intake, 16-Domain Catalog & Storage Hygiene", () => {
  let db: Db;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it("HWI-02: persists local degraded homework intake, enforces confirmation before prepare, and isolates learners", async () => {
    const tenantId = "tenant-hw-local";
    const learnerA = "learner-alpha";
    const learnerB = "learner-beta";
    const exactTask = "Balance Fe + O2 -> Fe2O3 and explain conservation of atoms.";

    const { intakeId } = await createLocalHomeworkIntake(db, {
      tenantId,
      learnerId: learnerA,
      tutorSlug: "spark",
      detectedSubject: "Science",
      confidence: "keyword",
      taskText: exactTask,
    });

    // Unconfirmed intake must be rejected by prepare's resolver
    const beforeConfirm = await resolveConfirmedLocalHomeworkIntake(db, {
      tenantId,
      learnerId: learnerA,
      intakeId,
    });
    expect(beforeConfirm).toEqual({ kind: "unconfirmed" });

    // Confirm locks the exact learner task
    const confirmed = await confirmLocalHomeworkIntake(db, {
      tenantId,
      intakeId,
      objective: null,
    });
    expect(confirmed).toMatchObject({
      intakeId,
      learnerId: learnerA,
      status: "confirmed",
      objective: { objectiveText: exactTask },
      tutorSlug: "spark",
    });

    const resolved = await resolveConfirmedLocalHomeworkIntake(db, {
      tenantId,
      learnerId: learnerA,
      intakeId,
    });
    expect(resolved).toEqual({
      kind: "confirmed",
      taskText: exactTask,
      tutorSlug: "spark",
    });

    // Cross-learner read must NOT resolve another learner's intake
    const wrongLearner = await resolveConfirmedLocalHomeworkIntake(db, {
      tenantId,
      learnerId: learnerB,
      intakeId,
    });
    expect(wrongLearner).toEqual({ kind: "not_local" });

    // Rejecting invalidates confirmation ("Fix my question")
    const rejected = await rejectLocalHomeworkIntake(db, { tenantId, intakeId });
    expect(rejected).toEqual({ intakeId, learnerId: learnerA, status: "rejected" });

    const afterReject = await resolveConfirmedLocalHomeworkIntake(db, {
      tenantId,
      learnerId: learnerA,
      intakeId,
    });
    expect(afterReject).toEqual({ kind: "unconfirmed" });
  });

  it("HWI-01 & HWI-04: defines all 16 canonical domain experiences across all 14 canonical TutorKeys", () => {
    expect(HOMEWORK_DOMAIN_CATALOG).toHaveLength(16);

    const domainKeys = new Set(HOMEWORK_DOMAIN_CATALOG.map((d) => d.domainKey));
    expect(domainKeys.size).toBe(16);

    const coveredTutors = new Set(HOMEWORK_DOMAIN_CATALOG.map((d) => d.tutorSlug));
    expect([...coveredTutors].sort()).toEqual([...ALL_TUTOR_KEYS].sort());

    for (const spec of HOMEWORK_DOMAIN_CATALOG) {
      expect(spec.studioTitle.length).toBeGreaterThan(5);
      expect(spec.parallelModel.parallelPrompt.length).toBeGreaterThan(15);
      expect(spec.parallelModel.steps.length).toBeGreaterThanOrEqual(2);
      expect(spec.parallelModel.integrityNote.length).toBeGreaterThan(10);
      expect(spec.guidedPrompts.length).toBeGreaterThanOrEqual(2);
      expect(spec.coachPrompts.length).toBeGreaterThanOrEqual(2);
    }

    // Disambiguates Reading vs Writing on Sage and Life Skills vs EF on Compass
    expect(
      resolveHomeworkStudioDomain({
        subject: "ela",
        tutorSlug: "sage",
        problemText: "Write a persuasive paragraph with a clear thesis and supporting evidence.",
      })?.domainKey,
    ).toBe("writing");
    expect(
      resolveHomeworkStudioDomain({
        subject: "reading",
        tutorSlug: "sage",
        problemText: "What inference can you make from paragraph 2?",
      })?.domainKey,
    ).toBe("reading");
    expect(
      resolveHomeworkStudioDomain({
        tutorSlug: "compass",
        problemText: "Plan a grocery budget and safe kitchen steps for making soup.",
      })?.domainKey,
    ).toBe("life_skills");
    expect(DETECTED_SUBJECT_TO_TUTOR_ALL.COMPUTER_SCIENCE).toBe("pixel");
    expect(DETECTED_SUBJECT_TO_TUTOR_ALL.WORLD_LANGUAGES).toBe("lingua");
    expect(DETECTED_SUBJECT_TO_TUTOR_ALL.ART).toBe("muse");
    expect(DETECTED_SUBJECT_TO_TUTOR_ALL.MUSIC).toBe("cadence");
    expect(DETECTED_SUBJECT_TO_TUTOR_ALL.SEL).toBe("harmony");
    expect(DETECTED_SUBJECT_TO_TUTOR_ALL.PE_HEALTH).toBe("vigor");

    // Preserves raw original wording alongside adapted wording and visual supports
    const fidelity = extractOriginalVsAdaptedProblem({
      problem_number: 1,
      original: "Evaluate 3(x - 2) = 12.",
      adapted: "Find x when 3 groups of (x - 2) make 12.",
      visual_supports: ["Balance hanger model"],
    });
    expect(fidelity.hasDistinctOriginal).toBe(true);
    expect(fidelity.originalText).toBe("Evaluate 3(x - 2) = 12.");
    expect(fidelity.displayAdapted).toBe("Find x when 3 groups of (x - 2) make 12.");
    expect(fidelity.visualSupports).toEqual(["Balance hanger model"]);
  });

  it("HWF-06 & HW21: scopes homework scratchpad/progress keys and purges prior learner keys on switch & sign-out", async () => {
    const storage = createMemoryStorage();
    const keyL1Scratch = scratchpadStorageKey({
      learnerId: "user-1:learner-1",
      assignmentId: "hw-10",
      assignmentVersion: 2,
      questionNumber: 3,
    });
    const keyL1Progress = homeworkProgressCacheKey("user-1:learner-1", "hw-10", 2);
    const keyLegacyScratch = "aivo.homework-scratchpad.v1.hw-10.1";
    const keyL2Scratch = scratchpadStorageKey({
      learnerId: "user-1:learner-2",
      assignmentId: "hw-10",
      assignmentVersion: 2,
      questionNumber: 3,
    });

    activateLessonShellAccount("user-1:learner-1", storage);
    storage.setItem(keyL1Scratch, '{"strokes":[[[1,2]]]}');
    storage.setItem(keyL1Progress, '{"clientRevision":4}');
    storage.setItem(keyLegacyScratch, '{"strokes":[[[9,9]]]}');
    storage.setItem(keyL2Scratch, '{"strokes":[[[5,6]]]}');

    // Switching from learner-1 to learner-2 purges learner-1 + legacy keys and keeps learner-2's scoped key
    activateLessonShellAccount("user-1:learner-2", storage);
    await new Promise((r) => setTimeout(r, 10));

    expect(storage.getItem(keyL1Scratch)).toBeNull();
    expect(storage.getItem(keyL1Progress)).toBeNull();
    expect(storage.getItem(keyLegacyScratch)).toBeNull();
    expect(storage.getItem(keyL2Scratch)).toBe('{"strokes":[[[5,6]]]}');

    // Full sign-out purges all remaining homework keys
    await purgeLessonShellClientStores(undefined, storage);
    expect(storage.getItem(keyL2Scratch)).toBeNull();
  });
});

describe("an unresolved homework subject has no default domain", () => {
  it("resolves OTHER, empty and unknown subjects to null, never to math", async () => {
    const { resolveHomeworkStudioDomain: resolve, isUnresolvedHomeworkSubject, selectHomeworkModelCard } = await import(
      "@/components/learner/homework/homeworkStudioModel"
    );
    for (const subject of ["OTHER", "other", "", null, undefined, "UNKNOWN_SUBJECT"]) {
      expect(resolve({ subject, detectedSubject: subject })).toBeNull();
      expect(isUnresolvedHomeworkSubject(subject)).toBe(true);
    }
    expect(isUnresolvedHomeworkSubject("GEOGRAPHY")).toBe(false);
    // With no domain the example card is the neutral cue, not a math card.
    const problemText = "Which continent is Kenya in?";
    expect(selectHomeworkModelCard({ domain: resolve({ detectedSubject: "OTHER", problemText }), problemText }).kind).toBe("neutral");
  });
});
