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

export interface MathKeypadCapabilities {
  /** Allow `/` and `fraction` template keys (default `true`). */
  fractions?: boolean;
  /** Allow `(` and `)` keys (default `true`). */
  parentheses?: boolean;
  /** Allow `.` decimal key (default `true`). */
  decimals?: boolean;
  /** Allow `−` negative key (default `true`). */
  negatives?: boolean;
}

const DECIMAL_3COL_ORDER: readonly MathKeypadKeyId[] = [
  "1", "2", "3",
  "4", "5", "6",
  "7", "8", "9",
  "−", "0", ".",
];

/**
 * Filter the canonical keypad grid to keys accepted by the host surface's parser (M7).
 * When no restrictions are supplied, returns the exact 16-key canonical 4×4 grid.
 * When fractions and parentheses are omitted, returns a compact 3-column decimal/integer
 * layout in row-major switch-scan order.
 */
export function getMathKeypadGridKeys(
  capabilities?: MathKeypadCapabilities,
): readonly MathKeypadKeySpec[] {
  const allowFractions = capabilities?.fractions !== false;
  const allowParens = capabilities?.parentheses !== false;
  const allowDecimals = capabilities?.decimals !== false;
  const allowNegatives = capabilities?.negatives !== false;

  if (allowFractions && allowParens && allowDecimals && allowNegatives) {
    return MATH_KEYPAD_GRID_KEYS;
  }

  const allowed = (id: MathKeypadKeyId): boolean => {
    if (!allowFractions && (id === "/" || id === "fraction")) return false;
    if (!allowParens && (id === "(" || id === ")")) return false;
    if (!allowDecimals && id === ".") return false;
    if (!allowNegatives && id === "−") return false;
    return true;
  };

  const byId = new Map(MATH_KEYPAD_GRID_KEYS.map((spec) => [spec.id, spec] as const));
  const sourceOrder =
    !allowFractions && !allowParens
      ? DECIMAL_3COL_ORDER.map((id) => byId.get(id)!).filter(Boolean)
      : MATH_KEYPAD_GRID_KEYS;

  return sourceOrder
    .filter((spec) => allowed(spec.id))
    .map((spec, idx) => ({ ...spec, scanOrder: idx }));
}

export function mathKeypadColumns(gridKeys: readonly MathKeypadKeySpec[]): number {
  return gridKeys.length <= 12 ? 3 : 4;
}

export function hasUnfilledMathSlot(entry: string): boolean {
  const trimmed = entry.trim();
  if (!trimmed) return false;
  if (trimmed.includes(MATH_FRACTION_SLOT)) return true;
  if (trimmed.includes("/")) {
    const slash = trimmed.indexOf("/");
    if (slash !== trimmed.lastIndexOf("/")) return true;
    const left = trimmed.slice(0, slash);
    const right = trimmed.slice(slash + 1);
    if (!/\d/.test(left) || !/\d/.test(right)) return true;
  }
  return false;
}

export interface ApplyMathKeypadOptions {
  maxLength?: number;
  decimalSeparator?: string;
}

const DEFAULT_MAX_LENGTH = 32;

/**
 * Apply one MathKeypad key press to the current entry string.
 * Normalizes `−` to ASCII `-` so downstream numeric parsers and server graders
 * receive canonical input, and keeps the caret in the numerator after pressing
 * the fraction key until `/` (or a second `fraction` press) advances to the
 * denominator (S10, matching `design/samples/2026-12-clean/math.js`).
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

  const openDenominatorSuffix = `/${MATH_FRACTION_SLOT}`;

  if (key === "backspace" || key === "del") {
    if (!current) return "";
    if (current === `${MATH_FRACTION_SLOT}${openDenominatorSuffix}`) return "";
    if (current.endsWith(openDenominatorSuffix)) {
      const numerator = current.slice(0, -openDenominatorSuffix.length);
      if (numerator.length <= 1) {
        return `${MATH_FRACTION_SLOT}${openDenominatorSuffix}`;
      }
      return `${numerator.slice(0, -1)}${openDenominatorSuffix}`;
    }
    if (current.startsWith(`${MATH_FRACTION_SLOT}/`)) {
      return current.slice(2);
    }
    return current.slice(0, -1);
  }

  if (key === "fraction") {
    const trimmed = current.trim();
    if (!trimmed) {
      return maxLength >= 3 ? `${MATH_FRACTION_SLOT}${openDenominatorSuffix}` : current;
    }
    if (trimmed.endsWith(openDenominatorSuffix) && !trimmed.startsWith(MATH_FRACTION_SLOT)) {
      const numerator = trimmed.slice(0, -openDenominatorSuffix.length);
      if (/\d/.test(numerator)) {
        return `${numerator}/`;
      }
      return current;
    }
    if (trimmed.includes(MATH_FRACTION_SLOT)) {
      return current;
    }
    if (!trimmed.includes("/") && /\d/.test(trimmed) && trimmed.length + 1 <= maxLength) {
      return `${trimmed}/`;
    }
    return current;
  }

  if (key === "/") {
    if (current.startsWith(`${MATH_FRACTION_SLOT}/`)) {
      return current;
    }
    if (current.endsWith(openDenominatorSuffix)) {
      const numerator = current.slice(0, -openDenominatorSuffix.length);
      if (!/\d/.test(numerator)) {
        return current;
      }
      return `${numerator}/`;
    }
    if (current.includes("/") || !/\d/.test(current) || current.length >= maxLength) return current;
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

  // While the numerator slot is still empty ("□/□"), fill the numerator first
  // and keep the denominator placeholder ("/□") until "/" advances to it.
  if (current.startsWith(`${MATH_FRACTION_SLOT}/`)) {
    return token + current.slice(1);
  }

  // While the denominator placeholder is still waiting ("12/□"), keep appending
  // characters to the numerator so multi-digit / negative numerators stay intact.
  if (current.endsWith(openDenominatorSuffix)) {
    if (current.length + token.length > maxLength) return current;
    const numerator = current.slice(0, -openDenominatorSuffix.length);
    return `${numerator}${token}${openDenominatorSuffix}`;
  }

  if (current.length >= maxLength) return current;
  return current + token;
}
