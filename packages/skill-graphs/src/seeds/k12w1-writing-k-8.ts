import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 1 — writing universe expansion graph (K-8).
 *
 * New DRAFT skills for every writing universe entry that no existing seed
 * skill covers (docs/curriculum/k12-2/manifest-writing.json), authored
 * against data/k12-universe/writing.json per
 * docs/curriculum/k12-2/CONVENTIONS.md. One file spans the whole K-8
 * wave so cross-grade prerequisites stay within one graph
 * (validateGraph rejects cross-graph references). Grades are authored
 * in ascending order.
 *
 * Registered as an EMPTY skeleton by the integrating session so the
 * per-subject authoring slices never have to edit src/index.ts;
 * the subject slice fills in the skills.
 *
 * Everything here is DRAFT (provenance ai_drafted, reviewer null) —
 * no attestation, review fields unsigned.
 */
export const k12w1WritingK8: SkillGraph = {
  id: "k12w1-writing-k-8",
  title: "Writing — K-8 universe expansion (K12-2 Wave 1, draft)",
  version: "0.1.0",
  source: "K12-2 Wave 1 — authored against data/k12-universe/writing.json",
  framework: "CCSS-ELA",
  subject: "writing",
  gradeBand: "K",
  status: "draft",
  skills: [],
};
