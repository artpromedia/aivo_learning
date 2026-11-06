/**
 * `@aivo/skill-graphs/client` — the client-safe surface (BK-F1).
 *
 * Types and pure helpers only. Nothing here imports a seed graph, so a web
 * client component or the mobile bundle can use it without shipping the
 * seed registry (`SEED_GRAPHS`, `getSeedGraph`), which stays on the server
 * entry (`@aivo/skill-graphs/server`) and the package root.
 *
 * Never import `./index.js` or a seed module from this file: the
 * entry-points test walks this module's import graph and fails if it
 * reaches either.
 */
export type {
  FrameworkId,
  FrameworkRef,
  Subject,
  GradeBand,
  Skill,
  SkillGraph,
  SkillGraphAttestation,
  SkillGraphStatus,
  GraphIssue,
} from "./types.js";

export {
  GRAPH_ATTESTATIONS,
  getGraphAttestation,
  graphBandCoverage,
  isGraphProductionReady,
} from "./attestations.js";

export {
  validateGraph,
  indexGraph,
  getSkill,
  topologicalSort,
  findByFrameworkCode,
  prerequisiteClosure,
} from "./graph.js";

export { isServableGraph } from "./servable.js";
export { normalizeCurriculumSkillId } from "./curriculum-id.js";
