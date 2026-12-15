"use client";

import * as React from "react";
import {
  DEFAULT_MATH_KEYPAD_LABELS,
  getMathKeypadGridKeys,
  MATH_KEYPAD_BACKSPACE_KEY,
  mathKeypadColumns,
  mathKeypadTargetPx,
  resolveMathKeypadLabel,
  type MathKeypadAudience,
  type MathKeypadCapabilities,
  type MathKeypadKeyId,
  type MathKeypadKeySpec,
  type MathKeypadLabels,
  type MathKeypadRegister,
} from "./mathKeypadModel.js";
import { BORDER, FG1, SURFACE, SURFACE_QUIET } from "./internal/styles.js";
import { useScanTarget, type RegisterScanTarget } from "./scanTarget.js";

export interface MathKeypadProps {
  /** Invoked when a keypad key is pressed (or activated via switch scan). */
  onKey: (key: MathKeypadKeyId) => void;
  /** Disables every key and removes keys from the switch-scan cycle. */
  disabled?: boolean;
  /** Target-size floor: `"learner"` (>= 64 px; 72 px in `prek2`) or `"adult"` (>= 44 px). */
  audience?: MathKeypadAudience;
  /** Optional age register; raises learner target floor to 72 px in `prek2`. */
  register?: MathKeypadRegister;
  /** Optional parent CSS transform scale (< 1) so keys counter-scale above the floor. */
  stageScale?: number;
  /** Optional decimal glyph displayed on the decimal key (default `"."`). */
  decimalGlyph?: string;
  /** Optional parser capability filter to omit keys the surface refuses (M7). */
  capabilities?: MathKeypadCapabilities;
  /** Optional i18n labels (defaults to English). */
  labels?: Partial<MathKeypadLabels>;
  /** Optional switch-scan target registrar (@aivo/learner-ui seam). */
  registerScanTarget?: RegisterScanTarget;
  /** Prefix for switch-scan target ids (default `"math-keypad"`). */
  scanIdPrefix?: string;
  /** Optional prefix for `data-action-id` attributes (e.g. `"canvas-key"`). */
  actionIdPrefix?: string;
  /** Optional `data-testid` on the keypad root container. */
  testId?: string;
  className?: string;
}

function FractionTemplateGlyph() {
  return (
    <span
      aria-hidden="true"
      dir="ltr"
      style={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        width: 22,
        height: 24,
      }}
    >
      <span
        style={{
          width: 9,
          height: 8,
          border: "2px solid currentColor",
          borderRadius: 2,
          boxSizing: "border-box",
        }}
      />
      <span
        style={{
          width: 18,
          height: 2,
          background: "currentColor",
          borderRadius: 1,
        }}
      />
      <span
        style={{
          width: 9,
          height: 8,
          border: "2px solid currentColor",
          borderRadius: 2,
          boxSizing: "border-box",
        }}
      />
    </span>
  );
}

interface MathKeypadButtonProps {
  spec: MathKeypadKeySpec;
  label: string;
  displayText: string;
  minPx: number;
  disabled: boolean;
  isFullRow?: boolean;
  actionIdPrefix?: string;
  scanIdPrefix: string;
  registerScanTarget?: RegisterScanTarget;
  onPress: () => void;
}

function MathKeypadButton({
  spec,
  label,
  displayText,
  minPx,
  disabled,
  isFullRow = false,
  actionIdPrefix,
  scanIdPrefix,
  registerScanTarget,
  onPress,
}: MathKeypadButtonProps) {
  const scanRef = useScanTarget(
    registerScanTarget,
    {
      id: `${scanIdPrefix}-${spec.actionIdSuffix}`,
      label,
      activate: onPress,
    },
    !disabled,
  );

  const isOp = spec.kind === "operator" || spec.kind === "template" || spec.kind === "action";

  return (
    <button
      ref={scanRef}
      type="button"
      dir="ltr"
      disabled={disabled}
      data-key={spec.id}
      data-scan-order={spec.scanOrder}
      data-action-id={actionIdPrefix ? `${actionIdPrefix}-${spec.actionIdSuffix}` : undefined}
      aria-label={label}
      onClick={onPress}
      style={{
        minHeight: minPx,
        minWidth: isFullRow ? minPx : minPx,
        width: isFullRow ? "100%" : undefined,
        gridColumn: isFullRow ? "1 / -1" : undefined,
        display: "inline-flex",
        flexDirection: spec.kind === "template" ? "column" : "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spec.kind === "template" ? 3 : 6,
        padding: spec.kind === "template" ? "4px 4px" : "4px 6px",
        borderRadius: "var(--radius-md, 12px)",
        border: `1.5px solid ${BORDER}`,
        background: isOp
          ? SURFACE_QUIET
          : SURFACE,
        color: FG1,
        fontFamily: "var(--font-heading, inherit)",
        fontSize: spec.kind === "template" ? 13 : spec.kind === "action" ? 18 : 22,
        fontWeight: 700,
        lineHeight: 1.15,
        fontVariantNumeric: "tabular-nums",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        boxShadow: `0 2px 0 ${BORDER}`,
        boxSizing: "border-box",
      }}
    >
      {spec.kind === "template" ? (
        <>
          <FractionTemplateGlyph />
          <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.1 }}>{displayText}</span>
        </>
      ) : (
        <span>{displayText}</span>
      )}
    </button>
  );
}

/**
 * Shared accessible MathKeypad for web learner & adult surfaces (AG2-2 / MI-08).
 *
 * - Provides 0-9, `/`, `.`, `−`, `(`, `)`, a fraction template (`□/□`), and backspace.
 * - Enforces >= 64 px targets for learner registers (`72 px` in `prek2`) and >= 44 px
 *   for adults, counter-scaling automatically when rendered inside a scaled stage.
 * - Preserves LTR mathematical key order in RTL locales.
 * - Registers every key in deterministic row-major switch-scan order.
 */
export function MathKeypad({
  onKey,
  disabled = false,
  audience = "learner",
  register,
  stageScale = 1,
  decimalGlyph = ".",
  capabilities,
  labels: labelOverrides,
  registerScanTarget,
  scanIdPrefix = "math-keypad",
  actionIdPrefix,
  testId = "math-keypad",
  className,
}: MathKeypadProps) {
  const labels: MathKeypadLabels = React.useMemo(
    () => ({ ...DEFAULT_MATH_KEYPAD_LABELS, ...labelOverrides }),
    [labelOverrides],
  );
  const gridKeys = React.useMemo(
    () => getMathKeypadGridKeys(capabilities),
    [capabilities],
  );
  const columns = mathKeypadColumns(gridKeys);
  const minPx = mathKeypadTargetPx(audience, register, stageScale);

  return (
    <div
      role="group"
      aria-label={labels.keypadLabel}
      dir="ltr"
      data-testid={testId}
      data-audience={audience}
      data-register={register ?? undefined}
      className={className}
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${columns}, minmax(${minPx}px, 1fr))`,
        gap: 8,
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      {gridKeys.map((spec) => {
        const label = resolveMathKeypadLabel(spec, labels);
        const displayText =
          spec.id === "."
            ? decimalGlyph
            : spec.id === "fraction"
              ? labels.fraction
              : spec.glyph;
        return (
          <MathKeypadButton
            key={spec.id}
            spec={spec}
            label={label}
            displayText={displayText}
            minPx={minPx}
            disabled={disabled}
            actionIdPrefix={actionIdPrefix}
            scanIdPrefix={scanIdPrefix}
            registerScanTarget={registerScanTarget}
            onPress={() => onKey(spec.id)}
          />
        );
      })}
      <MathKeypadButton
        spec={{ ...MATH_KEYPAD_BACKSPACE_KEY, scanOrder: gridKeys.length }}
        label={resolveMathKeypadLabel(MATH_KEYPAD_BACKSPACE_KEY, labels)}
        displayText={`⌫ ${labels.backspace}`}
        minPx={minPx}
        disabled={disabled}
        isFullRow
        actionIdPrefix={actionIdPrefix}
        scanIdPrefix={scanIdPrefix}
        registerScanTarget={registerScanTarget}
        onPress={() => onKey("backspace")}
      />
    </div>
  );
}
