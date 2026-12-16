/**
 * The `manipulate` scene engine — pure reducers for the Learner Stage
 * (design prototype `AivoLearnerStage.dc.html`, inverted: the prototype
 * hardcodes its scenes; this engine renders any valid SceneSpec v1 with
 * theme packs as data).
 *
 * The host (React stage) owns timers, sounds, and pointer math; every
 * state transition lives here, pure and unit-tested. Incorrect answers
 * NEVER clear the learner's work — the board, the typed answer and the
 * placements all stay (GROUNDRULES).
 *
 * Correctness is NOT decided here (C03). The engine renders a
 * `ClientSceneSpec` — stimulus and affordances, no scoring key — so it
 * cannot grade even if it wanted to. A check is two reducers: `snapshotAnswer`
 * turns the board into the raw `SceneResponse` the host submits (or asks
 * for input), and `applyVerdict` renders the SERVER's verdict — celebration
 * on correct/accepted/support, the soft dim + scaffold + coach ladder on
 * incorrect. Everything in between (a rejected drop's wiggle, the show-me
 * walk, the ten-frame) is uncredited interaction feedback. While the
 * submission is in flight, or when it could not reach the server, the
 * scene is `awaiting` verification: work stays on the board, nothing
 * celebrates, nothing is credited.
 */
import { expandedSources, expandedZones, type SceneResponse, type SceneVerdict } from "@aivo/content-pack/scene-answer";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import { homePosition, zoneCenter, type StagePoint } from "./geometry.js";
import { STAGE_THEME_PACKS, getThemePack, themeCopy, type StageThemePack } from "./theme-packs.js";

/**
 * `awaiting`: a snapshot has been submitted (or could not be sent) and no
 * server verdict has rendered yet — the board is locked, nothing is
 * credited. `applyVerdict` leaves it; `markUnverified` names why it stays.
 */
export type ScenePhase = "loading" | "instruction" | "working" | "awaiting" | "celebration" | "done";

/** The verdict the server sends back for a scene submission. */
export type ServerSceneVerdict = SceneVerdict | "support";

export interface SceneItem {
  id: string;
  /** Sprite label (emoji or word tile text). */
  label: string;
  category: string;
  /** Addend-group index for ring colors (0/1) — hero scenes only. */
  group: number;
  home: StagePoint;
  position: StagePoint;
  /** Zone index the item rests in, or -1. */
  zone: number;
  /** 1-based placement order → count badge; 0 = none. */
  badge: number;
  /** Distractor items ("x" category) never need a home. */
  distractor: boolean;
  /** Pre-placed at scene start (Make-10 style) — not movable. */
  prePlaced: boolean;
}

export interface SceneZoneView {
  index: number;
  center: StagePoint;
  accepts: string;
  capacity: number;
  filled: number;
  label?: string;
  sublabel?: string;
  emoji?: string;
  bin: boolean;
}

export interface SceneEngineState {
  /** The wire scene: stimulus + affordances, never a scoring key. */
  scene: ClientSceneSpec;
  themeKey: StageThemePack["key"];
  phase: ScenePhase;
  paused: boolean;
  items: SceneItem[];
  zones: SceneZoneView[];
  /** Tap-tap selection (item id) — the drag alternative. */
  selectedId: string | null;
  /** Typed answer (number pad), preserved across wrong attempts. */
  entry: string;
  attempts: number;
  /** Scene dim feedback flag (host releases it after 1.6 s). */
  soft: boolean;
  /** Scaffold visible (arrives on first wrong answer or ladder rung ≥ 2). */
  scaffoldOn: boolean;
  helpUsed: number;
  /** Latest coach line (host renders aria-live). */
  coach: string;
  /** The SERVER's latest verdict for this scene, or null before one lands. */
  verdict: ServerSceneVerdict | null;
  /**
   * Set while the phase is `awaiting` because the submission could not be
   * verified (transport failure / offline): the host shows "saved on this
   * device, checked when back online" and offers a retry of the SAME
   * snapshot. Never canonical mastery.
   */
  unverified: SceneResponse | null;
}

const clampPercent = (p: StagePoint): StagePoint => ({
  x: Math.max(2, Math.min(98, p.x)),
  y: Math.max(2, Math.min(98, p.y)),
});

/** Build the play state for a SceneSpec in a theme pack. */
export function initScene(scene: ClientSceneSpec, themeKey?: string): SceneEngineState {
  const pack = getThemePack(themeKey ?? scene.theme);
  const sources = scene.sources?.length
    ? scene.sources
    : expandedSources(scene).map((s) => ({ ...s, text: undefined, prePlaced: undefined }));
  const zoneDefs = scene.zones?.length
    ? scene.zones
    : expandedZones(scene).map((z) => ({ ...z, emoji: undefined, label: undefined, sublabel: undefined, bin: undefined }));

  const groups = new Map<string, number>();
  const groupCounters = new Map<number, number>();
  const items: SceneItem[] = sources.map((source, i) => {
    if (!groups.has(source.category)) groups.set(source.category, groups.size);
    const group = Math.min(1, groups.get(source.category)!);
    const indexInGroup = groupCounters.get(group) ?? 0;
    groupCounters.set(group, indexInGroup + 1);
    const prePlaced = "prePlaced" in source && typeof source.prePlaced === "number" ? source.prePlaced : null;
    const home = clampPercent(homePosition(group, indexInGroup));
    const zone = prePlaced ?? -1;
    return {
      id: `it${i}`,
      label: hasHeroSprites(scene) ? pack.sprite : source.label,
      category: source.category,
      group,
      home,
      position: zone >= 0 ? zoneCenter(zone, zoneDefs.length) : home,
      zone,
      badge: 0,
      distractor: source.category === "x",
      prePlaced: prePlaced != null,
    };
  });

  const zones: SceneZoneView[] = zoneDefs.map((z, index) => ({
    index,
    center: zoneCenter(index, zoneDefs.length),
    accepts: z.accepts,
    capacity: z.capacity ?? 1,
    filled: items.filter((it) => it.zone === index).length,
    label: z.label,
    sublabel: z.sublabel,
    emoji: z.emoji,
    bin: !!z.bin,
  }));

  return {
    scene,
    themeKey: pack.key,
    phase: "loading",
    paused: false,
    items,
    zones,
    selectedId: null,
    entry: "",
    attempts: 0,
    soft: false,
    scaffoldOn: false,
    helpUsed: 0,
    coach: greetLine(scene, pack),
    verdict: null,
    unverified: null,
  };
}

function hasHeroSprites(scene: Pick<ClientSceneSpec, "sources" | "manipulatives">): boolean {
  return !scene.sources?.length && (scene.manipulatives?.length ?? 0) > 0;
}

/** Addend counts for copy templates (hero scenes). */
export function sceneAddends(scene: Pick<ClientSceneSpec, "manipulatives" | "sources">): { a: number; b: number; n: number } {
  const groups = scene.manipulatives ?? [];
  const a = groups[0]?.count ?? 0;
  const b = groups[1]?.count ?? 0;
  const n = a + b || expandedSources(scene).filter((s) => s.category !== "x").length;
  return { a, b, n };
}

/**
 * Scene-authored copy speaks only in its native theme; any other active
 * pack re-voices the scene from its own templates (the prototype re-greets
 * on every theme switch). Scenes authored for worlds that have no swap
 * pack (the AllTutors per-tutor worlds) always keep their copy — there is
 * nothing to re-voice them into.
 */
function nativeCopy(scene: Pick<ClientSceneSpec, "theme">, pack: StageThemePack, authored: string | undefined): string | null {
  const themeIsSwappablePack = scene.theme in STAGE_THEME_PACKS;
  return authored && (!themeIsSwappablePack || scene.theme === pack.key) ? authored : null;
}

export function greetLine(scene: ClientSceneSpec, pack: StageThemePack): string {
  return nativeCopy(scene, pack, scene.greet) ?? themeCopy(pack.copy.greet, sceneAddends(scene));
}

export function promptLine(scene: ClientSceneSpec, pack: StageThemePack): string {
  return nativeCopy(scene, pack, scene.prompt) ?? themeCopy(pack.copy.prompt, sceneAddends(scene));
}

/**
 * The celebration line. The scene's authored `win` never reaches the client
 * before the answer (C03: it states the value for the band scenes); the
 * SERVER delivers it as the verdict's `feedback`, which the host passes in.
 * Without one (theme swapped away from the scene's native world, or an
 * older runtime) the theme pack's own template speaks.
 */
export function winLine(scene: ClientSceneSpec, pack: StageThemePack, serverFeedback?: string | null): string {
  return nativeCopy(scene, pack, serverFeedback ?? undefined) ?? themeCopy(pack.copy.win, sceneAddends(scene));
}

/**
 * The nudge line. The authored `nudge` is served by the SERVER only — as the
 * wrong-answer verdict's `revealHint` or through `hint_requested` — which is
 * also what records the hint level the credit rule runs on. The host passes
 * the served text; without one the theme pack's generic nudge speaks.
 */
export function nudgeLine(scene: ClientSceneSpec, pack: StageThemePack, serverHint?: string | null): string {
  return nativeCopy(scene, pack, serverHint ?? undefined) ?? themeCopy(pack.copy.nudge, sceneAddends(scene));
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** Count-on strategy line ("Start at 3 and count on: four… five."). */
export function strategyLine(scene: Pick<ClientSceneSpec, "manipulatives" | "sources">): string {
  const { a, b } = sceneAddends(scene);
  if (a > 0 && b > 0 && a + b < NUMBER_WORDS.length) {
    return `Start at ${a} and count on: ${NUMBER_WORDS.slice(a + 1, a + b + 1).join("… ")}.`;
  }
  return "Take it one piece at a time — place one, count it, then the next.";
}

export function placedCount(state: SceneEngineState): number {
  return state.items.filter((it) => it.zone >= 0).length;
}

/** Placeable (non-distractor) item total — the "all placed" target. */
export function placeableCount(state: SceneEngineState): number {
  return state.items.filter((it) => !it.distractor).length;
}

function withItem(state: SceneEngineState, id: string, patch: Partial<SceneItem>): SceneEngineState {
  return { ...state, items: state.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) };
}

function refreshZoneFill(state: SceneEngineState): SceneEngineState {
  return {
    ...state,
    zones: state.zones.map((z) => ({ ...z, filled: state.items.filter((it) => it.zone === z.index).length })),
  };
}

export type PlaceResult =
  | { state: SceneEngineState; ok: true; order: number; allPlaced: boolean }
  | { state: SceneEngineState; ok: false; reason: "occupied" | "rejected" | "not_working" };

/**
 * Place an item into a zone (drag drop or tap-tap). Zone-full and
 * category rejection return `ok: false` — the host wiggles, never reds.
 */
export function placeItem(state: SceneEngineState, id: string, zoneIndex: number): PlaceResult {
  if (state.phase !== "working" || state.paused) return { state, ok: false, reason: "not_working" };
  const item = state.items.find((it) => it.id === id);
  const zone = state.zones[zoneIndex];
  if (!item || !zone) return { state, ok: false, reason: "rejected" };
  if (zone.filled >= zone.capacity) return { state, ok: false, reason: "occupied" };
  if (zone.accepts !== "*" && zone.accepts !== item.category) {
    return { state, ok: false, reason: "rejected" };
  }
  const order = placedCount(state) + 1;
  let next = withItem(state, id, {
    zone: zoneIndex,
    position: zone.center,
    badge: order,
  });
  next = refreshZoneFill({ ...next, selectedId: null });
  return { state: next, ok: true, order, allPlaced: placedCount(next) >= placeableCount(next) };
}

/** Return an item to its home position (missed drop). */
export function returnHome(state: SceneEngineState, id: string): SceneEngineState {
  const item = state.items.find((it) => it.id === id);
  if (!item) return state;
  return refreshZoneFill(withItem(state, id, { zone: -1, position: item.home, badge: 0 }));
}

/** Tap-tap select: pick up an unplaced item (toggles). */
export function selectItem(state: SceneEngineState, id: string): SceneEngineState {
  if (state.phase !== "working" || state.paused) return state;
  const item = state.items.find((it) => it.id === id);
  if (!item || item.zone >= 0 || item.prePlaced) return state;
  return { ...state, selectedId: state.selectedId === id ? null : id };
}

/** Tap-tap drop: tap a zone while an item is selected. */
export function tapZone(state: SceneEngineState, zoneIndex: number): PlaceResult {
  if (!state.selectedId) return { state, ok: false, reason: "rejected" };
  return placeItem(state, state.selectedId, zoneIndex);
}

const FRACTION_SLOT = "□";
const MAX_PAD_ENTRY_LENGTH = 16;

/**
 * Math-keypad input (AG2-2 / MI-08): accepts digits 0-9, `/`, `.`, `-` / `−`,
 * `(`, `)`, the fraction template (`"fraction"` → `□/□`), and `"del"` /
 * `"backspace"`. Entry survives wrong answers (work stays on the board).
 */
export function padInput(state: SceneEngineState, key: string): SceneEngineState {
  if (state.phase !== "working" || state.paused) return state;
  const cur = state.entry;
  const openDenominatorSuffix = `/${FRACTION_SLOT}`;
  if (key === "del" || key === "backspace") {
    if (!cur) return state;
    if (cur === `${FRACTION_SLOT}${openDenominatorSuffix}`) return { ...state, entry: "" };
    if (cur.endsWith(openDenominatorSuffix)) {
      const numerator = cur.slice(0, -openDenominatorSuffix.length);
      if (numerator.length <= 1) {
        return { ...state, entry: `${FRACTION_SLOT}${openDenominatorSuffix}` };
      }
      return { ...state, entry: `${numerator.slice(0, -1)}${openDenominatorSuffix}` };
    }
    if (cur.startsWith(`${FRACTION_SLOT}/`)) return { ...state, entry: cur.slice(2) };
    return { ...state, entry: cur.slice(0, -1) };
  }
  if (key === "fraction") {
    const trimmed = cur.trim();
    if (!trimmed) return { ...state, entry: `${FRACTION_SLOT}${openDenominatorSuffix}` };
    if (trimmed.endsWith(openDenominatorSuffix) && !trimmed.startsWith(FRACTION_SLOT)) {
      const numerator = trimmed.slice(0, -openDenominatorSuffix.length);
      if (/\d/.test(numerator)) {
        return { ...state, entry: `${numerator}/` };
      }
      return state;
    }
    if (trimmed.includes(FRACTION_SLOT)) return state;
    if (!trimmed.includes("/") && /\d/.test(trimmed) && trimmed.length + 1 <= MAX_PAD_ENTRY_LENGTH) {
      return { ...state, entry: `${trimmed}/` };
    }
    return state;
  }
  if (key === "/") {
    if (cur.startsWith(`${FRACTION_SLOT}/`)) return state;
    if (cur.endsWith(openDenominatorSuffix)) {
      const numerator = cur.slice(0, -openDenominatorSuffix.length);
      if (!/\d/.test(numerator)) return state;
      return { ...state, entry: `${numerator}/` };
    }
    if (cur.includes("/") || !/\d/.test(cur) || cur.length >= MAX_PAD_ENTRY_LENGTH) return state;
    return { ...state, entry: `${cur}/` };
  }
  const normalized = key === "−" ? "-" : key;
  if (!/^[0-9.\-()]$/.test(normalized)) return state;
  if (cur.startsWith(`${FRACTION_SLOT}/`)) {
    return { ...state, entry: normalized + cur.slice(1) };
  }
  if (cur.endsWith(openDenominatorSuffix)) {
    if (cur.length + normalized.length > MAX_PAD_ENTRY_LENGTH) return state;
    const numerator = cur.slice(0, -openDenominatorSuffix.length);
    return { ...state, entry: `${numerator}${normalized}${openDenominatorSuffix}` };
  }
  if (cur.length >= MAX_PAD_ENTRY_LENGTH) return state;
  return { ...state, entry: cur + normalized };
}

export type SnapshotOutcome =
  /** Nothing to judge yet: the coach asks for input; nothing was submitted. */
  | { kind: "needs_input"; state: SceneEngineState; coach: string }
  /** The raw snapshot to submit; the scene is now `awaiting` the server. */
  | { kind: "submit"; state: SceneEngineState; response: SceneResponse };

/**
 * Turn the board into the raw response the host submits for SERVER grading.
 * Engine-only gate: an empty entry on a typed answer asks for input instead
 * of sending nothing. No correctness is decided here — the state moves to
 * `awaiting` and stays there until `applyVerdict` (or `markUnverified`).
 */
export function snapshotAnswer(state: SceneEngineState): SnapshotOutcome {
  if (state.phase !== "working" || state.paused) {
    return { kind: "needs_input", state, coach: state.coach };
  }
  const scene = state.scene;
  const response: SceneResponse = buildResponse(state);
  if (scene.answer.kind !== "none" && scene.answer.kind !== "placement" && (state.entry === "" || response.value === undefined)) {
    const coach = "Tap the number pad, or write your answer in ink.";
    return { kind: "needs_input", state: { ...state, coach }, coach };
  }
  return { kind: "submit", state: { ...state, phase: "awaiting", unverified: null, selectedId: null }, response };
}

export interface VerdictOutcome {
  state: SceneEngineState;
  verdict: ServerSceneVerdict;
  coach: string;
}

/** The copy the SERVER attached to a verdict (the wire scene carries none of it). */
export interface ServerVerdictCopy {
  /** `AnswerResponse.feedback` — the scene's `win` on correct/accepted. */
  feedback?: string | null;
  /** `AnswerResponse.revealHint` — the scene's `nudge` on wrong #1 (hint level recorded server-side). */
  revealHint?: string | null;
}

/**
 * Render the SERVER's verdict. correct / accepted / support → celebration
 * with the server's feedback line (support is the solve-together landing:
 * the learner moves on, credited exactly as the server said). incorrect →
 * attempts+1, soft dim, scaffold arrives, the server's revealed hint then
 * the count-on strategy; the learner's work stays on the board and the
 * scene returns to `working` for the retry. Nothing here reads authored
 * win/nudge copy off the scene: the wire scene does not carry it (C03).
 */
export function applyVerdict(state: SceneEngineState, verdict: ServerSceneVerdict, copy: ServerVerdictCopy = {}): VerdictOutcome {
  const pack = getThemePack(state.themeKey);
  const scene = state.scene;
  if (verdict === "correct" || verdict === "accepted" || verdict === "support") {
    const coach = winLine(scene, pack, copy.feedback);
    return {
      state: { ...state, phase: "celebration", verdict, soft: false, coach, selectedId: null, unverified: null },
      verdict,
      coach,
    };
  }
  const attempts = state.attempts + 1;
  const coach = attempts === 1 ? nudgeLine(scene, pack, copy.revealHint) : strategyLine(scene);
  return {
    state: { ...state, phase: "working", attempts, soft: true, scaffoldOn: true, verdict: "incorrect", coach, unverified: null },
    verdict: "incorrect",
    coach,
  };
}

/**
 * The submission could not be verified (no server reply). The scene stays
 * `awaiting` with the snapshot kept for a retry; the host renders the
 * "saved on this device" line. Never a celebration, never credit.
 */
export function markUnverified(state: SceneEngineState, response: SceneResponse, coach: string): SceneEngineState {
  return { ...state, phase: "awaiting", unverified: response, coach };
}

/** Back to `working` (a retry the host abandoned, or a cancelled submit). */
export function resumeWorking(state: SceneEngineState): SceneEngineState {
  return state.phase === "awaiting" ? { ...state, phase: "working", unverified: null } : state;
}

function hasUnfinishedFraction(raw: string): boolean {
  if (raw.includes(FRACTION_SLOT)) return true;
  if (!raw.includes("/")) return false;
  const slash = raw.indexOf("/");
  if (slash !== raw.lastIndexOf("/")) return true;
  return !/\d/.test(raw.slice(0, slash)) || !/\d/.test(raw.slice(slash + 1));
}

/** The raw snapshot of the board (what `snapshotAnswer` submits). */
export function buildResponse(state: SceneEngineState): SceneResponse {
  const scene = state.scene;
  const placements = state.items.map((it) => it.zone);
  const raw = state.entry.trim();
  let value: number | string | undefined;
  if (raw !== "" && !hasUnfinishedFraction(raw)) {
    value = /^-?\d+$/.test(raw) ? Number.parseInt(raw, 10) : raw;
  }
  if (scene.answer.kind === "placement") return { placements };
  return { value, placements };
}

/** Host releases the soft dim after STAGE_MOTION.sceneDimReleaseMs. */
export function releaseSoft(state: SceneEngineState): SceneEngineState {
  return { ...state, soft: false };
}

export interface ShowMePlan {
  state: SceneEngineState;
  /** Items to auto-place, in order, with their target zones. */
  moves: Array<{ id: string; zone: number }>;
  /** Coach line to say when the walk-through finishes. */
  closing: string;
}

/**
 * Help ladder (nudge → strategy → show me). Rung 2 returns the show-me
 * plan: the host animates each move ~620 ms apart via `placeItem`, then
 * says the closing line — the learner still enters the answer themselves.
 *
 * `serverText` is the support line the SERVER returned for this rung
 * (`hint_requested` → the stored scene's nudge / another way): the host asks
 * the server first, so the hint level is recorded where the credit rule
 * runs, and passes the text here. Without it (offline, or the server had no
 * authored line for the rung) the theme's generic nudge / the count-on
 * strategy speak — never authored copy read off the scene.
 */
export function helpRung(state: SceneEngineState, rung: 0 | 1 | 2, serverText?: string | null): { state: SceneEngineState; showMe?: ShowMePlan } {
  const pack = getThemePack(state.themeKey);
  const scene = state.scene;
  const helpUsed = Math.max(state.helpUsed, rung + 1);
  if (rung === 0) {
    return { state: { ...state, helpUsed, coach: nudgeLine(scene, pack, serverText) } };
  }
  if (rung === 1) {
    return { state: { ...state, helpUsed, scaffoldOn: true, coach: serverText ?? strategyLine(scene) } };
  }
  const load = state.zones.map((z) => z.filled);
  const moves: Array<{ id: string; zone: number }> = [];
  for (const item of state.items) {
    if (item.zone >= 0 || item.distractor) continue;
    const target = state.zones.find(
      (z) => load[z.index] < z.capacity && (z.accepts === "*" || z.accepts === item.category),
    );
    if (!target) continue;
    load[target.index] += 1;
    moves.push({ id: item.id, zone: target.index });
  }
  const n = placeableCount(state);
  const closing = `We counted ${n} together. Tap ${n} when you're ready.`;
  const next = { ...state, helpUsed, scaffoldOn: true };
  return { state: next, showMe: { state: next, moves, closing } };
}

/** Phase transitions the host drives on its timers. */
export function toInstruction(state: SceneEngineState): SceneEngineState {
  return state.phase === "loading" ? { ...state, phase: "instruction" } : state;
}
export function toWorking(state: SceneEngineState): SceneEngineState {
  return state.phase === "instruction" ? { ...state, phase: "working" } : state;
}
export function toDone(state: SceneEngineState): SceneEngineState {
  return state.phase === "celebration" ? { ...state, phase: "done" } : state;
}
export function setPaused(state: SceneEngineState, paused: boolean): SceneEngineState {
  return { ...state, paused };
}
export function setCoach(state: SceneEngineState, coach: string): SceneEngineState {
  return { ...state, coach };
}

/** Theme switch mid-scene: same state, new pack + re-greeted coach line. */
export function switchTheme(state: SceneEngineState, themeKey: StageThemePack["key"]): SceneEngineState {
  if (themeKey === state.themeKey) return state;
  const pack = getThemePack(themeKey);
  const all = placedCount(state) >= placeableCount(state);
  const coach =
    state.phase === "celebration" || state.phase === "done"
      ? state.coach // the server's feedback line (or the previous theme's win) stays

      : all
        ? themeCopy(pack.copy.full, sceneAddends(state.scene))
        : greetLine(state.scene, pack);
  const items = hasHeroSprites(state.scene)
    ? state.items.map((it) => ({ ...it, label: pack.sprite }))
    : state.items;
  return { ...state, themeKey, coach, items };
}

/** Screen-reader label for an item ("astronaut two of three, in the cargo bay"). */
export function itemAriaLabel(state: SceneEngineState, id: string): string {
  const pack = getThemePack(state.themeKey);
  const item = state.items.find((it) => it.id === id);
  if (!item) return "";
  const word = hasHeroSprites(state.scene) ? pack.word : item.label;
  if (item.zone >= 0) {
    return `${word} — in ${pack.zoneWord} ${item.zone + 1}${item.badge ? `, counted ${item.badge}` : ""}`;
  }
  if (state.selectedId === id) return `${word} — picked up, now tap a ${pack.zoneWord}`;
  return `${word} — tap to pick up, or drag`;
}
