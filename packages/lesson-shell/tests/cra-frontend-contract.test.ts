/**
 * CR-A: the shared parts of the front-end contract requests R1, R5 and R12.
 * The route behaviour is tested against Postgres in learning-svc
 * (`tests/cra-frontend-contract-routes.test.ts`); this file pins what both
 * runtimes and both clients import:
 *   - the work receipt's `assistance` and `inputMode`, and the rule that
 *     `independent` never sits beside recorded instructional help;
 *   - the unscored alternative as one shape for every banked domain schema;
 *   - the listening stimulus on the payload contract;
 *   - a passed step in the shell state and in the adult summary.
 */
import { describe, expect, it } from "vitest";
import {
  BANKED_DOMAIN_RESPONSE_VERSION,
  BANKED_RESPONSE_REASONS,
  BANKED_RESPONSE_STATUSES,
  BANKED_RESPONSE_VALUE_SCHEMAS,
  BANKED_UNSCORED_ALTERNATE_REASONS,
  bankedUnscoredAlternate,
  bankedUnscoredAlternateSchema,
  claimsBankedUnscoredAlternate,
} from "../src/banked-domain-response.js";
import { acceptsDomainTaskStimulus, domainTaskSchema, domainTaskStimulusOf, domainTaskStimulusSchema, isListeningIdentificationSchema } from "../src/domain-tasks.js";
import {
  LEARNER_WORK_ASSISTANCE,
  LEARNER_WORK_CONTRACT_VERSION,
  LEARNER_WORK_INSTRUCTIONAL_ASSISTANCE,
  classifyLearnerWork,
  learnerWorkAssistance,
  learnerWorkReceiptSchema,
  type LearnerWorkAssistanceFacts,
  type LearnerWorkVerdictFacts,
} from "../src/learner-work.js";
import { standardRenderProfile } from "../src/adaptation.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import { TUTOR_SHELLS } from "../src/registry.js";
import { buildSessionSummary, projectSummaryForAudience } from "../src/summary.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import * as client from "../src/client.js";

const help = (over: Partial<LearnerWorkAssistanceFacts> = {}): LearnerWorkAssistanceFacts => ({ hintsUsed: 0, priorAttempts: 0, answerExposed: false, ...over });
const facts = (over: Partial<LearnerWorkVerdictFacts> = {}): LearnerWorkVerdictFacts => ({
  result: "correct",
  masteryDelta: 8,
  hintsUsed: 0,
  priorAttempts: 0,
  answerExposed: false,
  practiceOnly: false,
  disposition: "response",
  ...over,
});

describe("R5: the work receipt's assistance and input mode", () => {
  it("names the five values the front end asked for", () => {
    expect([...LEARNER_WORK_ASSISTANCE]).toEqual(["none", "cue", "worked_example", "partner", "observation"]);
    expect([...LEARNER_WORK_INSTRUCTIONAL_ASSISTANCE]).toEqual(["cue", "worked_example"]);
    expect(client.learnerWorkAssistance).toBe(learnerWorkAssistance);
  });

  it("reads one value from the runtime's own records, the strongest that applies", () => {
    expect(learnerWorkAssistance(help())).toBe("none");
    // A hint rung, an answer after feedback, a served prompt, cue or partial model.
    expect(learnerWorkAssistance(help({ hintsUsed: 1 }))).toBe("cue");
    expect(learnerWorkAssistance(help({ priorAttempts: 1 }))).toBe("cue");
    for (const kind of ["strategy_prompt", "linguistic_cue", "partial_model"]) expect(learnerWorkAssistance(help({ supportKinds: [kind] }))).toBe("cue");
    // The answer was modelled.
    expect(learnerWorkAssistance(help({ answerExposed: true }))).toBe("worked_example");
    expect(learnerWorkAssistance(help({ solveTogether: true }))).toBe("worked_example");
    for (const kind of ["complete_model", "answer_reveal"]) expect(learnerWorkAssistance(help({ supportKinds: [kind] }))).toBe("worked_example");
    for (const reason of ["worked_example_narrated", "worked_example_served", "answer_exposed_by_support"]) {
      expect(learnerWorkAssistance(help({ practiceReason: reason }))).toBe("worked_example");
    }
    expect(learnerWorkAssistance(help({ hintsUsed: 2, answerExposed: true, inputMode: "partner" }))).toBe("worked_example");
    // An adult observation record; an adult co-learning or a partner-entered response.
    expect(learnerWorkAssistance(help({ adultObservation: true }))).toBe("observation");
    expect(learnerWorkAssistance(help({ practiceReason: "adult_co_learning" }))).toBe("partner");
    expect(learnerWorkAssistance(help({ inputMode: "partner" }))).toBe("partner");
    expect(learnerWorkAssistance(help({ adultObservation: true, inputMode: "partner" }))).toBe("observation");
    expect(learnerWorkAssistance(help({ hintsUsed: 1, inputMode: "partner" }))).toBe("cue");
    // Access is never assistance.
    expect(learnerWorkAssistance(help({ supportKinds: ["accommodation"], inputMode: "switch" }))).toBe("none");
  });

  it("does not guess: guided practice that is none of the five categories has no value", () => {
    for (const reason of ["teaching_guided_phase", "scored_lesson_practice", "target_read_aloud", "task_support_assistance"]) {
      expect(learnerWorkAssistance(help({ practiceReason: reason }))).toBeUndefined();
    }
    // A recorded category still wins over an uncategorized reason.
    expect(learnerWorkAssistance(help({ practiceReason: "teaching_guided_phase", hintsUsed: 1 }))).toBe("cue");
  });

  it("independent is never reported beside instructional help, whatever else the facts say", () => {
    for (const hintsUsed of [0, 1]) for (const priorAttempts of [0, 1]) for (const answerExposed of [false, true]) {
      for (const supportKinds of [[], ["strategy_prompt"], ["complete_model"], ["accommodation"]]) for (const inputMode of ["tap", "partner"]) {
        for (const practice of [null, "guided"] as const) {
          const assistance = learnerWorkAssistance(help({ hintsUsed, priorAttempts, answerExposed, supportKinds, inputMode }));
          const verdict = classifyLearnerWork(facts({ hintsUsed, priorAttempts, answerExposed, practice, assistance }));
          if (verdict.status === "independent") expect(assistance === "none" || assistance === "partner").toBe(true);
          if (assistance === "cue" || assistance === "worked_example") expect(verdict.status).toBe("supported");
        }
      }
    }
    // The ledger alone is enough: a served prompt with no hint rung left on the state.
    expect(classifyLearnerWork(facts({ assistance: "cue" }))).toEqual({ status: "supported", countsTowardMastery: true, reasonCode: "assistance_recorded" });
    expect(classifyLearnerWork(facts({ assistance: "worked_example" })).status).toBe("supported");
    // Partner-assisted entry and an unknown value do not lower a status by themselves.
    expect(classifyLearnerWork(facts({ assistance: "partner" })).status).toBe("independent");
    expect(classifyLearnerWork(facts({ assistance: "none" })).status).toBe("independent");
    expect(classifyLearnerWork(facts()).status).toBe("independent");
  });

  it("a pass carries the reason it was given with; an explicit skip keeps its own", () => {
    expect(classifyLearnerWork(facts({ disposition: "skipped", skipReason: "stimulus_unavailable" }))).toEqual({ status: "skipped", countsTowardMastery: false, reasonCode: "stimulus_unavailable" });
    expect(classifyLearnerWork(facts({ disposition: "skipped" }))).toEqual({ status: "skipped", countsTowardMastery: false, reasonCode: "learner_skipped" });
  });

  it("the receipt takes the two optional fields, and a receipt written before them still parses", () => {
    const before = {
      contractVersion: LEARNER_WORK_CONTRACT_VERSION,
      status: "independent",
      lessonSessionId: "11111111-1111-4111-8111-111111111111",
      stepId: "n5",
      binding: { itemKey: null, itemVersion: null, planVersion: 0 },
      revision: 0,
      workDigest: null,
      stimulus: null,
      attemptKey: "evt-1",
      revisedFrom: null,
      countsTowardMastery: true,
      reasonCode: null,
      recordedAt: "2026-01-01T00:00:00.000Z",
    };
    expect(learnerWorkReceiptSchema.safeParse(before).success).toBe(true);
    const parsed = learnerWorkReceiptSchema.parse(before);
    expect("assistance" in parsed).toBe(false);
    expect("inputMode" in parsed).toBe(false);
    expect(learnerWorkReceiptSchema.safeParse({ ...before, assistance: "none", inputMode: "switch" }).success).toBe(true);
    expect(learnerWorkReceiptSchema.safeParse({ ...before, assistance: "self_reported" }).success).toBe(false);
    expect(learnerWorkReceiptSchema.safeParse({ ...before, inputMode: "keyboard" }).success).toBe(false);
  });
});

describe("R12: the unscored alternative is one shape for every banked domain schema", () => {
  it("is the value the five families already take", () => {
    for (const reason of BANKED_UNSCORED_ALTERNATE_REASONS) {
      const value = bankedUnscoredAlternate(reason);
      expect(value).toEqual({ responseVersion: BANKED_DOMAIN_RESPONSE_VERSION, kind: "unscored_alternate", reason });
      expect(bankedUnscoredAlternateSchema.safeParse(value).success).toBe(true);
      for (const schema of Object.values(BANKED_RESPONSE_VALUE_SCHEMAS)) expect(schema.safeParse(value).success).toBe(true);
    }
    expect(bankedUnscoredAlternate("access_need", "native")).toEqual({ responseVersion: BANKED_DOMAIN_RESPONSE_VERSION, kind: "unscored_alternate", reason: "access_need", surface: "native" });
    expect(client.bankedUnscoredAlternate).toBe(bankedUnscoredAlternate);
  });

  it("is closed: the request's `access` reason, an extra field and a scored field are refused", () => {
    const value = bankedUnscoredAlternate("learner_choice");
    expect(bankedUnscoredAlternateSchema.safeParse({ ...value, reason: "access" }).success).toBe(false);
    expect(bankedUnscoredAlternateSchema.safeParse({ ...value, route: ["home", "park"] }).success).toBe(false);
    expect(bankedUnscoredAlternateSchema.safeParse({ kind: "unscored_alternate", reason: "learner_choice" }).success).toBe(false);
  });

  it("a claim is recognised whether or not it parses, and an answer is never mistaken for one", () => {
    expect(claimsBankedUnscoredAlternate(bankedUnscoredAlternate("learner_choice"))).toBe(true);
    expect(claimsBankedUnscoredAlternate({ responseVersion: BANKED_DOMAIN_RESPONSE_VERSION, kind: "unscored_alternate", reason: "access" })).toBe(true);
    expect(claimsBankedUnscoredAlternate({ responseVersion: "banked-domain-response@v9", kind: "unscored_alternate", reason: "learner_choice" })).toBe(true);
    for (const answer of [{ route: ["home"] }, { kind: "unscored_alternate" }, { responseVersion: BANKED_DOMAIN_RESPONSE_VERSION, kind: "note_identification", noteId: "mi" }, null, "unscored_alternate", []]) {
      expect(claimsBankedUnscoredAlternate(answer)).toBe(false);
    }
  });
});

describe("R1: the listening stimulus on the payload contract", () => {
  const stimulus = { kind: "audio", url: "https://media.example.test/stimuli/7f3a9c21.mp3", transcriptText: "A single piano note." };

  it("a note item may carry one, and it survives payload validation", () => {
    const task = { schema: "CAD-NOTE@v1", construct: "note-identification", scored: true, payload: { notes: ["do", "re", "mi"], stimulus } };
    expect(domainTaskSchema("CAD-NOTE@v1").parse(task).payload).toEqual(task.payload);
    expect(domainTaskStimulusOf(task.payload)).toEqual(stimulus);
    // Absent stays absent: nothing is defaulted in.
    const bare = domainTaskSchema("CAD-NOTE@v1").parse({ ...task, payload: { notes: ["do", "re", "mi"] } });
    expect("stimulus" in (bare.payload as object)).toBe(false);
    expect(domainTaskStimulusOf(bare.payload)).toBeNull();
  });

  it("the shape is closed, so nothing naming the answer can ride along", () => {
    expect(domainTaskStimulusSchema.safeParse({ kind: "audio", url: stimulus.url }).success).toBe(true);
    for (const bad of [{ ...stimulus, noteId: "mi" }, { ...stimulus, kind: "video" }, { kind: "audio" }, { kind: "audio", url: "" }, stimulus.url]) {
      expect(domainTaskStimulusSchema.safeParse(bad).success).toBe(false);
      expect(domainTaskStimulusOf({ notes: ["do"], stimulus: bad })).toBeNull();
    }
    const task = { schema: "CAD-NOTE@v1", construct: "note-identification", scored: true, payload: { notes: ["do"], stimulus: { ...stimulus, answer: "do" } } };
    expect(domainTaskSchema("CAD-NOTE@v1").safeParse(task).success).toBe(false);
  });

  it("names the schemas that take a stimulus, and the one whose answer needs it to be scored", () => {
    expect(acceptsDomainTaskStimulus("CAD-NOTE@v1")).toBe(true);
    expect(acceptsDomainTaskStimulus("LING-L@v1")).toBe(true);
    for (const other of ["CAD-BEAT@v1", "ECHO-COMM@v1", "SAGE-COMP@v1", "CAD-NOTE", null]) expect(acceptsDomainTaskStimulus(other)).toBe(false);
    expect(isListeningIdentificationSchema("CAD-NOTE@v1")).toBe(true);
    for (const other of ["LING-L@v1", "CAD-BEAT@v1", "ECHO-COMM@v1", null]) expect(isListeningIdentificationSchema(other)).toBe(false);
    const listening = { schema: "LING-L@v1", construct: "listening", scored: false, payload: { prompt: "Listen.", stimulus } };
    expect(domainTaskSchema("LING-L@v1").parse(listening).payload).toEqual(listening.payload);
  });

  it("an answer to an item with no stimulus has its own status and reason", () => {
    expect(BANKED_RESPONSE_STATUSES).toContain("stimulus_missing");
    expect(BANKED_RESPONSE_REASONS).toContain("stimulus_missing");
    expect(BANKED_UNSCORED_ALTERNATE_REASONS).toContain("stimulus_unavailable");
  });
});

describe("R12: a passed step in the shell state and the adult summary", () => {
  const template = NOVA_TEMPLATES[0];
  const lesson = template.lesson;
  const recorded = { result: "recorded" as const, masteryDelta: 0, starsDelta: 0, advance: true };

  function run(passAt: number[]) {
    let state = initShellState({ now: new Date("2026-07-01T10:00:00Z"), mode: "lesson", masteryStart: 64 });
    for (let i = 0; i < lesson.steps.length; i++) {
      const step = lesson.steps[i]!;
      state = { ...state, stepIndex: i };
      const pass = passAt.includes(i);
      state = applyAnswer({
        state,
        lesson,
        step,
        clientEventId: `s-${i}`,
        now: new Date(Date.parse(state.clockAt) + 60_000),
        outcome: pass ? recorded : { result: "correct", masteryDelta: step.masteryDelta ?? 0, starsDelta: 1, advance: true },
        response: {},
        hintsUsedThisStep: 0,
        skillCode: lesson.skillCode,
        skipped: pass ? { reason: "access_need" } : null,
      }).state;
    }
    return state;
  }
  const summarize = (state: ReturnType<typeof run>) =>
    buildSessionSummary({ learnerId: "l1", learnerName: "Maya", shell: TUTOR_SHELLS.nova, lesson, state, renderProfile: standardRenderProfile(), now: new Date("2026-07-01T10:20:00Z"), completed: true });

  it("a pass advances, is marked skipped and counts no attempt, star or mastery", () => {
    const checkIndex = lesson.steps.findIndex((s) => s.isCheck);
    const passAt = [1, checkIndex >= 0 ? checkIndex : 2];
    const state = run(passAt);
    const passed = state.outcomes.filter((o) => o.skipped);
    expect(passed.map((o) => o.stepId)).toEqual(passAt.sort((a, b) => a - b).map((i) => lesson.steps[i]!.id));
    for (const outcome of passed) {
      expect(outcome).toMatchObject({ result: "recorded", attempts: 0, masteryDelta: 0, starsDelta: 0, skipped: { reason: "access_need" } });
    }
    expect(state.outcomes.filter((o) => !o.skipped).every((o) => o.attempts === 1 && o.skipped === undefined)).toBe(true);
    expect(state.completedAt).not.toBeNull();
    expect(state.stars).toBe(lesson.steps.length - passAt.length);
  });

  it("only an advancing, zero-credit recorded outcome can be a pass", () => {
    const state = initShellState({ now: new Date("2026-07-01T10:00:00Z"), mode: "lesson", masteryStart: 64 });
    const step = lesson.steps[0]!;
    const scored = applyAnswer({
      state, lesson, step, clientEventId: "k1", now: new Date("2026-07-01T10:01:00Z"),
      outcome: { result: "correct", masteryDelta: 8, starsDelta: 1, advance: true },
      response: {}, hintsUsedThisStep: 0, skillCode: lesson.skillCode, skipped: { reason: "learner_choice" },
    }).state;
    expect(scored.outcomes[0]!.skipped).toBeUndefined();
    expect(scored.outcomes[0]!.attempts).toBe(1);
  });

  it("the summary counts passes as skipped, not attempted, and never as a missed check", () => {
    const checkIndex = lesson.steps.findIndex((s) => s.isCheck);
    const all = summarize(run([]));
    expect(all.skipped).toBeUndefined();
    expect(all.attempted).toBe(lesson.steps.length);

    const passAt = checkIndex >= 0 ? [1, checkIndex] : [1, 2];
    const summary = summarize(run(passAt));
    expect(summary.skipped).toBe(2);
    expect(summary.attempted).toBe(lesson.steps.length - 2);
    expect(summary.flagsUsed).toContain("Skipped 2 steps without answering (not scored)");
    expect(summary.flagsUsed).not.toContain("Worked straight through without extra help");
    const checks = lesson.steps.filter((s) => s.isCheck).length;
    if (checkIndex >= 0) {
      const line = summary.flagsUsed.find((flag) => flag.includes("show-what-you-know"));
      // The passed check is left out of the check count altogether.
      if (checks > 1) expect(line).toBe(`Got ${checks - 1} of ${checks - 1} show-what-you-know checks right`);
      else expect(line).toBeUndefined();
    }
    expect(summarize(run([1])).flagsUsed).toContain("Skipped 1 step without answering (not scored)");

    // Every adult audience is shown the count; none loses it to trimming.
    for (const audience of ["family", "teacher", "therapist", "district"] as const) {
      expect((projectSummaryForAudience(summary, audience) as { skipped?: number }).skipped).toBe(2);
    }
  });
});
