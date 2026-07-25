import { describe, expect, it } from "vitest";
import { getSeedScene, validateSceneSpec, type SceneSpec } from "@aivo/content-pack";
import {
  checkAnswer,
  helpRung,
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

describe("scene engine — check / feedback", () => {
  it("correct choice answer celebrates with the scene win copy", () => {
    let state = working();
    state = padInput(padInput(state, "5"), "x"); // "x" ignored
    const outcome = checkAnswer(state);
    expect(outcome.verdict).toBe("correct");
    expect(outcome.state.phase).toBe("celebration");
    expect(outcome.coach).toBe(HERO.win);
  });

  it("incorrect keeps the work on the board: dim + scaffold + preserved entry", () => {
    let state = working();
    const placed = placeItem(state, state.items[0].id, 0);
    if (placed.ok) state = placed.state;
    state = padInput(state, "4");
    const outcome = checkAnswer(state);
    expect(outcome.verdict).toBe("incorrect");
    expect(outcome.state.soft).toBe(true);
    expect(outcome.state.scaffoldOn).toBe(true);
    expect(outcome.state.entry).toBe("4"); // answer preserved
    expect(outcome.state.items[0].zone).toBe(0); // placement preserved
    expect(outcome.state.phase).toBe("working");
    expect(outcome.coach).toBe(HERO.nudge); // wrong #1 → nudge
    const second = checkAnswer(padInput(padInput(outcome.state, "del"), "6"));
    expect(second.coach).toContain("count on: four… five"); // wrong #2 → strategy
  });

  it("empty entry asks for input instead of judging", () => {
    const outcome = checkAnswer(working());
    expect(outcome.verdict).toBe("needs_input");
    expect(outcome.coach).toContain("number pad");
  });

  it("placement scenes complete from placements alone", () => {
    let state = working(binScene());
    const targets = [0, 1, 0, 1];
    state.items.forEach((item, i) => {
      const result = placeItem(state, item.id, targets[i]);
      if (result.ok) state = result.state;
    });
    const outcome = checkAnswer(state);
    expect(outcome.verdict).toBe("correct");
  });
});

describe("scene engine — help ladder + show me", () => {
  it("nudge → strategy → show-me plan fills only empty accepting zones", () => {
    let state = working();
    const placed = placeItem(state, state.items[0].id, 3);
    if (placed.ok) state = placed.state;

    const rung0 = helpRung(state, 0);
    expect(rung0.state.coach).toBe(HERO.nudge);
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
