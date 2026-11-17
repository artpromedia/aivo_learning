/**
 * Tutor surface response normalizer (Sprint 04).
 *
 * Converts a real, curriculum-backed ``SessionPlan`` (already produced
 * by ``planSession`` from ``@aivo/tutor-runtime``) into the Beat[]
 * shape the web/mobile lesson stage expects. The output is
 * deliberately *not* a demo or fallback: each beat is derived from a
 * real curriculum activity that came through the pedagogy /
 * level-transforms pipeline.
 *
 * Each activity is rendered as:
 *   • a short narration beat introducing the prompt,
 *   • followed by a beat whose ``interaction`` and ``surface`` fields
 *     reflect the activity type (multiple_choice, drag_drop, draw, …).
 *
 * The shape matches ``Beat`` in
 * ``apps/web/src/components/stage/types.ts``. Drift is prevented by
 * the gate test in this package.
 */

import { createHash } from "node:crypto";
import type { Activity } from "@aivo/content-pack";
import type { SessionPlan } from "@aivo/tutor-runtime";
import type { SurfaceScoringSpec } from "@aivo/scoring";

export type TutorBeatType =
  | "narration"
  | "interaction"
  | "demonstration"
  | "celebration"
  | "reflection";

export interface TutorBeatChoice {
  id: string;
  label: string;
  emoji?: string;
  isCorrect: boolean;
}

export interface TutorBeatDragItem {
  id: string;
  label: string;
  emoji?: string;
  targetZone: string;
}

export interface TutorBeatDragZone {
  id: string;
  label: string;
}

export interface TutorBeatSurface {
  id: string;
  type: string;
  prompt: string;
  accessibility: {
    altText: string;
    keyboardAlternative: boolean;
    reduceMotionSafe: boolean;
  };
  scratchpad?: { enabled: boolean };
  capture?: Record<string, unknown>;
}

export interface TutorBeat {
  id: string;
  type: TutorBeatType;
  narration?: string;
  tutorState: "idle" | "speaking" | "encouraging" | "thinking" | "celebrating" | "pointing";
  visuals: Array<{
    id: string;
    type: "card";
    content: string;
    emoji?: string;
    animation?: "fade_in" | "slide_in" | "bounce";
    position: { x: number; y: number };
  }>;
  interaction?: {
    type: "multiple_choice" | "drag_drop" | "voice" | "draw" | "tap" | "match" | "scratchpad";
    prompt?: string;
    choices?: TutorBeatChoice[];
    dragItems?: TutorBeatDragItem[];
    dragZones?: TutorBeatDragZone[];
    correctAnswer?: string;
  };
  surface?: TutorBeatSurface;
}

export interface TutorSurfaceBeatsResponse {
  beats: TutorBeat[];
  meta: {
    tutorId: string;
    learnerId: string;
    functioningLevel: string;
    activityCount: number;
    rationale: Array<{ skillId: string; reason: string }>;
  };
}

const ACTIVITY_TO_SURFACE_TYPE: Record<Activity["type"], string> = {
  narration: "choice_grid",
  multiple_choice: "choice_grid",
  drag_drop: "drag_manipulative",
  voice: "voice_response",
  draw: "scratchpad",
  tap: "choice_grid",
  match: "drag_manipulative",
  video: "video",
  audio: "audio",
};

function buildSurface(activity: Activity, suffix: string): TutorBeatSurface {
  const surfaceType = ACTIVITY_TO_SURFACE_TYPE[activity.type] ?? "choice_grid";
  const surface: TutorBeatSurface = {
    id: `${activity.id}-${suffix}`,
    type: surfaceType,
    prompt: activity.prompt,
    accessibility: {
      altText: activity.prompt,
      keyboardAlternative: true,
      reduceMotionSafe: activity.adaptations?.reducedMotion === true,
    },
  };
  if (surfaceType === "scratchpad") {
    surface.scratchpad = { enabled: true };
    // Both ink-capture flag spellings: the stageplan validator checks
    // capture.inkStrokes while legacy web consumers read capture.captureInk.
    surface.capture = {
      captureInk: true,
      inkStrokes: true,
      captureFinalAnswerField: true,
      // Registry-driven scratch pad behavior (@aivo/scratch-pad): "draw"
      // activities default to free_draw on the blank template; subject
      // planners can override via activity.adaptations.
      scratchPadMode:
        (activity.adaptations as Record<string, unknown> | undefined)?.scratchPadMode ?? "free_draw",
      scratchPadTemplate:
        (activity.adaptations as Record<string, unknown> | undefined)?.scratchPadTemplate ?? "blank",
    };
  }
  return surface;
}

function buildChoices(activity: Activity): TutorBeatChoice[] | undefined {
  if (!activity.choices || activity.choices.length === 0) return undefined;
  return activity.choices.map((c) => ({
    id: c.id,
    label: c.label,
    isCorrect: c.correct === true,
  }));
}

function shuffleChoicesByActivity(activity: Activity): NonNullable<Activity["choices"]> {
  const raw = activity.choices ?? [];
  if (activity.fixedOrder === true || raw.length <= 1) return [...raw];
  const out = [...raw];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const digest = createHash("sha256")
      .update(`${activity.id}:${i}`, "utf8")
      .digest("hex");
    const j = parseInt(digest.slice(0, 8), 16) % (i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

function buildDragItems(activity: Activity): TutorBeatDragItem[] | undefined {
  if (!activity.choices || activity.choices.length === 0) return undefined;
  return shuffleChoicesByActivity(activity).map((c) => ({
    id: c.id,
    label: c.label,
    targetZone: c.value ?? c.id,
  }));
}

function buildDragZones(activity: Activity): TutorBeatDragZone[] | undefined {
  if (!activity.choices || activity.choices.length === 0) return undefined;
  const seen = new Map<string, TutorBeatDragZone>();
  for (const c of activity.choices) {
    const zoneId = c.value ?? c.id;
    if (seen.has(zoneId)) continue;
    seen.set(zoneId, { id: zoneId, label: c.value ?? c.label });
  }
  return Array.from(seen.values()).sort(
    (a, b) =>
      a.label.localeCompare(b.label, "en", { numeric: true, sensitivity: "base" }) ||
      (a.label < b.label ? -1 : a.label > b.label ? 1 : 0),
  );
}

function buildPairMap(activity: Activity): Record<string, string> | null {
  const choices = activity.choices ?? [];
  if (choices.length === 0) return null;
  if (!choices.every((c) => typeof c.value === "string" && c.value.length > 0)) return null;
  const pairs: Record<string, string> = {};
  for (const c of choices) {
    pairs[c.id] = c.value!;
  }
  return pairs;
}

function buildInteractionBeat(activity: Activity): TutorBeat {
  const interactionType: TutorBeat["interaction"] = (() => {
    switch (activity.type) {
      case "multiple_choice":
        return {
          type: "multiple_choice",
          prompt: activity.prompt,
          choices: buildChoices(activity),
        };
      case "drag_drop":
        return {
          type: "drag_drop",
          prompt: activity.prompt,
          dragItems: buildDragItems(activity),
          dragZones: buildDragZones(activity),
        };
      case "voice":
        return {
          type: "voice",
          prompt: activity.prompt,
          correctAnswer: activity.expectedAnswer,
        };
      case "draw":
        return { type: "scratchpad", prompt: activity.prompt };
      case "tap":
        return { type: "tap", prompt: activity.prompt, choices: buildChoices(activity) };
      case "match": {
        const hasPairs = buildPairMap(activity) !== null;
        return hasPairs
          ? {
              type: "match",
              prompt: activity.prompt,
              choices: buildChoices(activity),
              dragItems: buildDragItems(activity),
              dragZones: buildDragZones(activity),
            }
          : { type: "match", prompt: activity.prompt, choices: buildChoices(activity) };
      }
      case "narration":
      case "video":
      case "audio":
      default:
        return undefined;
    }
  })();

  return {
    id: `${activity.id}-task`,
    type: interactionType ? "interaction" : "narration",
    tutorState: "encouraging",
    narration: activity.prompt,
    visuals: [
      {
        id: `${activity.id}-card`,
        type: "card",
        content: activity.title,
        animation: "fade_in",
        position: { x: 50, y: 20 },
      },
    ],
    interaction: interactionType,
    surface: buildSurface(activity, "surface"),
  };
}

function buildIntroBeat(activity: Activity, index: number): TutorBeat {
  return {
    id: `${activity.id}-intro`,
    type: "narration",
    tutorState: "speaking",
    narration: `${activity.title}.`,
    visuals: [
      {
        id: `${activity.id}-intro-card`,
        type: "card",
        content: activity.title,
        animation: index === 0 ? "bounce" : "fade_in",
        position: { x: 50, y: 30 },
      },
    ],
  };
}

function buildClosingBeat(plan: SessionPlan): TutorBeat {
  return {
    id: "session-close",
    type: "celebration",
    tutorState: "celebrating",
    narration: "Great work — session complete!",
    visuals: [
      {
        id: "close-card",
        type: "card",
        content: "Session complete",
        animation: "bounce",
        position: { x: 50, y: 30 },
      },
    ],
  };
}

/**
 * F13: derive the SERVER-HELD scoring spec for each scorable surface in a
 * session plan. The spec comes from the reviewed activity's own answer key
 * (correct choice / pairs / expectedAnswer) — never from anything a client sent —
 * and is persisted at serve time (tutor_served_surfaces) so surface-submit
 * can only mint a scoring receipt against this truth. Activity types with
 * no deterministic answer key here (narration, video, audio,
 * free-form voice) produce no spec: their submissions score for UX but stay
 * unreceipted, i.e. non-evidence.
 */
export function deriveServedSurfaceScoring(
  plan: SessionPlan,
): Array<{ surfaceId: string; activityId: string; scoring: SurfaceScoringSpec }> {
  const out: Array<{ surfaceId: string; activityId: string; scoring: SurfaceScoringSpec }> = [];
  for (const activity of plan.activities ?? []) {
    // Must match buildSurface(activity, "surface") — the id the client
    // echoes back on submit.
    const surfaceId = `${activity.id}-surface`;
    switch (activity.type) {
      case "multiple_choice":
      case "tap": {
        const correct = (activity.choices ?? []).find((c) => c.correct === true);
        if (correct) {
          out.push({ surfaceId, activityId: activity.id, scoring: { mode: "exact", correctAnswer: correct.id } });
        }
        break;
      }
      case "drag_drop":
      case "match": {
        const correctPairs = buildPairMap(activity);
        if (correctPairs) {
          out.push({ surfaceId, activityId: activity.id, scoring: { mode: "exact", correctPairs } });
          break;
        }
        const correct = (activity.choices ?? []).filter((c) => c.correct === true);
        if (correct.length === 1) {
          out.push({ surfaceId, activityId: activity.id, scoring: { mode: "exact", correctAnswer: correct[0]!.id } });
        }
        break;
      }
      case "voice": {
        if (activity.freeForm !== true && activity.expectedAnswer) {
          out.push({
            surfaceId,
            activityId: activity.id,
            scoring: { mode: "exact", correctAnswer: activity.expectedAnswer },
          });
        }
        break;
      }
      case "draw":
        // Scratchpad work is process-scored (visible engagement), the same
        // semantics the scorer applies — the mode itself is server-chosen.
        out.push({ surfaceId, activityId: activity.id, scoring: { mode: "process" } });
        break;
      default:
        break;
    }
  }
  return out;
}

/**
 * Convert a real curriculum-driven ``SessionPlan`` into the Beat[]
 * the web/mobile lesson stage consumes. Throws if the plan has zero
 * activities — callers should treat that as a hard failure (no demo
 * fallback).
 */
export function buildTutorSurfaceBeats(plan: SessionPlan): TutorSurfaceBeatsResponse {
  if (!plan || !Array.isArray(plan.activities) || plan.activities.length === 0) {
    throw new Error("buildTutorSurfaceBeats: session plan must include at least one activity");
  }
  const beats: TutorBeat[] = [];
  plan.activities.forEach((activity, index) => {
    beats.push(buildIntroBeat(activity, index));
    beats.push(buildInteractionBeat(activity));
  });
  beats.push(buildClosingBeat(plan));
  return {
    beats,
    meta: {
      tutorId: plan.tutorId,
      learnerId: plan.learnerId,
      functioningLevel: plan.functioningLevel,
      activityCount: plan.activities.length,
      rationale: plan.rationale,
    },
  };
}
