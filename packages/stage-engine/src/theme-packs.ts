/**
 * Theme packs as data — Space / Ocean / Dinosaurs, extracted verbatim from
 * the design prototype's `TH()` table (`AivoLearnerStage.dc.html`). A pack
 * is a token set: sprite family, container art + words, copy templates,
 * ink colors, particle set, progress stops + mover, load text. The same
 * SceneSpec renders in every pack (proven in the prototype); emoji sprites
 * are v1 art and the format allows art swaps later (Session 2 brief).
 *
 * Copy templates use `{a}` / `{b}` / `{n}` placeholders — interpolate with
 * `themeCopy`. World layers are CSS-drawn theme components in the web app,
 * looked up by `key`.
 */

export interface StageThemeCopy {
  prompt: string;
  greet: string;
  full: string;
  nudge: string;
  win: string;
}

export interface StageThemePack {
  key: "space" | "ocean" | "dinosaurs";
  name: string;
  /** Theme picker dot color (world art, NOT tutor identity — ADR-001). */
  dot: string;
  /** Eligible-zone accent ring color. */
  accent: string;
  /** Sprite family emoji (v1 art). */
  sprite: string;
  word: string;
  words: string;
  /** Container display label ("Cargo bay"). */
  container: string;
  /** Zone word for screen-reader labels ("cargo slot"). */
  zoneWord: string;
  loadText: string;
  /** Progress-strip stops + mover emoji. */
  stops: readonly [string, string, string];
  mover: string;
  /** Celebration particle set. */
  parts: readonly [string, string, string];
  /** The two ink colors. */
  ink: readonly [string, string];
  copy: StageThemeCopy;
}

export const STAGE_THEME_PACKS: Record<StageThemePack["key"], StageThemePack> = {
  space: {
    key: "space",
    name: "Space",
    dot: "#7C3AED",
    accent: "#67E8F9",
    sprite: "🧑‍🚀",
    word: "astronaut",
    words: "astronauts",
    container: "Cargo bay",
    zoneWord: "cargo slot",
    loadText: "Flying to the next scene…",
    stops: ["🌍", "🪐", "⭐"],
    mover: "🚀",
    parts: ["⭐", "✨", "🌟"],
    ink: ["#A78BFA", "#67E8F9"],
    copy: {
      prompt: "{a} astronauts are on the Moon. {b} more just landed. How many astronauts go in the cargo bay?",
      greet: "{a} astronauts are here, and {b} just landed. Load them all into the cargo bay!",
      full: "All aboard! How many astronauts altogether?",
      nudge: "Count each astronaut — tap them one by one and watch the numbers.",
      win: "{n} astronauts — you counted every one!",
    },
  },
  ocean: {
    key: "ocean",
    name: "Ocean",
    dot: "#06B6D4",
    accent: "#FDE68A",
    sprite: "🐠",
    word: "fish",
    words: "fish",
    container: "Coral reef",
    zoneWord: "coral spot",
    loadText: "Swimming to the next scene…",
    stops: ["🐚", "🪸", "⭐"],
    mover: "🐬",
    parts: ["🫧", "✨", "⭐"],
    ink: ["#FDE68A", "#A5F3FC"],
    copy: {
      prompt: "{a} fish live in the reef. {b} more swim in. How many fish hide in the coral?",
      greet: "{a} fish are home, and {b} just arrived. Tuck them all into the coral!",
      full: "Everyone's in the reef! How many fish altogether?",
      nudge: "Count each fish — tap them one by one and watch the numbers.",
      win: "{n} fish — you counted every one!",
    },
  },
  dinosaurs: {
    key: "dinosaurs",
    name: "Dinosaurs",
    dot: "#10B981",
    accent: "#FDBA74",
    sprite: "🦕",
    word: "dinosaur",
    words: "dinosaurs",
    container: "Nest",
    zoneWord: "nest hollow",
    loadText: "Stomping to the next scene…",
    stops: ["🌿", "🦴", "⭐"],
    mover: "🦕",
    parts: ["🍃", "✨", "⭐"],
    ink: ["#FDBA74", "#BBF7D0"],
    copy: {
      prompt: "{a} dinosaurs sit in the nest. {b} more stomp over. How many dinosaurs in the nest?",
      greet: "{a} dinosaurs are resting, and {b} just stomped in. Settle them all into the nest!",
      full: "The nest is full! How many dinosaurs altogether?",
      nudge: "Count each dinosaur — tap them one by one and watch the numbers.",
      win: "{n} dinosaurs — you counted every one!",
    },
  },
};

export const STAGE_THEME_KEYS = Object.keys(STAGE_THEME_PACKS) as Array<StageThemePack["key"]>;

export function getThemePack(key: string | undefined): StageThemePack {
  return STAGE_THEME_PACKS[(key ?? "space") as StageThemePack["key"]] ?? STAGE_THEME_PACKS.space;
}

/** Interpolate a pack copy template with the scene's numbers. */
export function themeCopy(template: string, vars: { a?: number; b?: number; n?: number }): string {
  return template
    .replaceAll("{a}", String(vars.a ?? ""))
    .replaceAll("{b}", String(vars.b ?? ""))
    .replaceAll("{n}", String(vars.n ?? ""));
}
