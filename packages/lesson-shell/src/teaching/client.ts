/**
 * The client-safe slice of teaching-program/v1: the semantic model, the
 * program/realization schemas, the worked-model wire schema, the gate and
 * the evidence classification. The compiler, the compile cache, the program
 * registry and the authored programs (which carry item keys) stay on the
 * package root / `./server` — clients never compile or select a lesson.
 */
export * from "./area-fraction.js";
export * from "./fraction-comparison.js";
export * from "./program.js";
export * from "./wire.js";
export * from "./validate.js";
export * from "./evidence.js";
