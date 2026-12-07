/**
 * CX11: the neurodiversity content lint (eye-contact demands, masking scored
 * as correct, listening tied to a still body) and its place in the floor.
 */
import { describe, expect, it } from "vitest";
import {
  SEEDED_PACKS,
  lintActivityNeurodiversity,
  lintPackNeurodiversity,
  neurodiversityLintIssues,
  validateAuthoredPackFloor,
} from "../index.js";
import type { Activity, ContentPack } from "../index.js";

function activity(over: Partial<Activity>): Activity {
  return {
    id: "lint-probe",
    skillId: "probe.skill",
    type: "multiple_choice",
    phase: "guided_practice",
    title: "Join a conversation",
    prompt: "Which choice shows a good way to join in?",
    ...over,
  } as Activity;
}

const rules = (a: Activity) => lintActivityNeurodiversity(a).map((f) => `${f.rule}@${f.field}`);

describe("CX11 eye-contact demands", () => {
  it.each([
    ["prompt", { prompt: "Make eye contact with your partner before you speak." }, "eye_contact_demand@prompt"],
    ["look in the eyes", { prompt: "Look your friend in the eyes and say hello." }, "eye_contact_demand@prompt"],
    ["eyes on the speaker", { stimulus: "Rule 2: eyes on the speaker the whole time." }, "eye_contact_demand@stimulus"],
    ["eyes on the sharer", { prompt: "We leave room for their turn: eyes on the sharer, hands resting." }, "eye_contact_demand@prompt"],
    ["whole-body listening", { title: "Whole-body listening at circle time" }, "eye_contact_demand@title"],
    [
      "correct choice",
      { choices: [{ label: "Look at him and hold eye contact", correct: true }, { label: "Walk away", correct: false }] },
      "eye_contact_demand@choices[0].label",
    ],
    [
      "level variant",
      { adaptations: { variants: { LOW_VERBAL: { prompt: "Show me eye contact, then press go." } } } },
      "eye_contact_demand@variants.LOW_VERBAL.prompt",
    ],
  ])("flags a demand in the %s", (_name, over, expected) => {
    expect(rules(activity(over as Partial<Activity>))).toContain(expected);
  });

  it.each([
    "Eye contact is never required; a look toward the room counts.",
    "She avoids eye contact and still follows every step.",
    "Use a non-eye-contact cue such as a wave.",
    "Eye contact or a turn toward the speaker both show you are listening.",
    "Pointing at the card works just as well as direct eye contact.",
    "Some learners focus better looking at the floor than making eye contact.",
    "You can listen without eye contact.",
  ])("does not flag an optional or negated mention: %s", (prompt) => {
    expect(rules(activity({ prompt }))).toEqual([]);
  });

  it("does not check a distractor: a wrong answer that demands eye contact teaches the demand is wrong", () => {
    const a = activity({
      choices: [
        { label: "Say or sign 'my turn'", correct: true },
        { label: "Stare into his eyes until he notices; make eye contact", correct: false },
      ],
    });
    expect(rules(a)).toEqual([]);
  });

  it("reads a few words either side, so a 'not' elsewhere in a long sentence does not excuse a demand", () => {
    // The grade 4 PE case: "not" is in the sentence but far from the demand.
    const prompt =
      "I checked who had not had a turn yet across the whole court during the warm-up, then made eye contact with Sam and sent a bounce pass.";
    expect(rules(activity({ prompt }))).toEqual(["eye_contact_demand@prompt"]);
  });

  it("checks only the top level of a rubric", () => {
    const rubric = {
      criteria: [
        {
          id: "c1",
          description: "Joins in",
          levels: [
            { score: 1, descriptor: "Needs eye contact prompts to start" },
            { score: 3, descriptor: "Joins in with words, signs or a device" },
          ],
        },
      ],
    };
    expect(rules(activity({ rubric } as Partial<Activity>))).toEqual([]);
    const top = { criteria: [{ ...rubric.criteria[0]!, levels: [{ score: 3, descriptor: "Keeps eye contact while joining in" }] }] };
    expect(rules(activity({ rubric: top } as Partial<Activity>))).toEqual(["eye_contact_demand@rubric.criteria[0].levels[0].descriptor"]);
  });
});

describe("CX11 masking scored as correct", () => {
  it.each([
    ["quiet hands", "Quiet hands while the teacher talks"],
    ["hands still", "Keep his hands still and wait"],
    ["hands in lap", "Put your hands in your lap"],
    ["stop flapping", "Stop flapping and sit down"],
    ["hide feelings", "Hide your feelings until recess"],
    ["pretend fine", "Pretend you're fine so nobody worries"],
    ["forced smile", "Put on a fake smile"],
    ["act normal", "Act normal around the new kids"],
  ])("flags %s in a correct choice", (_name, label) => {
    const a = activity({ choices: [{ label, correct: true }, { label: "Something else", correct: false }] });
    expect(rules(a)).toContain("masking_scored_correct@choices[0].label");
  });

  it("flags masking in an expected answer", () => {
    expect(rules(activity({ type: "short_answer", expectedAnswer: "say my turn|quiet hands" } as Partial<Activity>))).toContain(
      "masking_scored_correct@expectedAnswer[1]",
    );
  });

  it("does not flag masking named in a prompt or a distractor: it is not scored as right there", () => {
    const a = activity({
      prompt: "Mia was told to keep her hands still. Was that a fair rule?",
      choices: [
        { label: "No: moving her hands helps her think", correct: true },
        { label: "Yes: quiet hands are always best", correct: false },
      ],
    });
    expect(rules(a)).toEqual([]);
  });

  it("does not flag stillness that is the skill itself", () => {
    const a = activity({
      choices: [
        { label: "Arms out wide, body frozen still", correct: true },
        { label: "Keep a rest: one silent beat", correct: true },
      ],
    });
    expect(rules(a)).toEqual([]);
  });
});

describe("CX11 listening tied to a still body", () => {
  it.each([
    ["Show me listening: hands in lap, eyes on me.", "prompt"],
    ["Step one, listening: hands in lap, while I say the option.", "prompt"],
    ["Sit still and listen to the story.", "prompt"],
    ["Good listening means quiet hands and a still body.", "prompt"],
  ])("flags %s", (prompt, field) => {
    expect(rules(activity({ prompt }))).toContain(`listening_posture_demand@${field}`);
  });

  it.each([
    "Listen: when we sit still, I tap the drum slowly, like a resting heart.",
    "Show me listening: stay with me and the book, in the way that works for your body.",
    "You do not need quiet hands to listen.",
  ])("does not flag %s", (prompt) => {
    expect(rules(activity({ prompt }))).toEqual([]);
  });

  it("reads 'eyes on me' as an eye-contact demand", () => {
    expect(rules(activity({ prompt: "Eyes on me when I talk." }))).toEqual(["eye_contact_demand@prompt"]);
  });

  it("flags 'hands in lap' with no possessive in a correct choice", () => {
    const a = activity({ choices: [{ label: "Photo: friend with hands in lap", correct: true }] });
    expect(rules(a)).toContain("masking_scored_correct@choices[0].label");
  });
});

describe("CX11 lint in the publish floor", () => {
  // The full seed catalog can exceed Vitest's default timeout on CI runners.
  it("every seed pack is lint-clean", () => {
    const findings = Object.values(SEEDED_PACKS).flatMap((p) => lintPackNeurodiversity(p));
    expect(findings).toEqual([]);
  }, 30_000);

  it("the floor rejects a pack with an eye-contact demand", () => {
    const pack = Object.values(SEEDED_PACKS)[0]! as ContentPack;
    const [first, ...rest] = pack.activities;
    const bad = { ...pack, activities: [{ ...first!, prompt: "Make eye contact with your partner." }, ...rest] };
    expect(neurodiversityLintIssues(bad).map((i) => i.code)).toEqual(["eye_contact_demand"]);
    const codes = validateAuthoredPackFloor(bad).map((i) => i.code);
    expect(codes).toContain("eye_contact_demand");
  });
});
