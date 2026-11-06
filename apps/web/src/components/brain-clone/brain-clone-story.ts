/**
 * Brain Clone Story — timeline + geometry for the 39-second parent trust film.
 *
 * Source of truth: the design comp `Brain Clone Story.dc.html` ("Parent trust story · 39s loop")
 * and its composition `brain-clone-scene.jsx`. Everything here is a direct transliteration of that
 * comp: the six authored scenes and their durations (6/6/6/7/7/7 = 39s, `window.OM_SCENES`), the
 * 1280×720 stage coordinates, and the per-element cue offsets.
 *
 * Two deliberate departures from the comp file:
 *   • the tutor ring reads the REAL tutor registry (`listTutorShells()` from `@aivo/lesson-shell`)
 *     instead of the comp's hardcoded 14-entry fork — same 14 tutors, same order, same emoji and
 *     colors, but it can never drift from the catalogue the rest of the app bills and teaches from;
 *   • copy lives in `messages/*.json` (component reads it through next-intl) so the film is
 *     localizable; this module carries no parent-facing strings.
 *
 * The film is EXPLANATORY. Nothing here models backend progress — there is no percentage, no
 * meter, and no state read. See `BrainCloneStory.tsx` for the honest-framing guards.
 */

import { listTutorShells } from "@aivo/lesson-shell/client";

/* ------------------------------------------------------------------------------------------------
 * Scenes (window.OM_SCENES, playback mode "loop")
 * ---------------------------------------------------------------------------------------------- */

export type StorySceneId =
  | "warmup"
  | "patterns"
  | "tutors"
  | "approval"
  | "correction"
  | "yours";

export interface StoryScene {
  id: StorySceneId;
  /** Authored duration in seconds. */
  duration: number;
  /** Seconds from the top of the loop. */
  start: number;
}

const AUTHORED: { id: StorySceneId; duration: number }[] = [
  { id: "warmup", duration: 6 },
  { id: "patterns", duration: 6 },
  { id: "tutors", duration: 6 },
  { id: "approval", duration: 7 },
  { id: "correction", duration: 7 },
  { id: "yours", duration: 7 },
];

export const STORY_SCENES: StoryScene[] = AUTHORED.reduce<StoryScene[]>((acc, scene) => {
  const previous = acc[acc.length - 1];
  acc.push({ ...scene, start: previous ? previous.start + previous.duration : 0 });
  return acc;
}, []);

/** Total loop length in seconds — 39, the number the badge and the affordance both quote. */
export const STORY_TOTAL_SECONDS = STORY_SCENES.reduce((sum, s) => sum + s.duration, 0);

/** Cue time (seconds from the top of the loop) for each scene. */
export const CUE = STORY_SCENES.reduce(
  (map, scene) => ({ ...map, [scene.id]: scene.start }),
  {} as Record<StorySceneId, number>,
);

/* ------------------------------------------------------------------------------------------------
 * Stage geometry (comp coordinates)
 * ---------------------------------------------------------------------------------------------- */

export const STAGE_W = 1280;
export const STAGE_H = 720;
export const CX = 640;
export const CY = 320;
/** Learning-profile node ring radius. */
export const NODE_R = 175;
/** Tutor ring radius. */
export const RING_R = 258;
/** Where a signal chip is absorbed (comp: CX - 70, CY - 16). */
export const SIGNAL_END_X = CX - 70;
export const SIGNAL_END_Y = CY - 16;

export const COLORS = {
  violet: "#7C3AED",
  cyan: "#06B6D4",
  amber: "#F59E0B",
  emerald: "#10B981",
} as const;

/**
 * Comp pixels → container-query width units. The stage is a query container pinned to the comp's
 * 1280×720 aspect ratio, so every authored pixel scales exactly, at any width, with no JS layout.
 */
export function u(px: number): string {
  return `${Number((px / (STAGE_W / 100)).toFixed(4))}cqw`;
}

/** A point on a ring around the brain, in comp coordinates. */
export function ringPoint(angleDeg: number, radius: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: CX + Math.cos(rad) * radius, y: CY + Math.sin(rad) * radius };
}

/* ------------------------------------------------------------------------------------------------
 * Scene 1 — baseline signals
 * ---------------------------------------------------------------------------------------------- */

export interface StorySignal {
  id: "pace" | "visuals" | "retries" | "bigText";
  /** Off-stage origin in comp coordinates. */
  x0: number;
  y0: number;
}

export const STORY_SIGNALS: StorySignal[] = [
  { id: "pace", x0: -180, y0: 150 },
  { id: "visuals", x0: 1420, y0: 130 },
  { id: "retries", x0: -160, y0: 560 },
  { id: "bigText", x0: 1440, y0: 580 },
];

export const signalDelay = (i: number) => CUE.warmup + 0.5 + i * 1.0;
export const SIGNAL_DURATION = 2.0;

/* ------------------------------------------------------------------------------------------------
 * Scene 2 — the labeled learning profile
 * ---------------------------------------------------------------------------------------------- */

export interface StoryNode {
  id: "pace" | "visualsFirst" | "speechFirst" | "bigTargets" | "gentleRetries" | "readAloud";
  angle: number;
}

export const STORY_NODES: StoryNode[] = [
  { id: "pace", angle: -90 },
  { id: "visualsFirst", angle: -30 },
  { id: "speechFirst", angle: 30 },
  { id: "bigTargets", angle: 90 },
  { id: "gentleRetries", angle: 150 },
  { id: "readAloud", angle: 210 },
];

/** The conclusion the parent corrects in scene 5 (comp: `if (i === 2)`). */
export const CORRECTED_NODE_INDEX = 2;
/** Links start this far out from the centre (comp: 78px, the brain's radius). */
export const LINK_INNER_R = 78;

export const nodeDelay = (i: number) => CUE.patterns + 0.4 + i * 0.55;
export const NODE_DURATION = 0.6;
export const linkDelay = (i: number) => CUE.patterns + 0.6 + i * 0.55;
export const LINK_DURATION = 0.8;

/* ------------------------------------------------------------------------------------------------
 * Scene 3 — all tutors around the one brain (REAL registry, never a fork)
 * ---------------------------------------------------------------------------------------------- */

export interface StoryTutor {
  slug: string;
  name: string;
  emoji: string;
  color: string;
}

/**
 * The canonical tutor catalogue, in catalogue order. `listTutorShells()` maps `ALL_TUTOR_KEYS`
 * (owned by `@aivo/billing-entitlements`) onto the lesson-shell registry — the same identities the
 * lesson shell, the plan picker and the marketing pages render. Homework is a mode, not a tutor,
 * so it is correctly absent.
 */
export const STORY_TUTORS: StoryTutor[] = listTutorShells().map((shell) => ({
  slug: shell.slug,
  name: shell.name,
  emoji: shell.emoji,
  color: shell.color,
}));

export const STORY_TUTOR_COUNT = STORY_TUTORS.length;

export const tutorDelay = (i: number) => CUE.tutors + 0.25 + i * 0.16;
export const TUTOR_DURATION = 0.5;
/** Comp: `spin = (T - cT) * 2.4` degrees — i.e. one full turn every 150s. */
export const RING_TURN_SECONDS = 150;

/* ------------------------------------------------------------------------------------------------
 * Scenes 4–6 — review, correction, provenance
 * ---------------------------------------------------------------------------------------------- */

export const CARD_IN_DELAY = CUE.approval + 0.3;
export const CARD_IN_DURATION = 0.8;
export const STAMP_DELAY = CUE.approval + 2.2;
export const STAMP_DURATION = 0.6;
export const CARD_OUT_DELAY = CUE.yours + 0.2;
export const CARD_OUT_DURATION = 0.6;

/** The correction chip's flight: in at cC+0.8, landed and absorbed by cC+3.0. */
export const FIX_DELAY = CUE.correction + 0.8;
export const FIX_DURATION = 2.2;
/** Comp: the chip flies from (250, 585) to the corrected node's label. */
export const FIX_ORIGIN_X = 250;
export const FIX_ORIGIN_Y = 585;

/** The corrected node turns amber at cC+0.5 and settles emerald at cC+3.2. */
export const FIX_CHECKING_AT = CUE.correction + 0.5;
export const FIX_UPDATED_AT = CUE.correction + 3.2;

export type ProvenanceChipId = "approved" | "teachingOnly" | "labeled";
export const PROVENANCE_CHIPS: ProvenanceChipId[] = ["approved", "teachingOnly", "labeled"];
export const provenanceDelay = (i: number) => CUE.yours + 0.5 + i * 0.5;
export const PROVENANCE_DURATION = 0.6;

/** The whole composition dips out just before the loop restarts (comp: authoredTotal - 0.8). */
export const OUT_DELAY = STORY_TOTAL_SECONDS - 0.8;
export const OUT_DURATION = 0.75;

/** Percentage position of `seconds` inside one full loop — for whole-timeline keyframes. */
export const pct = (seconds: number): string =>
  `${Number(((seconds / STORY_TOTAL_SECONDS) * 100).toFixed(4))}%`;
