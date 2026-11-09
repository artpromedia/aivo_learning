/**
 * Session 4 acceptance: the SceneSpec boundary (validate → one repair →
 * seed fallback), AgentDirectives as suggestions, the child-safety text
 * check, idle tracking, and a fixture "agent" driving a full 3+2 session
 * end to end through the real scene engine.
 */
import { describe, expect, it } from "vitest";
import { getSeedScene, validateSceneSpec } from "@aivo/content-pack";
import { SceneAuthorPipeline, acceptAuthoredScene } from "../agent-boundary.js";
import { applyDirective, checkLearnerFacingText, type AgentDirective } from "../directives.js";
import { IdleTracker } from "../events.js";
import {
  applyVerdict,
  snapshotAnswer,
  helpRung,
  initScene,
  padInput,
  placeItem,
  toDone,
  toInstruction,
  toWorking,
} from "../scene-engine.js";

const HERO = getSeedScene("add-within-5-space-01")!;
const QUERY = { skill: "K.OA.A.2", theme: "space", tutor: "nova", difficulty: "core" };

describe("scene author boundary", () => {
  it("accepts a clean authored scene", async () => {
    const result = await acceptAuthoredScene(QUERY, { author: async () => HERO });
    expect(result?.source).toBe("authored");
    expect(result?.scene.sceneId).toBe(HERO.sceneId);
  });

  it("repairs once, then serves the repaired scene", async () => {
    const broken = { ...HERO, answer: { kind: "choice", options: [4, 6], correct: 5 } };
    let repairIssues: string[] = [];
    const result = await acceptAuthoredScene(QUERY, {
      author: async () => broken,
      repair: async (_candidate, issues) => {
        repairIssues = issues;
        return HERO;
      },
    });
    expect(result?.source).toBe("repaired");
    expect(repairIssues.join(" ")).toMatch(/correct value must be one of options/);
  });

  it("an invalid authored scene falls back to a vetted seed without breaking the session", async () => {
    const fallbacks: string[][] = [];
    const result = await acceptAuthoredScene(QUERY, {
      author: async () => ({ pedagogy: "trust me" }),
      repair: async () => ({ still: "broken" }),
      onFallback: (_query, issues) => fallbacks.push(issues),
    });
    expect(result?.source).toBe("fallback");
    expect(result?.scene.sceneId).toBe("add-within-5-space-01");
    expect(fallbacks).toHaveLength(1);
    // The fallback scene itself always revalidates.
    expect(validateSceneSpec(result!.scene).ok).toBe(true);
  });

  it("author crashes also land on the seed fallback", async () => {
    const result = await acceptAuthoredScene(QUERY, {
      author: async () => {
        throw new Error("model unavailable");
      },
    });
    expect(result?.source).toBe("fallback");
    expect(result?.issues.join(" ")).toContain("model unavailable");
  });

  it("pipeline caches by (skill, difficulty, theme) and pre-generates", async () => {
    let calls = 0;
    const pipeline = new SceneAuthorPipeline({
      author: async () => {
        calls += 1;
        return HERO;
      },
    });
    pipeline.prefetch(QUERY);
    const a = await pipeline.get(QUERY);
    const b = await pipeline.get(QUERY);
    expect(calls).toBe(1); // prefetch + both gets share one authoring round
    expect(a?.scene.sceneId).toBe(b?.scene.sceneId);
    await pipeline.get({ ...QUERY, difficulty: "stretch" });
    expect(calls).toBe(2);
  });
});

describe("child-safety text check", () => {
  it("passes warm plain coach copy", () => {
    expect(checkLearnerFacingText("Great counting — try the last one!").ok).toBe(true);
  });
  it("rejects URLs, clinical labels, control chars, and over-length text", () => {
    expect(checkLearnerFacingText("see https://example.com now").reason).toBe("url");
    expect(checkLearnerFacingText("your IEP goal says so").reason).toBe("forbidden_term");
    expect(checkLearnerFacingText("hithere").reason).toBe("control_chars");
    expect(checkLearnerFacingText("x".repeat(300)).reason).toBe("too_long");
    expect(checkLearnerFacingText("   ").reason).toBe("empty");
  });
});

describe("idle tracker", () => {
  it("fires once per idle span (> 20 s) and re-arms on touch", () => {
    const tracker = new IdleTracker(0);
    expect(tracker.tick(10_000)).toBe(false);
    expect(tracker.tick(21_000)).toBe(true);
    expect(tracker.tick(30_000)).toBe(false); // already reported
    tracker.touch(31_000);
    expect(tracker.tick(40_000)).toBe(false);
    expect(tracker.tick(52_000)).toBe(true);
  });
});

describe("fixture agent drives a full 3+2 session end to end", () => {
  it("greet → wrong answer → scaffoldAdd → hint → correct finish, through the real engine", () => {
    // Scripted directives + authored SceneSpec — no model anywhere.
    const script: AgentDirective[] = [
      { kind: "tutorSay", text: "Welcome back! Let's load the cargo bay together." },
      { kind: "scaffoldAdd" },
      { kind: "ladderContent", rung: 0, text: "Count each astronaut out loud as you tap." },
      { kind: "advance" },
    ];

    // Boot the scene from the authored spec (the boundary already proved
    // this path; here the fixture agent hands us the accepted scene).
    let state = toWorking(toInstruction(initScene(HERO)));

    // Directive 1: greet renders in the coach bubble.
    const greet = applyDirective(state, script[0]);
    expect(greet.applied).toBe(true);
    state = greet.state;
    expect(state.coach).toBe("Welcome back! Let's load the cargo bay together.");

    // Learner places all five astronauts (tap-tap), then answers wrong.
    state.items.forEach((item, i) => {
      const placed = placeItem(state, item.id, i);
      if (placed.ok) state = placed.state;
    });
    state = padInput(state, "4");
    // The engine submits the raw snapshot; the SERVER's verdict renders.
    const snap = snapshotAnswer(state);
    if (snap.kind !== "submit") throw new Error("expected a submit");
    expect(snap.response.value).toBe(4);
    const wrong = applyVerdict(snap.state, "incorrect");
    state = wrong.state;
    expect(wrong.verdict).toBe("incorrect");
    expect(state.soft).toBe(true);

    // Directive 2: the Tutor agent adds a scaffold — arrive treatment fires.
    const scaffold = applyDirective(state, script[1]);
    expect(scaffold.applied).toBe(true);
    state = scaffold.state;
    expect(state.scaffoldOn).toBe(true);

    // Directive 3: agent-supplied ladder rung content passes the check.
    const ladder = applyDirective(state, script[2]);
    expect(ladder.applied).toBe(true);
    expect(ladder.ladderText).toEqual({ rung: 0, text: "Count each astronaut out loud as you tap." });
    const nudged = helpRung(state, 0);
    state = nudged.state;
    expect(state.helpUsed).toBe(1);

    // Premature advance is refused — the machine stays in charge.
    const early = applyDirective(state, script[3]);
    expect(early.applied).toBe(false);
    expect(early.rejectedReason).toBe("scene_not_finished");

    // Correct finish.
    state = padInput(padInput(state, "del"), "5");
    const winSnap = snapshotAnswer(state);
    if (winSnap.kind !== "submit") throw new Error("expected a submit");
    expect(winSnap.response.value).toBe(5);
    const win = applyVerdict(winSnap.state, "correct", { feedback: HERO.win });
    state = win.state;
    expect(win.verdict).toBe("correct");
    expect(state.phase).toBe("celebration");
    expect(state.coach).toBe(HERO.win);

    // Now the advance suggestion is honored.
    const advance = applyDirective(state, script[3]);
    expect(advance.advance).toBe(true);
    expect(toDone(state).phase).toBe("done");
  });

  it("directives with unsafe text are dropped, never rendered", () => {
    const state = toWorking(toInstruction(initScene(HERO)));
    const before = state.coach;
    const bad = applyDirective(state, { kind: "tutorSay", text: "click https://evil.example" });
    expect(bad.applied).toBe(false);
    expect(bad.state.coach).toBe(before);
  });
});
