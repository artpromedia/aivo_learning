import { SpatialSceneSchema } from "./learner-input.js";
import type { LearnerSnapshotV1 } from "./learner-stage-v1.js";

/** Authored parity content, without rubric/answer keys. Used by both renderer suites. */
const common = {
  version: 1, gradeBand: "primary", rawInkPersistence: "memory-only",
  acceptedModalities: ["drag", "select-place", "keyboard", "switch", "accessibility", "type", "ink"],
} as const;
export const LEARNER_SPATIAL_PARITY_SCENES = {
  "fraction-bar": SpatialSceneSchema.parse({ ...common, sceneId: "fraction-transfer", representation: "fraction-bar", name: "Equivalent fractions", description: "Move the half bar to the matching partition. Use the adjacent writing area to work it out.", modelText: "1/2 = ?/4",
    answer: { regionId: "fraction-entry", label: "Number of fourths", format: "number", maxLength: 8 },
    objects: [{ id: "half", label: "One half", description: "One of two equal parts shaded", home: { x: .2, y: .52 }, targetClass: "fraction", fraction: { numerator: 1, denominator: 2 } }],
    targets: [{ id: "fourths", label: "Fourth-size parts", description: "Two of four equal parts", x: .58, y: .4, width: .3, height: .18, targetClass: "fraction", fraction: { numerator: 2, denominator: 4 } }],
  }),
  regrouping: SpatialSceneSchema.parse({ ...common, sceneId: "place-value-trade", representation: "regrouping", name: "Place-value regrouping", description: "Move the bundle of ten ones into the tens column. Trace your work and enter the number of tens.", modelText: "10 ones → tens",
    answer: { regionId: "tens-entry", label: "Number of tens", format: "number", maxLength: 8 },
    objects: [{ id: "ten-ones", label: "Bundle of ten ones", description: "Ten units kept together as one equivalent bundle", home: { x: .22, y: .5 }, targetClass: "bundle", placeValue: 10 }],
    targets: [{ id: "tens-column", label: "Tens", description: "Place-value column for groups of ten", x: .58, y: .3, width: .28, height: .5, targetClass: "bundle", placeValue: 10 }],
  }),
  prism_faces: SpatialSceneSchema.parse({ ...common, sceneId: "prism-labels", representation: "prism_faces", name: "Prism faces", description: "Rotate the prism. Select a face label, then its labeled position.", modelText: "Faces of a rectangular prism",
    objects: [{ id: "front-label", label: "Front face", description: "Rectangular face at the front", home: { x: .2, y: .72 }, targetClass: "face" }, { id: "top-label", label: "Top face", description: "Rectangular face above the front", home: { x: .65, y: .72 }, targetClass: "face" }],
    targets: [{ id: "front-slot", label: "Front position", description: "Position beside the front rectangle", x: .1, y: .36, width: .25, height: .15, targetClass: "face" }, { id: "top-slot", label: "Top position", description: "Position beside the top rectangle", x: .65, y: .36, width: .25, height: .15, targetClass: "face" }],
  }),
  sequence_board: SpatialSceneSchema.parse({ ...common, sceneId: "story-order", representation: "sequence_board", name: "Story sequence", description: "Arrange the story cards in labeled positions. You can move a card again to swap positions.", modelText: "Put the story in order",
    objects: [{ id: "seed", label: "Plant a seed", description: "A seed goes into soil", home: { x: .2, y: .7 }, targetClass: "story-card" }, { id: "water", label: "Water the seed", description: "Water goes onto the soil", home: { x: .5, y: .7 }, targetClass: "story-card" }, { id: "sprout", label: "See a sprout", description: "A small plant grows", home: { x: .8, y: .7 }, targetClass: "story-card" }],
    targets: ["First", "Next", "Last"].map((label, i) => ({ id: `position-${i}`, label, description: `Story position ${i + 1}`, targetClass: "story-card", x: .05 + i * .32, y: .3, width: .26, height: .18 })),
  }),
};
export function learnerSpatialParitySnapshot(kind: keyof typeof LEARNER_SPATIAL_PARITY_SCENES): LearnerSnapshotV1 {
  const scene = LEARNER_SPATIAL_PARITY_SCENES[kind];
  return { version: 1, position: 0, ref: { sessionId: "p04-parity", problemId: scene.sceneId, revision: 0 }, skillId: scene.sceneId, locale: "en", prompt: [{ id: `${scene.sceneId}-prompt`, text: scene.description, lang: "en" }], workspace: { kind: "spatial", surfaceId: `${scene.sceneId}-surface`, sceneId: scene.sceneId, transferKey: scene.sceneId, scene }, allowedActions: ["submit", "help", "replay", "break", "exit"] };
}
