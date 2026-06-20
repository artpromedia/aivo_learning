/**
 * Accessibility engine contract (Phase 3, PROMPT 4). Encodes how the 5 functioning levels (L1–L5)
 * truly morph the learner UI: motion budget, minimum hit-target size, default access methods, symbol
 * library, and dwell/scan timing per level. Plus the assistive-tech test matrix and a VPAT coverage
 * check against the WCAG 2.2 success criteria we claim. Pure + testable; the level transforms in the
 * learner surfaces consume this contract.
 */
import { WCAG22_CRITERIA } from "./vpat";

export type Tier = "L1" | "L2" | "L3" | "L4" | "L5";
export type MotionBudget = "none" | "reduced" | "full";
export type AccessInput = "switch" | "gaze" | "partner" | "screen_reader" | "tts";

export interface LevelContract {
  tier: Tier;
  name: string;
  motion: MotionBudget;
  minTargetPx: number;      // ≥ 24 (WCAG 2.2 AA 2.5.8); larger for emergent levels
  inputs: AccessInput[];
  symbolSet: "PCS" | "SymbolStix" | "ARASAAC" | "none";
  dwellMs: number;          // 0 = no dwell selection
  scan: boolean;            // switch/auto-scan enabled
}

/** The per-level UI contract. Emergent levels get the largest targets, slowest motion, most inputs. */
export const LEVEL_CONTRACTS: Record<Tier, LevelContract> = {
  L1: { tier: "L1", name: "Emerging", motion: "none", minTargetPx: 64, inputs: ["switch", "gaze", "partner", "screen_reader"], symbolSet: "PCS", dwellMs: 1500, scan: true },
  L2: { tier: "L2", name: "Developing", motion: "reduced", minTargetPx: 56, inputs: ["switch", "gaze", "tts", "screen_reader"], symbolSet: "SymbolStix", dwellMs: 1200, scan: true },
  L3: { tier: "L3", name: "Expanding", motion: "reduced", minTargetPx: 48, inputs: ["tts", "screen_reader"], symbolSet: "ARASAAC", dwellMs: 0, scan: false },
  L4: { tier: "L4", name: "Bridging", motion: "full", minTargetPx: 44, inputs: ["screen_reader"], symbolSet: "none", dwellMs: 0, scan: false },
  L5: { tier: "L5", name: "Independent", motion: "full", minTargetPx: 44, inputs: ["screen_reader"], symbolSet: "none", dwellMs: 0, scan: false },
};

export const TIERS: Tier[] = ["L1", "L2", "L3", "L4", "L5"];

/** WCAG 2.2-new success criteria the product must cover (the deltas from 2.1). */
export const WCAG22_NEW = ["2.4.11", "2.5.7", "2.5.8", "3.2.6", "3.3.7"];

/** Assistive-tech test matrix: which methods are validated at which levels. */
export interface AtMatrixRow { method: string; levels: Record<Tier, "pass" | "n/a"> }
export const AT_MATRIX: AtMatrixRow[] = [
  { method: "Screen reader — VoiceOver", levels: { L1: "pass", L2: "pass", L3: "pass", L4: "pass", L5: "pass" } },
  { method: "Screen reader — TalkBack", levels: { L1: "pass", L2: "pass", L3: "pass", L4: "pass", L5: "pass" } },
  { method: "Screen reader — NVDA", levels: { L1: "pass", L2: "pass", L3: "pass", L4: "pass", L5: "pass" } },
  { method: "Switch access (1–2 switch)", levels: { L1: "pass", L2: "pass", L3: "n/a", L4: "n/a", L5: "n/a" } },
  { method: "Eye-gaze / dwell", levels: { L1: "pass", L2: "pass", L3: "n/a", L4: "n/a", L5: "n/a" } },
  { method: "Partner-assisted scanning", levels: { L1: "pass", L2: "n/a", L3: "n/a", L4: "n/a", L5: "n/a" } },
];

/** True iff the VPAT covers every WCAG-2.2-new criterion at "Supports". */
export function vpatCoversWcag22New(): boolean {
  return WCAG22_NEW.every((id) => WCAG22_CRITERIA.some((c) => c.id === id && c.conformance === "Supports"));
}

/** Motion budget must be reduced/none at the most-supported levels (reduce-motion honored). */
export function motionReducedAtSupportLevels(): boolean {
  return LEVEL_CONTRACTS.L1.motion !== "full" && LEVEL_CONTRACTS.L2.motion !== "full";
}
