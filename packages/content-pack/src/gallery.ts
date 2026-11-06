/**
 * `@aivo/content-pack/gallery` — design-system gallery fixtures (BK-F1).
 *
 * The learning-patterns gallery (`apps/web/src/app/design-system/`) is a
 * client page that renders complete exemplar scenes, answers included, on
 * purpose. It is not a learner route. This entry gives it those fixtures
 * without the package root, so the gallery no longer ships the skill-graph
 * seed registry or the seeded packs. Learner code never imports it: scene
 * helpers are on `@aivo/content-pack/client`, and the scenes a learner sees
 * arrive as `ClientSceneSpec` inside the prepared lesson.
 *
 * Every module re-exported here validates its fixtures at load (see the
 * `sideEffects` list in package.json).
 */
export * from "./pattern-gallery-fixtures.js";
export * from "./whole-learner-exemplars.js";
export * from "./nova-exemplars.js";
export * from "./scenes/math-workbenches.js";
export { LITERACY_SCENES, P5_SCIENCE_SCENES } from "./scenes/index.js";
