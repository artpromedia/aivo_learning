/**
 * teaching-program/v1 — the area part/whole semantic model (Nova unit
 * fractions, CCSS 3.NF.A.1).
 *
 * Every modeled beat and every learner item in an area-fraction program
 * carries one of these states. The STATE is the mathematical truth; a theme
 * (train cargo panel, orange sectors, a plain bar) only chooses how it is
 * drawn and described. The checks below are what make a themed realization
 * safe: whatever the picture, the whole is one whole, a named fraction's
 * parts are equal, the label agrees with the count, and two wholes being
 * compared are the same size.
 *
 * Pure and dependency-free so the compiler, the server and the renderer
 * tests all run the same predicates.
 */

/** How the area whole is drawn. A collection (four separate cars) is NOT an area whole. */
export const AREA_WHOLE_SHAPES = ["bar", "circle"] as const;
export type AreaWholeShape = (typeof AREA_WHOLE_SHAPES)[number];

/**
 * Constructs a fraction model can evidence. `area_part_whole` is the 3.NF.A.1
 * construct this program teaches; `set_of_objects` (count four cars, one is
 * red) is a different construct and may never stand in for it silently.
 */
export const FRACTION_CONSTRUCTS = ["area_part_whole", "set_of_objects", "length_number_line"] as const;
export type FractionConstruct = (typeof FRACTION_CONSTRUCTS)[number];

export interface AreaFractionState {
  model: "area_fraction";
  shape: AreaWholeShape;
  /** Relative size of the whole. Wholes shown together must match. */
  wholeSize: number;
  /**
   * Relative part sizes, summing to 1. `null` = the whole is not yet cut.
   * Unequal sizes are allowed ONLY to depict a misconception (and then the
   * state must not carry a fraction label).
   */
  parts: number[] | null;
  /** Indexes of highlighted parts. */
  shaded: number[];
  /** Fraction notation shown with the state, e.g. "1/4"; null = none shown. */
  label: string | null;
}

const EPS = 1e-9;

/** `n` equal parts of one whole. */
export function equalParts(n: number): number[] {
  return Array.from({ length: n }, () => 1 / n);
}

export function partsAreEqual(parts: readonly number[]): boolean {
  if (parts.length === 0) return false;
  const first = parts[0]!;
  return parts.every((p) => Math.abs(p - first) < EPS);
}

/** "a/b" for an equal-part state, or null when it cannot honestly be named. */
export function fractionNameOf(state: Pick<AreaFractionState, "parts" | "shaded">): string | null {
  if (!state.parts || !partsAreEqual(state.parts)) return null;
  return `${state.shaded.length}/${state.parts.length}`;
}

/**
 * A stable fingerprint of WHAT is shown (not how it is themed): two items
 * with the same fingerprint are the same mathematical task whatever their
 * art, so a re-skinned demonstration is never a fresh independent item.
 */
export function stateFingerprint(state: AreaFractionState): string {
  if (!state.parts) return `whole`;
  const equal = partsAreEqual(state.parts);
  return equal
    ? `eq:${state.shaded.length}/${state.parts.length}`
    : `uneq:${state.parts.map((p) => p.toFixed(4)).join(",")}|${[...state.shaded].sort().join(",")}`;
}

export interface FractionInvariantIssue {
  code:
    | "parts_do_not_sum_to_whole"
    | "part_size_not_positive"
    | "shaded_index_out_of_range"
    | "shaded_duplicate"
    | "label_on_unequal_parts"
    | "label_disagrees_with_state"
    | "label_on_uncut_whole"
    | "whole_size_not_positive";
  message: string;
}

/** Invariants every single state must hold. */
export function checkAreaFractionState(state: AreaFractionState): FractionInvariantIssue[] {
  const issues: FractionInvariantIssue[] = [];
  if (!(state.wholeSize > 0)) {
    issues.push({ code: "whole_size_not_positive", message: "the whole must have a positive size" });
  }
  if (state.parts === null) {
    if (state.shaded.length > 0) {
      issues.push({ code: "shaded_index_out_of_range", message: "an uncut whole has no parts to shade" });
    }
    if (state.label !== null) {
      issues.push({ code: "label_on_uncut_whole", message: "an uncut whole cannot carry a fraction label" });
    }
    return issues;
  }
  if (state.parts.some((p) => !(p > 0))) {
    issues.push({ code: "part_size_not_positive", message: "every part must have a positive size" });
  }
  const sum = state.parts.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-6) {
    issues.push({ code: "parts_do_not_sum_to_whole", message: `parts sum to ${sum}, not one whole` });
  }
  if (state.shaded.some((i) => !Number.isInteger(i) || i < 0 || i >= state.parts!.length)) {
    issues.push({ code: "shaded_index_out_of_range", message: "a shaded index names no part" });
  }
  if (new Set(state.shaded).size !== state.shaded.length) {
    issues.push({ code: "shaded_duplicate", message: "a part is shaded twice" });
  }
  if (state.label !== null) {
    const name = fractionNameOf(state);
    if (name === null) {
      issues.push({
        code: "label_on_unequal_parts",
        message: "a fraction name requires equal parts; unequal parts may only be shown unlabeled",
      });
    } else if (name !== state.label) {
      issues.push({ code: "label_disagrees_with_state", message: `label ${state.label} but the state shows ${name}` });
    }
  }
  return issues;
}

/** Wholes shown side by side (a comparison or a choice set) must be the same size. */
export function checkSameSizeWholes(states: readonly AreaFractionState[]): string | null {
  if (states.length < 2) return null;
  const size = states[0]!.wholeSize;
  return states.every((s) => Math.abs(s.wholeSize - size) < EPS)
    ? null
    : "wholes shown together must be the same size, or the parts cannot be compared";
}

/** Bars fallback for clients that only render the legacy `bars` visual. */
export function barsFallbackOf(state: AreaFractionState, label: string): { den: number; fill: number; label: string } | null {
  // A legacy bar can only draw EQUAL parts with a leading shaded run. An
  // unequal (misconception) state or a non-leading highlight has no honest
  // bar drawing; the caller uses the beat's static text equivalent instead.
  if (!state.parts) return { den: 1, fill: 0, label };
  if (!partsAreEqual(state.parts)) return null;
  const sorted = [...state.shaded].sort((a, b) => a - b);
  if (!sorted.every((v, i) => v === i)) return null;
  return { den: state.parts.length, fill: state.shaded.length, label };
}
