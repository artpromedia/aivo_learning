/**
 * Accessibility engine contract (Phase 3, PROMPT 4; updated for HC1 / D11 / AG3).
 *
 * Encodes target sizing, motion budget, and assistive-technology verification
 * status. HC1 rule: no assistive technology may claim `"pass"` without a
 * dated, executed verification record (`verifiedOn` + `evidence`). Unverified
 * or unimplemented methods state that plainly.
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
  /** D2: openly licensed commercial-use symbol set (Mulberry, CC BY-SA) or none. */
  symbolSet: "Mulberry" | "none";
  dwellMs: number;          // 0 = no dwell selection
  scan: boolean;            // switch/auto-scan enabled
}

/** The per-level UI contract. Emergent levels get the largest targets and reduced/no motion. */
export const LEVEL_CONTRACTS: Record<Tier, LevelContract> = {
  L1: { tier: "L1", name: "Emerging", motion: "none", minTargetPx: 64, inputs: ["switch", "screen_reader"], symbolSet: "Mulberry", dwellMs: 0, scan: true },
  L2: { tier: "L2", name: "Developing", motion: "reduced", minTargetPx: 56, inputs: ["switch", "tts", "screen_reader"], symbolSet: "Mulberry", dwellMs: 0, scan: true },
  L3: { tier: "L3", name: "Expanding", motion: "reduced", minTargetPx: 48, inputs: ["tts", "screen_reader"], symbolSet: "none", dwellMs: 0, scan: false },
  L4: { tier: "L4", name: "Bridging", motion: "full", minTargetPx: 44, inputs: ["screen_reader"], symbolSet: "none", dwellMs: 0, scan: false },
  L5: { tier: "L5", name: "Independent", motion: "full", minTargetPx: 44, inputs: ["screen_reader"], symbolSet: "none", dwellMs: 0, scan: false },
};

export const TIERS: Tier[] = ["L1", "L2", "L3", "L4", "L5"];

/** WCAG 2.2-new success criteria the product must cover (the deltas from 2.1). */
export const WCAG22_NEW = ["2.4.11", "2.5.7", "2.5.8", "3.2.6", "3.3.7"];

export type AtVerificationStatus = "pass" | "unverified" | "not_implemented" | "n/a";

/**
 * Assistive-tech verification matrix (HC1 / D11 / AG3).
 * A `"pass"` status is allowed ONLY when `verifiedOn` (YYYY-MM-DD) and
 * `evidence` point to an executed verification record. Until a manual AT run
 * is recorded with a date, rows stay `"unverified"` or `"not_implemented"`.
 */
export interface AtMatrixRow {
  method: string;
  levels: Record<Tier, AtVerificationStatus>;
  verifiedOn: string | null;
  evidence: string | null;
}

export const AT_MATRIX: AtMatrixRow[] = [
  { method: "Screen reader — VoiceOver", levels: { L1: "unverified", L2: "unverified", L3: "unverified", L4: "unverified", L5: "unverified" }, verifiedOn: null, evidence: null },
  { method: "Screen reader — TalkBack", levels: { L1: "unverified", L2: "unverified", L3: "unverified", L4: "unverified", L5: "unverified" }, verifiedOn: null, evidence: null },
  { method: "Screen reader — NVDA", levels: { L1: "unverified", L2: "unverified", L3: "unverified", L4: "unverified", L5: "unverified" }, verifiedOn: null, evidence: null },
  { method: "Switch access (1–2 switch)", levels: { L1: "unverified", L2: "unverified", L3: "n/a", L4: "n/a", L5: "n/a" }, verifiedOn: null, evidence: null },
  { method: "Eye-gaze / dwell", levels: { L1: "not_implemented", L2: "not_implemented", L3: "n/a", L4: "n/a", L5: "n/a" }, verifiedOn: null, evidence: null },
  { method: "Partner-assisted scanning", levels: { L1: "not_implemented", L2: "n/a", L3: "n/a", L4: "n/a", L5: "n/a" }, verifiedOn: null, evidence: null },
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** HC1 invariant: no row may claim "pass" without a dated evidence record. */
export function atMatrixHasOnlyDatedPasses(rows: readonly AtMatrixRow[] = AT_MATRIX): boolean {
  return rows.every((row) => {
    const hasPass = TIERS.some((t) => row.levels[t] === "pass");
    if (!hasPass) return true;
    return Boolean(row.verifiedOn && ISO_DATE.test(row.verifiedOn) && row.evidence && row.evidence.trim().length > 0);
  });
}

/** True iff the VPAT covers every WCAG-2.2-new criterion at "Supports". */
export function vpatCoversWcag22New(): boolean {
  return WCAG22_NEW.every((id) => WCAG22_CRITERIA.some((c) => c.id === id && c.conformance === "Supports"));
}

/** Motion budget must be reduced/none at the most-supported levels (reduce-motion honored). */
export function motionReducedAtSupportLevels(): boolean {
  return LEVEL_CONTRACTS.L1.motion !== "full" && LEVEL_CONTRACTS.L2.motion !== "full";
}
