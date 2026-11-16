/**
 * Superseded seed-pack versions, retained ONLY so in-flight learning plans
 * that pinned them keep resolving to the exact content they were composed
 * from. A superseded version is never offered to a new plan: it is not in
 * `SEEDED_PACKS`, no tutor lists it, and `getSeededPack` never returns it.
 *
 * Add an entry when a sealed seed is re-versioned and stored plans may pin
 * the old version; the file is the old source, unedited, so its review
 * digest is the one those plans recorded.
 *
 * The first two entries (math-1 and math-2 at 2.0.0) establish the rule
 * rather than rescue known plans: the objective-bound planner refused every
 * skill of both versions at every level (that was the gap 2.1.0 closes), so
 * no plan can have pinned either without the draft supplement that was
 * promoted into 2.1.0 — and a pin that cites that removed supplement takes
 * explicit recovery. services/tutor-svc/tests/k12-7-pack-loops.test.ts
 * asserts both facts.
 */
import type { ContentPack } from "../../types.js";
import { math1Fall2026V200 } from "./math-1-fall-2026.v2.0.0.js";
import { math2Fall2026V200 } from "./math-2-fall-2026.v2.0.0.js";

export const SUPERSEDED_SEEDED_PACKS: readonly ContentPack[] = Object.freeze([math1Fall2026V200, math2Fall2026V200]);

/** The retained pack for EXACTLY (id, version), or undefined. */
export function getSupersededSeededPack(id: string, version: string): ContentPack | undefined {
  return SUPERSEDED_SEEDED_PACKS.find((pack) => pack.id === id && pack.version === version);
}
