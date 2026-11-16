/**
 * Superseded seed-pack versions, retained ONLY so in-flight learning plans
 * that pinned them keep resolving to the exact content they were composed
 * from. A superseded version is never offered to a new plan: it is not in
 * `SEEDED_PACKS`, no tutor lists it, and `getSeededPack` never returns it.
 *
 * Add an entry when a sealed seed is re-versioned and stored plans may pin
 * the old version; the file is the old source, unedited, so its review
 * digest is the one those plans recorded.
 */
import type { ContentPack } from "../../types.js";
import { math1Fall2026V200 } from "./math-1-fall-2026.v2.0.0.js";
import { math2Fall2026V200 } from "./math-2-fall-2026.v2.0.0.js";

export const SUPERSEDED_SEEDED_PACKS: readonly ContentPack[] = Object.freeze([math1Fall2026V200, math2Fall2026V200]);

/** The retained pack for EXACTLY (id, version), or undefined. */
export function getSupersededSeededPack(id: string, version: string): ContentPack | undefined {
  return SUPERSEDED_SEEDED_PACKS.find((pack) => pack.id === id && pack.version === version);
}
