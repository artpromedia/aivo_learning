import { describe, expect, it } from "vitest";
import { evaluateSceneAnswer, getSeedScene, projectSceneForClient, validateSceneSpec, type SceneSpec } from "@aivo/content-pack";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  applyVerdict,
  helpRung,
  markUnverified,
  resumeWorking,
  snapshotAnswer,
  initScene,
  itemAriaLabel,
  padInput,
  placeItem,
  placeableCount,
  placedCount,
  promptLine,
  selectItem,
  switchTheme,
  tapZone,
  toInstruction,
  toWorking,
} from "../scene-engine.js";
import { STAGE_THEME_KEYS, getThemePack } from "../theme-packs.js";
import { fitStageScale, nearestZone, zoneCenter } from "../geometry.js";

const HERO: SceneSpec = getSeedScene("add-within-5-space-01")!;

function working(scene: SceneSpec = HERO, theme?: string) {
  return toWorking(toInstruction(initScene(scene, theme)));
}

function binScene(): SceneSpec {
  const result = validateSceneSpec({
    sceneId: "sort-shapes",
    tutor: "nova",
    band: "k5",
    theme: "space",
    skill: "K.G.A.2",
    primitive: "manipulate",
    variant: "bin",
    prompt: "Sort each thing by its shape.",
    sources: [
      { label: "🍕", category: "t" },
      { label: "🎡", category: "c" },
      { label: "⛺", category: "t" },
      { label: "🍪", category: "c" },
    ],
    zones: [
      { accepts: "t", capacity: 2, emoji: "🔺", label: "Triangles", bin: true },
      { accepts: "c", capacity: 2, emoji: "⚫", label: "Circles", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  });
  if (!result.ok || !result.scene) throw new Error(result.issues.join("\n"));
  return result.scene;
}

describe("scene engine — init + phases", () => {
  it("expands the 3+2 hero scene into 5 items and 5 any-slots", () => {
    const state = initScene(HERO);
    expect(state.phase).toBe("loading");
    expect(state.items).toHaveLength(5);
    expect(state.zones).toHaveLength(5);
    expect(state.zones.every((z) => z.accepts === "*" && z.capacity === 1)).toBe(true);
    expect(state.items.filter((it) => it.group === 0)).toHaveLength(3);
    expect(state.items.filter((it) => it.group === 1)).toHaveLength(2);
    // Coach greets with the scene's design-approved copy.
    expect(state.coach).toBe(HERO.greet);
  });

  it("walks loading → instruction → working", () => {
    const state = working();
    expect(state.phase).toBe("working");
  });
});

describe("scene engine — place / tap-tap", () => {
  it("places by drag with rising badge order and detects all-placed", () => {
    let state = working();
    const ids = state.items.map((it) => it.id);
    let allPlaced = false;
    ids.forEach((id, i) => {
      const result = placeItem(state, id, i);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.order).toBe(i + 1);
        allPlaced = result.allPlaced;
        state = result.state;
      }
    });
    expect(allPlaced).toBe(true);
    expect(placedCount(state)).toBe(5);
    expect(state.items.map((it) => it.badge)).toEqual([1, 2, 3, 4, 5]);
  });

  it("tap-tap is a full alternative: select then tap a zone", () => {
    let state = working();
    const id = state.items[0].id;
    state = selectItem(state, id);
    expect(state.selectedId).toBe(id);
    expect(itemAriaLabel(state, id)).toContain("picked up");
    const result = tapZone(state, 2);
    expect(result.ok).toBe(true);
    if (result.ok) {
      state = result.state;
      expect(state.selectedId).toBeNull();
      expect(state.items[0].zone).toBe(2);
      expect(itemAriaLabel(state, id)).toContain("cargo slot 3");
    }
  });

  it("occupied slots refuse a second item (host wiggles, never reds)", () => {
    let state = working();
    const [first, second] = state.items;
    const placed = placeItem(state, first.id, 0);
    expect(placed.ok).toBe(true);
    if (placed.ok) state = placed.state;
    const refused = placeItem(state, second.id, 0);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.reason).toBe("occupied");
  });

  it("bins accept only their category and respect capacity", () => {
    let state = working(binScene());
    const pizza = state.items[0]; // triangle
    const wheel = state.items[1]; // circle
    const wrongBin = placeItem(state, pizza.id, 1);
    expect(wrongBin.ok).toBe(false);
    if (!wrongBin.ok) expect(wrongBin.reason).toBe("rejected");
    const rightBin = placeItem(state, pizza.id, 0);
    expect(rightBin.ok).toBe(true);
    if (rightBin.ok) state = rightBin.state;
    const circleBin = placeItem(state, wheel.id, 1);
    expect(circleBin.ok).toBe(true);
  });
});

describe("scene engine — snapshot → server verdict (never a local grade)", () => {
  it("a typed answer snapshots the raw entry + placements and moves to awaiting; the engine decides nothing", () => {
    let state = working(projectSceneForClient(HERO));
    state = padInput(padInput(state, "4"), "x"); // "x" ignored
    const outcome = snapshotAnswer(state);
    expect(outcome.kind).toBe("submit");
    if (outcome.kind !== "submit") return;
    // The WRONG entry is submitted as-is: the server, not the engine, judges it.
    expect(outcome.response).toEqual({ value: 4, placements: [-1, -1, -1, -1, -1] });
    expect(outcome.state.phase).toBe("awaiting");
    expect(outcome.state.verdict).toBeNull();
    expect(outcome.state.entry).toBe("4");
    // Only the server (stored spec) can say it is wrong.
    expect(evaluateSceneAnswer(HERO, outcome.response)).toBe("incorrect");
  });

  it("applyVerdict(correct) celebrates with the SERVER's feedback line (the wire scene carries no win copy)", () => {
    let state = working(projectSceneForClient(HERO));
    expect("win" in state.scene).toBe(false);
    state = padInput(state, "5");
    const snap = snapshotAnswer(state);
    if (snap.kind !== "submit") throw new Error("expected a submit");
    // The real answer route returns `feedback = step.feedbackRight = scene.win`.
    const outcome = applyVerdict(snap.state, "correct", { feedback: HERO.win });
    expect(outcome.verdict).toBe("correct");
    expect(outcome.state.phase).toBe("celebration");
    expect(outcome.coach).toBe(HERO.win);
    expect(outcome.state.unverified).toBeNull();
    // The server's line is rendered verbatim (the engine does not read authored copy off the wire scene) …
    expect(applyVerdict(snap.state, "correct", { feedback: "Server says: five, nicely counted." }).coach).toBe("Server says: five, nicely counted.");
    // … and without one (older runtime / offline replay) the theme pack's template speaks.
    expect(applyVerdict(snap.state, "correct").coach.length).toBeGreaterThan(0);
  });

  it("applyVerdict(support) is the solve-together landing: celebration, credited as the server said", () => {
    const snap = snapshotAnswer(padInput(working(projectSceneForClient(HERO)), "4"));
    if (snap.kind !== "submit") throw new Error("expected a submit");
    const outcome = applyVerdict(snap.state, "support");
    expect(outcome.state.phase).toBe("celebration");
    expect(outcome.state.verdict).toBe("support");
  });

  it("applyVerdict(incorrect) keeps the work on the board: dim + scaffold + preserved entry, back to working", () => {
    let state = working(projectSceneForClient(HERO));
    const placed = placeItem(state, state.items[0].id, 0);
    if (placed.ok) state = placed.state;
    state = padInput(state, "4");
    const snap = snapshotAnswer(state);
    if (snap.kind !== "submit") throw new Error("expected a submit");
    // Wrong #1: the server reveals hints[0] (= the scene's nudge) and records the hint level.
    const outcome = applyVerdict(snap.state, "incorrect", { revealHint: HERO.nudge });
    expect(outcome.verdict).toBe("incorrect");
    expect(outcome.state.soft).toBe(true);
    expect(outcome.state.scaffoldOn).toBe(true);
    expect(outcome.state.entry).toBe("4"); // answer preserved
    expect(outcome.state.items[0].zone).toBe(0); // placement preserved
    expect(outcome.state.phase).toBe("working"); // retry is open
    expect(outcome.coach).toBe(HERO.nudge); // wrong #1 → the SERVER's revealed nudge
    expect(applyVerdict(snap.state, "incorrect", { revealHint: "Server hint." }).coach).toBe("Server hint."); // verbatim
    expect(applyVerdict(snap.state, "incorrect").coach.length).toBeGreaterThan(0); // no server line → theme nudge
    const again = snapshotAnswer(padInput(padInput(outcome.state, "del"), "6"));
    if (again.kind !== "submit") throw new Error("expected a submit");
    const second = applyVerdict(again.state, "incorrect");
    expect(second.coach).toContain("count on: four… five"); // wrong #2 → strategy
    expect(second.state.attempts).toBe(2);
  });

  it("empty entry asks for input instead of submitting", () => {
    const outcome = snapshotAnswer(working(projectSceneForClient(HERO)));
    expect(outcome.kind).toBe("needs_input");
    if (outcome.kind === "needs_input") expect(outcome.coach).toContain("number pad");
  });

  it("a scene in awaiting cannot be re-snapshotted or edited until a verdict lands", () => {
    const snap = snapshotAnswer(padInput(working(projectSceneForClient(HERO)), "5"));
    if (snap.kind !== "submit") throw new Error("expected a submit");
    expect(snapshotAnswer(snap.state).kind).toBe("needs_input");
    expect(padInput(snap.state, "6").entry).toBe("5");
    expect(placeItem(snap.state, snap.state.items[0].id, 0).ok).toBe(false);
  });

  it("an unverified submission stays awaiting with the snapshot kept, never celebrates, and can resume", () => {
    const snap = snapshotAnswer(padInput(working(projectSceneForClient(HERO)), "5"));
    if (snap.kind !== "submit") throw new Error("expected a submit");
    const pending = markUnverified(snap.state, snap.response, "Saved on this device.");
    expect(pending.phase).toBe("awaiting");
    expect(pending.unverified).toEqual(snap.response);
    expect(pending.verdict).toBeNull();
    expect(pending.coach).toBe("Saved on this device.");
    const resumed = resumeWorking(pending);
    expect(resumed.phase).toBe("working");
    expect(resumed.unverified).toBeNull();
    expect(resumed.entry).toBe("5"); // work stays
  });

  it("placement scenes snapshot from placements alone", () => {
    let state = working(projectSceneForClient(binScene()));
    const targets = [0, 1, 0, 1];
    state.items.forEach((item, i) => {
      const result = placeItem(state, item.id, targets[i]);
      if (result.ok) state = result.state;
    });
    const outcome = snapshotAnswer(state);
    expect(outcome.kind).toBe("submit");
    if (outcome.kind === "submit") {
      expect(outcome.response).toEqual({ placements: [0, 1, 0, 1] });
      expect(evaluateSceneAnswer(binScene(), outcome.response)).toBe("correct");
    }
  });

  it("the engine source never imports the scene evaluator (it grades nothing)", () => {
    const source = readFileSync(fileURLToPath(new URL("../scene-engine.ts", import.meta.url)), "utf8");
    expect(source).not.toContain("evaluateSceneAnswer");
    expect(source).not.toContain("isPlacementComplete");
  });
});

describe("scene engine — help ladder + show me", () => {
  it("nudge → strategy → show-me plan fills only empty accepting zones", () => {
    let state = working();
    const placed = placeItem(state, state.items[0].id, 3);
    if (placed.ok) state = placed.state;

    // Rung 0 speaks the line the SERVER returned for `hint_requested` (the stored scene's nudge).
    const rung0 = helpRung(state, 0, HERO.nudge);
    expect(rung0.state.coach).toBe(HERO.nudge);
    expect(helpRung(state, 0, "Server rung 0.").state.coach).toBe("Server rung 0."); // verbatim
    expect(helpRung(state, 0).state.coach.length).toBeGreaterThan(0); // offline: theme nudge
    const rung1 = helpRung(rung0.state, 1);
    expect(rung1.state.scaffoldOn).toBe(true);
    const rung2 = helpRung(rung1.state, 2);
    expect(rung2.showMe).toBeDefined();
    const moves = rung2.showMe!.moves;
    expect(moves).toHaveLength(4); // one already placed
    expect(new Set(moves.map((m) => m.zone)).size).toBe(4);
    expect(moves.every((m) => m.zone !== 3)).toBe(true);
    expect(rung2.showMe!.closing).toContain("Tap 5 when you're ready");
    expect(rung2.state.helpUsed).toBe(3);
  });
});

describe("scene engine — theme packs", () => {
  it("the 3+2 SceneSpec renders in all three packs (spec→render mapping)", () => {
    for (const key of STAGE_THEME_KEYS) {
      const state = working(HERO, key);
      const pack = getThemePack(key);
      expect(state.items.every((it) => it.label === pack.sprite)).toBe(true);
      // Authored copy speaks in its native theme; other packs re-voice it.
      if (key === HERO.theme) expect(promptLine(HERO, pack)).toBe(HERO.prompt);
      else expect(promptLine(HERO, pack)).toContain(`3 ${pack.words}`);
      // Layout is identical across packs — same zones, same homes.
      const spaceState = working(HERO, "space");
      expect(state.zones.map((z) => z.center)).toEqual(spaceState.zones.map((z) => z.center));
      expect(state.items.map((it) => it.home)).toEqual(spaceState.items.map((it) => it.home));
    }
  });

  it("switching themes mid-scene re-skins sprites and re-greets in pack voice", () => {
    let state = working();
    state = switchTheme(state, "ocean");
    const ocean = getThemePack("ocean");
    expect(state.items.every((it) => it.label === ocean.sprite)).toBe(true);
    // The 3+2 fixture authors space copy; the ocean pack supplies its own greet.
    expect(state.coach).toBe("3 fish are home, and 2 just arrived. Tuck them all into the coral!");
  });
});

describe("geometry", () => {
  it("fitStage scales to the limiting dimension", () => {
    expect(fitStageScale(1280, 800)).toBe(1);
    expect(fitStageScale(640, 800)).toBe(0.5);
    expect(fitStageScale(2560, 400)).toBe(0.5);
  });

  it("nearestZone honors occupancy and the aspect-corrected radius", () => {
    const zones = [zoneCenter(0, 5), zoneCenter(1, 5)];
    const at = zones[0];
    expect(nearestZone(at.x + 1, at.y + 1, zones, new Set())).toBe(0);
    // Midpoint reaches both zones; occupancy skips the filled one.
    const mid = { x: (zones[0].x + zones[1].x) / 2, y: zones[0].y };
    expect(nearestZone(mid.x, mid.y, zones, new Set([0]))).toBe(1);
    expect(nearestZone(at.x + 40, at.y, zones, new Set())).toBe(-1);
  });
});

describe("scene engine — widened math keypad input (AG2-2)", () => {
  function rangeScene(target: number, fraction = false): SceneSpec {
    const result = validateSceneSpec({
      sceneId: "range-math-keypad",
      tutor: "nova",
      band: "k5",
      theme: "space",
      skill: "4.NF.A.1",
      primitive: "manipulate",
      variant: "ring",
      prompt: "Enter the value.",
      sources: [{ label: "⭐", category: "a" }],
      zones: [{ accepts: "*" }],
      answer: {
        kind: "range",
        target,
        tolerance: 0.001,
        numericGrammar: { version: "numeric/v1", decimal: ".", ...(fraction ? { fraction: true } : {}) },
      },
      scaffolds: [],
    });
    if (!result.ok || !result.scene) throw new Error(result.issues.join("\n"));
    return result.scene;
  }

  it("accepts fractions, decimals, negatives, and parentheses through padInput and keeps caret in numerator until / (S10)", () => {
    const fracScene = rangeScene(0.75, true);
    let state = working(projectSceneForClient(fracScene));
    for (const key of ["fraction", "3", "/", "4"]) state = padInput(state, key);
    expect(state.entry).toBe("3/4");
    const fracSnap = snapshotAnswer(state);
    expect(fracSnap.kind).toBe("submit");
    if (fracSnap.kind === "submit") {
      expect(fracSnap.response.value).toBe("3/4");
      expect(evaluateSceneAnswer(fracScene, fracSnap.response)).toBe("correct");
    }

    // S10: multi-digit numerator and negative numerator stay in numerator until "/"
    const multiFracScene = rangeScene(2.4, true);
    let multiState = working(projectSceneForClient(multiFracScene));
    for (const key of ["fraction", "1", "2", "5"]) multiState = padInput(multiState, key);
    expect(multiState.entry).toBe("125/□");
    expect(snapshotAnswer(multiState).kind).toBe("needs_input");

    let multiDone = working(projectSceneForClient(multiFracScene));
    for (const key of ["fraction", "1", "2", "/", "5"]) multiDone = padInput(multiDone, key);
    expect(multiDone.entry).toBe("12/5");
    const multiSnap = snapshotAnswer(multiDone);
    expect(multiSnap.kind).toBe("submit");
    if (multiSnap.kind === "submit") {
      expect(multiSnap.response.value).toBe("12/5");
      expect(evaluateSceneAnswer(multiFracScene, multiSnap.response)).toBe("correct");
    }

    let negFrac = working(projectSceneForClient(rangeScene(-0.75, true)));
    for (const key of ["fraction", "−", "3", "/", "4"]) negFrac = padInput(negFrac, key);
    expect(negFrac.entry).toBe("-3/4");

    let prefixFrac = working(projectSceneForClient(multiFracScene));
    for (const key of ["1", "2", "fraction", "5"]) prefixFrac = padInput(prefixFrac, key);
    expect(prefixFrac.entry).toBe("12/5");

    const negDecScene = rangeScene(-0.75, false);
    let decState = working(projectSceneForClient(negDecScene));
    for (const key of ["−", "0", ".", "7", "5"]) decState = padInput(decState, key);
    expect(decState.entry).toBe("-0.75");
    const decSnap = snapshotAnswer(decState);
    expect(decSnap.kind).toBe("submit");
    if (decSnap.kind === "submit") {
      expect(decSnap.response.value).toBe("-0.75");
      expect(evaluateSceneAnswer(negDecScene, decSnap.response)).toBe("correct");
    }

    let parenState = working(projectSceneForClient(fracScene));
    for (const key of ["(", "−", "3", ")", "/", "4"]) parenState = padInput(parenState, key);
    expect(parenState.entry).toBe("(-3)/4");
    const parenSnap = snapshotAnswer(parenState);
    expect(parenSnap.kind).toBe("submit");
    if (parenSnap.kind === "submit") {
      expect(parenSnap.response.value).toBe("(-3)/4");
    }
  });

  it("asks for input when a fraction template slot or trailing slash is unfinished (M7)", () => {
    let state = working(projectSceneForClient(HERO));
    state = padInput(state, "fraction");
    expect(state.entry).toBe("□/□");
    expect(snapshotAnswer(state).kind).toBe("needs_input");
    state = padInput(state, "3");
    expect(state.entry).toBe("3/□");
    expect(snapshotAnswer(state).kind).toBe("needs_input");
    state = padInput(state, "/");
    expect(state.entry).toBe("3/");
    expect(snapshotAnswer(state).kind).toBe("needs_input");
    state = padInput(padInput(state, "backspace"), "backspace");
    expect(state.entry).toBe("");
  });

  it("refuses fraction and / after bare sign or decimal point and blocks any / without digits on both sides (E1)", () => {
    const fracScene = rangeScene(0.75, true);
    let negThenFrac = working(projectSceneForClient(fracScene));
    for (const key of ["−", "fraction", "3", "4"]) negThenFrac = padInput(negThenFrac, key);
    expect(negThenFrac.entry).toBe("-34");

    let dotThenFrac = working(projectSceneForClient(fracScene));
    for (const key of [".", "fraction", "5"]) dotThenFrac = padInput(dotThenFrac, key);
    expect(dotThenFrac.entry).toBe(".5");

    let negThenSlash = working(projectSceneForClient(fracScene));
    for (const key of ["−", "/", "3", "4"]) negThenSlash = padInput(negThenSlash, key);
    expect(negThenSlash.entry).toBe("-34");

    let dotThenSlash = working(projectSceneForClient(fracScene));
    for (const key of [".", "/", "5"]) dotThenSlash = padInput(dotThenSlash, key);
    expect(dotThenSlash.entry).toBe(".5");

    for (const malformed of ["-/34", "./5", "3/-", "3/.", "1/2/3"]) {
      const base = { ...working(projectSceneForClient(fracScene)), entry: malformed };
      expect(snapshotAnswer(base).kind, `snapshotAnswer must refuse "${malformed}"`).toBe("needs_input");
    }
  });
});

