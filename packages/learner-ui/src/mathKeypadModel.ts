/**
 * Pure, zero-dependency model for the shared MathKeypad (AG2-2 / MI-08).
 *
 * Kept React-free and DOM-free so React Native can import `@aivo/learner-ui/math-keypad`
 * directly without pulling web React into the native bundle (same contract as
 * `@aivo/learner-ui/presentation` and `@aivo/learner-ui/level-vocabulary`).
 *
 * Key layout and switch-scan order follow Codex's approved math desk sample
 * (`design/samples/2026-12-clean/math.html` + `math.css`): four rows of four
 * keys in LTR mathematical order (preserved in RTL locales), followed by the
 * erase/backspace control.
 */

export type MathKeypadKeyId =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "/"
  | "−"
  | "."
  | "("
  | ")"
  | "fraction"
  | "backspace";

export type MathKeypadAudience = "learner" | "adult";

export type MathKeypadRegister = "prek2" | "g35" | "g68" | "g912";

export interface MathKeypadLabels {
  /** Accessible group name for the keypad container. */
  keypadLabel: string;
  /** Accessible name for `/`. */
  divide: string;
  /** Accessible name for `.`. */
  decimal: string;
  /** Accessible name for `−`. */
  minus: string;
  /** Accessible name for `(`. */
  openParen: string;
  /** Accessible name for `)`. */
  closeParen: string;
  /** Visible short caption on the fraction template key. */
  fraction: string;
  /** Accessible name for the fraction template key. */
  fractionLabel: string;
  /** Accessible name for the backspace key. */
  backspace: string;
}

export const DEFAULT_MATH_KEYPAD_LABELS: MathKeypadLabels = {
  keypadLabel: "Math keypad",
  divide: "Slash",
  decimal: "Decimal point",
  minus: "Minus",
  openParen: "Open parenthesis",
  closeParen: "Close parenthesis",
  fraction: "Fraction",
  fractionLabel: "Fraction template",
  backspace: "Backspace",
};

export interface MathKeypadKeySpec {
  readonly id: MathKeypadKeyId;
  readonly kind: "digit" | "operator" | "template" | "action";
  /** Display glyph (for digits/operators); template/action keys render rich labels. */
  readonly glyph: string;
  /** Suffix used for `data-action-id` / `testID` (preserves SpatialWorkspace IDs). */
  readonly actionIdSuffix: string;
  /** Zero-based position in the canonical row-major switch-scan order. */
  readonly scanOrder: number;
  /** Label field name when the key needs a translated accessible name. */
  readonly labelKey?: keyof MathKeypadLabels;
}

/**
 * Canonical 17-key layout in deterministic switch-scan order:
 * Row 1: 1, 2, 3, /
 * Row 2: 4, 5, 6, −
 * Row 3: 7, 8, 9, .
 * Row 4: (, 0, ), fraction
 * Row 5 / action: backspace
 */
export const MATH_KEYPAD_KEYS: readonly MathKeypadKeySpec[] = [
  { id: "1", kind: "digit", glyph: "1", actionIdSuffix: "1", scanOrder: 0 },
  { id: "2", kind: "digit", glyph: "2", actionIdSuffix: "2", scanOrder: 1 },
  { id: "3", kind: "digit", glyph: "3", actionIdSuffix: "3", scanOrder: 2 },
  { id: "/", kind: "operator", glyph: "/", actionIdSuffix: "divide", scanOrder: 3, labelKey: "divide" },
  { id: "4", kind: "digit", glyph: "4", actionIdSuffix: "4", scanOrder: 4 },
  { id: "5", kind: "digit", glyph: "5", actionIdSuffix: "5", scanOrder: 5 },
  { id: "6", kind: "digit", glyph: "6", actionIdSuffix: "6", scanOrder: 6 },
  { id: "−", kind: "operator", glyph: "−", actionIdSuffix: "minus", scanOrder: 7, labelKey: "minus" },
  { id: "7", kind: "digit", glyph: "7", actionIdSuffix: "7", scanOrder: 8 },
  { id: "8", kind: "digit", glyph: "8", actionIdSuffix: "8", scanOrder: 9 },
  { id: "9", kind: "digit", glyph: "9", actionIdSuffix: "9", scanOrder: 10 },
  { id: ".", kind: "operator", glyph: ".", actionIdSuffix: "decimal", scanOrder: 11, labelKey: "decimal" },
  { id: "(", kind: "operator", glyph: "(", actionIdSuffix: "open-paren", scanOrder: 12, labelKey: "openParen" },
  { id: "0", kind: "digit", glyph: "0", actionIdSuffix: "0", scanOrder: 13 },
  { id: ")", kind: "operator", glyph: ")", actionIdSuffix: "close-paren", scanOrder: 14, labelKey: "closeParen" },
  { id: "fraction", kind: "template", glyph: "□/□", actionIdSuffix: "fraction", scanOrder: 15, labelKey: "fractionLabel" },
  { id: "backspace", kind: "action", glyph: "⌫", actionIdSuffix: "delete", scanOrder: 16, labelKey: "backspace" },
] as const;

export const MATH_KEYPAD_GRID_KEYS: readonly MathKeypadKeySpec[] = MATH_KEYPAD_KEYS.slice(0, 16);
export const MATH_KEYPAD_BACKSPACE_KEY: MathKeypadKeySpec = MATH_KEYPAD_KEYS[16]!;

/** Placeholder glyph inserted by the fraction template before digits fill each slot. */
export const MATH_FRACTION_SLOT = "□";

/**
 * Target-size floor in CSS pixels / logical points (V2 / D11 / AG2-2):
 * - Adults: at least 44 px
 * - Learners: at least 64 px (72 px for pre-K to grade 2)
 * When mounted inside a scaled stage (`stageScale < 1`), counter-scales so the
 * effective rendered size stays at or above the floor.
 */
export function mathKeypadTargetPx(
  audience: MathKeypadAudience = "learner",
  register?: MathKeypadRegister,
  stageScale = 1,
): number {
  const base =
    audience === "adult"
      ? 44
      : register === "prek2"
        ? 72
        : 64;
  if (!Number.isFinite(stageScale) || stageScale <= 0 || stageScale >= 1) {
    return base;
  }
  return Math.max(base, Math.ceil(base / stageScale));
}

export function resolveMathKeypadLabel(
  spec: MathKeypadKeySpec,
  labels: MathKeypadLabels,
): string {
  if (!spec.labelKey) return spec.glyph;
  return labels[spec.labelKey];
}

export function hasUnfilledMathSlot(entry: string): boolean {
  return entry.includes(MATH_FRACTION_SLOT);
}

export interface ApplyMathKeypadOptions {
  maxLength?: number;
  decimalSeparator?: string;
}

const DEFAULT_MAX_LENGTH = 32;

/**
 * Apply one MathKeypad key press to the current entry string.
 * Normalizes `−` to ASCII `-` so downstream numeric parsers and server graders
 * receive canonical input, and manages the `□/□` fraction template cleanly.
 */
export function applyMathKeypadKey(
  current: string,
  key: MathKeypadKeyId | "del" | "-",
  options: ApplyMathKeypadOptions = {},
): string {
  const maxLength = options.maxLength ?? DEFAULT_MAX_LENGTH;
  const decimal = options.decimalSeparator && options.decimalSeparator.length === 1
    ? options.decimalSeparator
    : ".";

  if (key === "backspace" || key === "del") {
    if (!current) return "";
    if (current === `${MATH_FRACTION_SLOT}/${MATH_FRACTION_SLOT}`) return "";
    if (current.endsWith(`/${MATH_FRACTION_SLOT}`)) {
      return current.slice(0, -2);
    }
    if (current.startsWith(`${MATH_FRACTION_SLOT}/`)) {
      return current.slice(2);
    }
    return current.slice(0, -1);
  }

  if (key === "fraction") {
    const trimmed = current.trim();
    if (!trimmed) {
      return maxLength >= 3 ? `${MATH_FRACTION_SLOT}/${MATH_FRACTION_SLOT}` : current;
    }
    if (trimmed.includes(MATH_FRACTION_SLOT)) {
      return current;
    }
    if (/^-?\d+$/.test(trimmed) || /^\(-?\d+\)$/.test(trimmed)) {
      if (trimmed.length + 2 <= maxLength) {
        return `${trimmed}/${MATH_FRACTION_SLOT}`;
      }
      if (trimmed.length + 1 <= maxLength) {
        return `${trimmed}/`;
      }
      return current;
    }
    if (!trimmed.includes("/") && trimmed.length + 1 <= maxLength) {
      return `${trimmed}/`;
    }
    return current;
  }

  if (key === "/") {
    if (current.endsWith(`/${MATH_FRACTION_SLOT}`) && !current.startsWith(MATH_FRACTION_SLOT)) {
      // Advance past the denominator placeholder so multi-digit denominators work cleanly.
      return current.slice(0, -1);
    }
    if (current.endsWith("/") || current.length >= maxLength) return current;
    return `${current}/`;
  }

  const token =
    key === "−" || key === "-"
      ? "-"
      : key === "."
        ? decimal
        : key;

  if (!/^[0-9\-()..,٫]$/.test(token)) {
    return current;
  }

  // If a fraction template slot is open, fill the first open slot in place.
  const slotIdx = current.indexOf(MATH_FRACTION_SLOT);
  if (slotIdx >= 0) {
    return current.slice(0, slotIdx) + token + current.slice(slotIdx + 1);
  }

  if (current.length >= maxLength) return current;
  return current + token;
}
