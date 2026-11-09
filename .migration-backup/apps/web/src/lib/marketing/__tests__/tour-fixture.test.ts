/**
 * The product tour's synthetic fixture is a WIRE lesson (A06): it carries no
 * answer key anywhere, so `projectLessonForClient` has nothing to strip, and
 * the only place the right answer exists is the separate `TOUR_REVEAL`. The
 * rest of the suite ties the fixture to the real product contracts so the
 * demo cannot claim a field the backend lacks: RenderProfile parses through
 * the shell schema, the tutor identity equals the registry entry, every
 * learner-facing string resolves in the English catalog, and the two claims
 * the tour makes about hints hold against the REAL scoring ladder and summary
 * builder: the demo step forgives one asked-for hint, and hinted work is
 * reported as supported, apart from work done alone.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildSessionSummary,
  getTutorShell,
  initShellState,
  lessonSchema,
  projectLessonForClient,
  renderProfileSchema,
  scoreAnswer,
  type Step,
  type StepOutcome,
} from "@aivo/lesson-shell";
import {
  buildTourFixture,
  TOUR_DEMO_STEP_ID,
  TOUR_FACTS,
  TOUR_REVEAL,
  TOUR_SUPPORT_CONFIGS,
  TOUR_TUTOR,
  type TourTranslate,
} from "../tour-fixture";

const identity: TourTranslate = (key) => key;

const en = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages/en.json"), "utf8")) as Record<string, unknown>;
const lookup = (dotted: string): unknown =>
  dotted.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), en);
/** The English catalog scoped like the island scopes it — a missing key throws. */
const english: TourTranslate = (key) => {
  const v = lookup(`marketing.gtm.tour.walkthrough.data.${key}`);
  if (typeof v !== "string") throw new Error(`Missing i18n key: marketing.gtm.tour.walkthrough.data.${key}`);
  return v;
};

/** Every object key in a value, recursively (arrays included). */
function allKeys(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => allKeys(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out.add(k);
      allKeys(v, out);
    }
  }
  return out;
}

/**
 * The wire shape of a key-free lesson: the client projection (C03) never
 * ships the scaffold copy itself — hints and "another way" travel as counts
 * the ladder UI renders from, and the reduced choice subset travels only to
 * a learner whose render profile reduces choices. Nothing else changes, so
 * any other difference would be a stripped key.
 */
function wireShape(lesson: ReturnType<typeof buildTourFixture>["lesson"], reducedChoices: boolean) {
  return {
    ...lesson,
    steps: lesson.steps.map((step) => {
      const { hints, anotherWay, feedbackRight: _feedbackRight, reduced, ...rest } = step;
      return {
        ...rest,
        ...(reduced && reducedChoices ? { reduced } : {}),
        hintCount: (hints ?? []).length,
        hasAnotherWay: Boolean(anotherWay),
      };
    }),
  };
}

describe("tour fixture is key-free on the wire (A06)", () => {
  for (const [label, t] of [
    ["identity translator", identity],
    ["English catalog", english],
  ] as const) {
    it(`${label}: projectLessonForClient(lesson) changes only the scaffold channel — nothing to strip`, () => {
      const fixture = buildTourFixture(t);
      // The aac configuration reduces choices: the 2-item field travels.
      expect(projectLessonForClient(fixture.lesson, { reducedChoices: true })).toEqual(wireShape(fixture.lesson, true));
      // The focus configuration does not: the subset (which always keeps the
      // revealed choice) stays off the wire for that learner.
      expect(projectLessonForClient(fixture.lesson, { reducedChoices: false })).toEqual(wireShape(fixture.lesson, false));
    });
  }

  it("no `correct`, `answer` or `masteryDelta` key exists anywhere in the fixture", () => {
    const keys = allKeys(buildTourFixture(english));
    for (const forbidden of ["correct", "answer", "masteryDelta"]) expect(keys.has(forbidden), forbidden).toBe(false);
  });

  it("the stored-lesson schema rejects it for exactly that reason: the mcq step carries no key", () => {
    const parsed = lessonSchema.safeParse(buildTourFixture(english).lesson);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const messages = parsed.error.issues.map((i) => i.message);
      expect(messages.some((m) => m.includes("need a correct choice"))).toBe(true);
      // Nothing else is structurally wrong: welcome first, a reflect stage, a scored activity.
      expect(messages.filter((m) => !m.includes("need a correct choice"))).toEqual([]);
    }
  });

  it("the reveal is a separate object whose indexes point at existing choices and survive the reduced subset", () => {
    const fixture = buildTourFixture(english);
    const step = fixture.lesson.steps[fixture.demoStepIndex];
    expect(step.id).toBe(TOUR_DEMO_STEP_ID);
    expect(step.kind).toBe("mcq");
    const choices = step.choices ?? [];
    expect(choices.length).toBeGreaterThanOrEqual(2);
    expect(TOUR_REVEAL.choiceIndexes?.length).toBeGreaterThan(0);
    expect(TOUR_REVEAL.order).toBeUndefined();
    expect(TOUR_REVEAL.sceneResponse).toBeUndefined();
    for (const index of TOUR_REVEAL.choiceIndexes ?? []) {
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(choices.length);
      // The switch-scan 2-item field must keep the revealed choice, as the engine guarantees live.
      expect(step.reduced).toContain(index);
    }
    expect(step.hints.length).toBeLessThanOrEqual(3);
  });
});

describe("tour fixture is tied to the real product contracts", () => {
  it("every learner-facing string is requested from the catalog and resolves to English copy, never a raw key", () => {
    const requested = new Set<string>();
    const fixture = buildTourFixture((key) => {
      requested.add(key);
      return english(key); // throws on a missing key
    });
    expect(requested.size).toBeGreaterThan(20);
    for (const key of requested) expect(english(key), key).not.toBe(key);
    // The fixture's learner-facing fields are translator output, not literals baked into code.
    const step = fixture.lesson.steps[fixture.demoStepIndex];
    for (const value of [fixture.learnerName, fixture.reason, fixture.lesson.title, step.prompt, ...(step.choices ?? []).map((c) => c.t), ...fixture.renderProfiles.aac.supports]) {
      expect([...requested].some((key) => english(key) === value), value).toBe(true);
    }
  });

  it("both support configurations are valid RenderProfile objects that differ in the flags the demo switches", () => {
    const fixture = buildTourFixture(english);
    for (const cfg of TOUR_SUPPORT_CONFIGS) expect(() => renderProfileSchema.parse(fixture.renderProfiles[cfg])).not.toThrow();
    const { focus, aac } = fixture.renderProfiles;
    expect(focus.reducedChoices).toBe(false);
    expect(aac.reducedChoices).toBe(true);
    expect(aac.largeText).toBe(true);
    expect(aac.switchScan).toBe(true);
    expect(focus.switchScan).toBe(false);
    expect(focus.supports).not.toEqual(aac.supports);
    expect(focus.supports.length).toBeGreaterThan(0);
    expect(aac.supports.length).toBeGreaterThan(0);
  });

  it("the tutor identity mirrors the lesson-shell registry entry for Nova", () => {
    const nova = getTutorShell("nova");
    expect(nova).not.toBeNull();
    const pick = (o: Record<string, unknown>) =>
      Object.fromEntries(["slug", "name", "emoji", "subject", "color", "tint", "border", "promise", "shell", "shellName"].map((k) => [k, o[k]]));
    expect(pick(TOUR_TUTOR as unknown as Record<string, unknown>)).toEqual(pick(nova as unknown as Record<string, unknown>));
  });

  it("the profile carries each provenance state exactly once and the summary each outcome exactly once — never conflated", () => {
    const fixture = buildTourFixture(english);
    expect(fixture.profile.map((r) => r.provenance).sort()).toEqual(["adult_reported", "not_assessed", "observed"]);
    expect(fixture.summary.map((r) => r.outcome).sort()).toEqual(["independent", "not_assessed", "supported"]);
    expect(fixture.facts).toBe(TOUR_FACTS);
    expect(TOUR_FACTS.syllabusAlignmentSupported).toBe(true);
  });
});

describe("the tour's hint claims hold against the real lesson shell", () => {
  const fixture = buildTourFixture(english);
  const step = fixture.lesson.steps[fixture.demoStepIndex];
  const nova = () => {
    const shell = getTutorShell("nova");
    if (!shell) throw new Error("nova missing from the lesson-shell registry");
    return shell;
  };
  /** The stored form of the demo step — the key lives server-side only, so the test adds it from TOUR_REVEAL. */
  const keyed = (): Step => ({
    ...step,
    choices: (step.choices ?? []).map((choice, i) => ({ ...choice, correct: (TOUR_REVEAL.choiceIndexes ?? []).includes(i) })),
  });
  const answer = { choiceIndex: (TOUR_REVEAL.choiceIndexes ?? [])[0] };

  it("the wire step grades nothing: without its key every choice is wrong to the ladder, so the page cannot mark a pick", () => {
    expect(scoreAnswer({ step, shell: nova(), answer, priorAttempts: 0, hintsUsed: 0 }).result).toBe("incorrect");
  });

  it("'asking for the first hint carries no penalty' is this step's real noHintPenalty rule — one asked-for hint keeps full credit, more or a miss does not", () => {
    expect(step.noHintPenalty).toBe(true);
    expect(step.hints.length).toBeGreaterThanOrEqual(2);
    const score = (priorAttempts: number, hintsUsed: number) => scoreAnswer({ step: keyed(), shell: nova(), answer, priorAttempts, hintsUsed });
    const alone = score(0, 0);
    expect(alone.result).toBe("correct");
    expect(alone.masteryDelta).toBeGreaterThan(0);
    expect(score(0, 1).masteryDelta).toBe(alone.masteryDelta);
    expect(score(0, 2).masteryDelta).toBeLessThan(alone.masteryDelta);
    // The hint auto-revealed after a miss is not an asked-for hint.
    expect(score(1, 1).masteryDelta).toBeLessThan(alone.masteryDelta);
  });

  it("the real summary builder reports work done with a hint as supported, apart from work done alone; read-aloud and breaks are recorded, not counted against", () => {
    const now = new Date("2026-09-21T10:00:00Z");
    const outcome = (over: Partial<StepOutcome>): StepOutcome => ({
      stepId: step.id,
      kind: "mcq",
      stage: "practice",
      result: "correct",
      attempts: 1,
      hintsUsed: 0,
      masteryDelta: 8,
      starsDelta: 1,
      response: answer,
      isCheck: false,
      skillCode: fixture.lesson.skillCode,
      answeredAt: now.toISOString(),
      ...over,
    });
    // Mirrors the fixture's summary rows: ordered numbers without hints; shared snacks with the read-aloud and one hint; one break.
    const state = {
      ...initShellState({ now, mode: "lesson", masteryStart: 40 }),
      hintsUsed: 1,
      breaks: 1,
      outcomes: [outcome({ stepId: "tour-ordered" }), outcome({ hintsUsed: 1 })],
    };
    const summary = buildSessionSummary({
      learnerId: "tour-synthetic",
      learnerName: fixture.learnerName,
      shell: nova(),
      lesson: fixture.lesson,
      state,
      renderProfile: fixture.renderProfiles.focus,
      now,
      completed: true,
    });
    expect(summary.scored).toBe(true);
    expect(summary.independent).toEqual({ solo: 1, supported: 1 });
    expect(summary.supportsActive).toEqual(fixture.renderProfiles.focus.supports);
    expect(summary.hintsUsed).toBe(1);
    expect(summary.breaks).toBe(1);
  });
});
