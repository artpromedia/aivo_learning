/**
 * Deterministic SceneSpec answer evaluation — the ONLY way scene
 * correctness is decided, on the client stage and on the server alike.
 * Never a model, never ad hoc in a component (GROUNDRULES; Session 4 §3).
 */
import type { SceneSpec } from "./scene-spec.js";

/** Learner response snapshot for a scene, by answer kind. */
export interface SceneResponse {
  /** choice: the picked option value. count/range: the entered number. */
  value?: number | string;
  /** placement: zone index each source landed in (-1 = not placed). */
  placements?: number[];
  /** echo: pad indexes the learner played back, in order. */
  echoed?: number[];
  /** goal: whether the deterministic plan simulation reached the goal. */
  reachedGoal?: boolean;
  /** values: the named values the learner settled on (m/b, x/y/area…). */
  values?: Record<string, number>;
}

export type SceneVerdict = "correct" | "incorrect" | "accepted";

/**
 * Evaluate a response against the scene's success rule. `accepted` means
 * the scene is unscored (`answer.kind: "none"`) — every answer advances.
 */
export function evaluateSceneAnswer(scene: SceneSpec, response: SceneResponse): SceneVerdict {
  const answer = scene.answer;
  switch (answer.kind) {
    case "none":
      return "accepted";
    case "choice": {
      if (response.value === undefined) return "incorrect";
      // Numeric options may arrive as strings from a number pad.
      const normalize = (v: number | string) => String(v);
      return normalize(response.value) === normalize(answer.correct) ? "correct" : "incorrect";
    }
    case "count": {
      const value = typeof response.value === "string" ? Number.parseInt(response.value, 10) : response.value;
      return value === answer.target ? "correct" : "incorrect";
    }
    case "placement":
      return isPlacementComplete(scene, response.placements ?? []) ? "correct" : "incorrect";
    case "echo": {
      const echoed = response.echoed ?? [];
      return echoed.length === answer.pattern.length && echoed.every((p, i) => p === answer.pattern[i])
        ? "correct"
        : "incorrect";
    }
    case "goal":
      return response.reachedGoal === true ? "correct" : "incorrect";
    case "range": {
      const value = typeof response.value === "string" ? Number.parseFloat(response.value) : response.value;
      if (typeof value !== "number" || Number.isNaN(value)) return "incorrect";
      return Math.abs(value - answer.target) <= answer.tolerance ? "correct" : "incorrect";
    }
    case "values": {
      const got = response.values;
      if (!got) return "incorrect";
      const keys = Object.keys(answer.expected);
      return keys.length > 0 && keys.every((k) => got[k] === answer.expected[k])
        ? "correct"
        : "incorrect";
    }
  }
}

/**
 * Placement completion: every non-distractor source rests in a zone that
 * accepts its category, and no zone is over capacity. Works for both
 * dialects — hero scenes (manipulatives + container) are expanded by the
 * stage engine into sources/zones before play, so `placements` is always
 * indexed by source.
 */
export function isPlacementComplete(scene: SceneSpec, placements: number[]): boolean {
  const sources = expandedSources(scene);
  const zones = expandedZones(scene);
  if (sources.length === 0 || zones.length === 0) return false;

  const load = new Array<number>(zones.length).fill(0);
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i];
    const zoneIndex = placements[i] ?? -1;
    const isDistractor = source.category === "x";
    if (zoneIndex < 0) {
      if (isDistractor) continue; // distractors never need a home
      return false;
    }
    const zone = zones[zoneIndex];
    if (!zone) return false;
    if (zone.accepts !== "*" && zone.accepts !== source.category) return false;
    load[zoneIndex] += 1;
    if (load[zoneIndex] > (zone.capacity ?? 1)) return false;
  }
  return true;
}

/** Sources for play: explicit `sources`, or manipulative groups expanded. */
export function expandedSources(scene: SceneSpec): Array<{ label: string; category: string }> {
  if (scene.sources?.length) {
    return scene.sources.map((s) => ({ label: s.label, category: s.category }));
  }
  return (scene.manipulatives ?? []).flatMap((group) =>
    Array.from({ length: group.count }, () => ({ label: group.sprite, category: group.group })),
  );
}

/** Zones for play: explicit `zones`, or the container's N any-slots. */
export function expandedZones(scene: SceneSpec): Array<{ accepts: string; capacity?: number }> {
  if (scene.zones?.length) {
    return scene.zones.map((z) => ({ accepts: z.accepts, capacity: z.capacity }));
  }
  if (scene.container) {
    return Array.from({ length: scene.container.slots }, () => ({ accepts: "*" }));
  }
  return [];
}
