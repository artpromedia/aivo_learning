/**
 * Grade-target resolution — moved to @aivo/pedagogy (four-area Discovery, P04)
 * so the tutor-chat, homework and lesson-shell paths derive the operational
 * delivery band from ONE resolver. This module re-exports it unchanged so
 * every existing learning-svc import (`./grade-target.js`,
 * `../services/grade-target.js`) and test path is preserved.
 */
export {
  resolveGradeTargets,
  type GradeTargetResolution,
  type GradeTargetSource,
} from "@aivo/pedagogy";
