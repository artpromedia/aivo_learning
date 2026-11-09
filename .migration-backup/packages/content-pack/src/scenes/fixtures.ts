/**
 * The hero Stage scene fixtures (SPECS §2): the 3+2 astronaut scene,
 * exactly as authored in the design handoff, plus the 2+2 follow-up
 * (design prototype scene 2). Pure JSON-serializable data — kept as TS
 * modules so every consumer (tsc, Node ESM, Metro/Expo, webpack)
 * resolves them identically with no JSON-module import semantics.
 */
import type { SceneSpecInput } from "../scene-spec.js";

export const ADD_WITHIN_5_SPACE_01: SceneSpecInput = {
  sceneId: "add-within-5-space-01",
  tutor: "nova",
  band: "k5",
  theme: "space",
  skill: "K.OA.A.2",
  title: "Add within 5",
  primitive: "manipulate",
  prompt: "3 astronauts are on the Moon. 2 more just landed. How many astronauts go in the cargo bay?",
  greet: "3 astronauts are here, and 2 just landed. Load them all into the cargo bay!",
  nudge: "Count each astronaut — tap them one by one and watch the numbers.",
  win: "5 astronauts — you counted every one!",
  manipulatives: [
    { sprite: "astronaut", group: "a", count: 3 },
    { sprite: "astronaut", group: "b", count: 2 },
  ],
  container: { art: "cargo-bay", slots: 5 },
  answer: { kind: "choice", options: [4, 5, 6], correct: 5 },
  scaffolds: ["ten-frame", "count-on"],
  celebration: "stars",
};

export const ADD_WITHIN_5_SPACE_02: SceneSpecInput = {
  sceneId: "add-within-5-space-02",
  tutor: "nova",
  band: "k5",
  theme: "space",
  skill: "K.OA.A.2",
  title: "Add within 5 — scene 2",
  primitive: "manipulate",
  prompt: "2 astronauts are on the Moon. 2 more just landed. How many astronauts go in the cargo bay?",
  greet: "2 astronauts are here, and 2 just landed. Load them all into the cargo bay!",
  nudge: "Count each astronaut — tap them one by one and watch the numbers.",
  win: "4 astronauts — you counted every one!",
  manipulatives: [
    { sprite: "astronaut", group: "a", count: 2 },
    { sprite: "astronaut", group: "b", count: 2 },
  ],
  container: { art: "cargo-bay", slots: 4 },
  answer: { kind: "count", target: 4 },
  scaffolds: ["ten-frame", "count-on"],
  celebration: "stars",
};
