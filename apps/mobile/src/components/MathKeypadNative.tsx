import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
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
} from "@aivo/learner-ui/math-keypad";
import { Text } from "./ApprovedType";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface MathKeypadNativeProps {
  /** Invoked when a keypad key is pressed or activated via switch scanning. */
  onKey: (key: MathKeypadKeyId) => void;
  /** Disables every key and removes keys from the switch-scan cycle. */
  disabled?: boolean;
  /** Target-size floor: `"learner"` (>= 64 pt; 72 pt in `prek2`) or `"adult"` (>= 44 pt). */
  audience?: MathKeypadAudience;
  /** Optional age register; raises learner target floor to 72 pt in `prek2`. */
  register?: MathKeypadRegister;
  /** Optional decimal glyph displayed on the decimal key (default `"."`). */
  decimalGlyph?: string;
  /** Optional parser capability filter to omit keys the surface refuses (M7). */
  capabilities?: MathKeypadCapabilities;
  /** Optional label overrides (defaults to translated `learner.lesson.stage.mathKeypad` keys). */
  labels?: Partial<MathKeypadLabels>;
  /** Optional prefix for per-key `testID` (e.g. `"canvas-key"` -> `"canvas-key-1"`). */
  testIdPrefix?: string;
  /** Optional `testID` on the keypad container (default `"math-keypad-native"`). */
  testID?: string;
}

function FractionTemplateGlyphNative() {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.fractionIcon}>
      <View style={styles.fractionSlot} />
      <View style={styles.fractionBar} />
      <View style={styles.fractionSlot} />
    </View>
  );
}

/**
 * Shared accessible native MathKeypad (AG2-2 / MI-08).
 *
 * Mirrors `@aivo/learner-ui`'s `MathKeypad` using the exact same shared
 * `MATH_KEYPAD_KEYS` layout, switch-scan order, and target-size floor:
 * >= 64 pt for learners (72 pt in `prek2`) and >= 44 pt for adults.
 */
export function MathKeypadNative({
  onKey,
  disabled = false,
  audience = "learner",
  register,
  decimalGlyph = ".",
  capabilities,
  labels: labelOverrides,
  testIdPrefix = "math-keypad",
  testID = "math-keypad-native",
}: MathKeypadNativeProps) {
  const t = useTranslations("learner.lesson.stage.mathKeypad");
  const safeT = React.useCallback(
    (key: keyof MathKeypadLabels): string => {
      try {
        const value = t(key);
        return typeof value === "string" && value.length > 0
          ? value
          : DEFAULT_MATH_KEYPAD_LABELS[key];
      } catch {
        return DEFAULT_MATH_KEYPAD_LABELS[key];
      }
    },
    [t],
  );

  const labels: MathKeypadLabels = React.useMemo(
    () => ({
      keypadLabel: labelOverrides?.keypadLabel ?? safeT("keypadLabel"),
      divide: labelOverrides?.divide ?? safeT("divide"),
      decimal: labelOverrides?.decimal ?? safeT("decimal"),
      minus: labelOverrides?.minus ?? safeT("minus"),
      openParen: labelOverrides?.openParen ?? safeT("openParen"),
      closeParen: labelOverrides?.closeParen ?? safeT("closeParen"),
      fraction: labelOverrides?.fraction ?? safeT("fraction"),
      fractionLabel: labelOverrides?.fractionLabel ?? safeT("fractionLabel"),
      backspace: labelOverrides?.backspace ?? safeT("backspace"),
    }),
    [labelOverrides, safeT],
  );

  const minTarget = mathKeypadTargetPx(audience, register);
  const gridKeys = React.useMemo(
    () => getMathKeypadGridKeys(capabilities),
    [capabilities],
  );
  const columns = mathKeypadColumns(gridKeys);
  const rows = React.useMemo<readonly (readonly MathKeypadKeySpec[])[]>(() => {
    const out: MathKeypadKeySpec[][] = [];
    for (let i = 0; i < gridKeys.length; i += columns) {
      out.push(gridKeys.slice(i, i + columns));
    }
    return out;
  }, [gridKeys, columns]);

  const backspaceLabel = resolveMathKeypadLabel(MATH_KEYPAD_BACKSPACE_KEY, labels);

  return (
    <View
      testID={testID}
      accessibilityLabel={labels.keypadLabel}
      style={styles.root}
    >
      {rows.map((row, rowIdx) => (
        <View key={rowIdx} style={styles.row}>
          {row.map((spec) => {
            const keyLabel = resolveMathKeypadLabel(spec, labels);
            const displayText =
              spec.id === "."
                ? decimalGlyph
                : spec.id === "fraction"
                  ? labels.fraction
                  : spec.glyph;
            const isOp = spec.kind !== "digit";
            const press = () => onKey(spec.id);
            return (
              <ScanTarget
                key={spec.id}
                label={keyLabel}
                enabled={!disabled}
                onActivate={press}
                radius={RADIUS.md}
                style={styles.cell}
              >
                <Pressable
                  testID={`${testIdPrefix}-${spec.actionIdSuffix}`}
                  disabled={disabled}
                  onPress={press}
                  accessibilityRole="button"
                  accessibilityLabel={keyLabel}
                  accessibilityState={{ disabled }}
                  style={({ pressed }) => [
                    styles.key,
                    isOp && styles.opKey,
                    { minHeight: minTarget, minWidth: minTarget },
                    pressed && !disabled && styles.keyPressed,
                    disabled && styles.keyDisabled,
                  ]}
                >
                  {spec.kind === "template" ? (
                    <View style={styles.templateContent}>
                      <FractionTemplateGlyphNative />
                      <Text style={styles.templateLabel} numberOfLines={1}>
                        {displayText}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.keyText}>{displayText}</Text>
                  )}
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      ))}
      <ScanTarget
        label={backspaceLabel}
        enabled={!disabled}
        onActivate={() => onKey("backspace")}
        radius={RADIUS.md}
        style={styles.backspaceWrap}
      >
        <Pressable
          testID={`${testIdPrefix}-${MATH_KEYPAD_BACKSPACE_KEY.actionIdSuffix}`}
          disabled={disabled}
          onPress={() => onKey("backspace")}
          accessibilityRole="button"
          accessibilityLabel={backspaceLabel}
          accessibilityState={{ disabled }}
          style={({ pressed }) => [
            styles.key,
            styles.opKey,
            styles.backspaceKey,
            { minHeight: minTarget, minWidth: minTarget },
            pressed && !disabled && styles.keyPressed,
            disabled && styles.keyDisabled,
          ]}
        >
          <Text style={styles.backspaceText}>{`⌫ ${labels.backspace}`}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: "100%",
    gap: 8,
    // Keep mathematical key order LTR even in RTL locales (matches web MathKeypad).
    direction: "ltr",
  },
  row: {
    flexDirection: "row",
    gap: 8,
  },
  cell: {
    flex: 1,
  },
  key: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  opKey: {
    backgroundColor: C.primaryWash,
  },
  keyPressed: {
    borderColor: C.primary,
    backgroundColor: C.primaryWash8,
  },
  keyDisabled: {
    opacity: 0.5,
  },
  keyText: {
    fontFamily: FONT.heading,
    fontWeight: "700",
    fontSize: 22,
    color: C.ink,
    fontVariant: ["tabular-nums"],
  },
  templateContent: {
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  templateLabel: {
    fontFamily: FONT.headingMd,
    fontWeight: "700",
    fontSize: 12,
    color: C.ink,
  },
  fractionIcon: {
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    width: 22,
    height: 22,
  },
  fractionSlot: {
    width: 8,
    height: 7,
    borderWidth: 1.5,
    borderColor: C.ink,
    borderRadius: 2,
  },
  fractionBar: {
    width: 16,
    height: 2,
    backgroundColor: C.ink,
    borderRadius: 1,
  },
  backspaceWrap: {
    width: "100%",
  },
  backspaceKey: {
    width: "100%",
  },
  backspaceText: {
    fontFamily: FONT.headingMd,
    fontWeight: "700",
    fontSize: 17,
    color: C.ink,
  },
});
