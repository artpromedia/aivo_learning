import * as React from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";

/**
 * One-time-code entry (design contract §4 `OtpInput`, §6 a11y).
 *
 * ONE real input, never N tab stops: a hidden TextInput owns the value, focus
 * and OS autofill (`textContentType="oneTimeCode"` on iOS, `autoComplete`
 * "sms-otp" on Android), while the visual cells are decorative and hidden
 * from assistive tech. Paste and keyboard-suggestion fills land in the single
 * input and are digit-filtered, so "123 456" pastes as "123456".
 *
 * `onComplete` fires exactly once per distinct full value — a re-render with
 * the same completed value must not re-submit a code the server already saw.
 */
export function OtpInput({
  length = 6,
  value,
  onChange,
  onComplete,
  disabled = false,
  error = false,
  accessibilityLabel,
  autoFocus = true,
  testID = "otp-input",
}: {
  length?: number;
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  disabled?: boolean;
  error?: boolean;
  /** e.g. the localized "6-digit adult verification code" (§6). */
  accessibilityLabel: string;
  autoFocus?: boolean;
  /** Per-surface E2E id on the ONE real input; the old literal stays the
   *  default so existing selectors keep working. */
  testID?: string;
}) {
  const inputRef = React.useRef<TextInput>(null);
  const lastCompleted = React.useRef<string | null>(null);

  const handleChange = (raw: string) => {
    if (disabled) return;
    const digits = raw.replace(/[^0-9]/g, "").slice(0, length);
    onChange(digits);
    if (digits.length === length) {
      if (lastCompleted.current !== digits) {
        lastCompleted.current = digits;
        onComplete?.(digits);
      }
    } else {
      lastCompleted.current = null;
    }
  };

  return (
    // The testID lives on the CONTAINER, not on the real input: that input is
    // deliberately 1x1 and fully transparent (it owns the value while the
    // cells are a visual echo), so an automation tap on it finds nothing —
    // run #82's clerk-adult-signin died exactly there, "Element not found:
    // auth-clerk-code-input", after reaching the code screen. The cells row
    // below hides itself from the accessibility tree (screen readers must see
    // ONE input, not six), so the container is the only node that is both
    // visible and addressable. Tapping it focuses the real input.
    <View testID={testID}>
      <Pressable
        onPress={() => inputRef.current?.focus()}
        style={s.row}
        // The cells are a visual echo of the ONE real input — never their own
        // focus targets (§6: "never 6 tab stops").
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {Array.from({ length }).map((_, i) => (
          <View
            key={i}
            style={[
              s.cell,
              value.length === i && !disabled && s.cellActive,
              error && s.cellError,
            ]}
          >
            <Text style={s.cellText}>{value[i] ?? ""}</Text>
          </View>
        ))}
      </Pressable>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChange}
        keyboardType="number-pad"
        // A paste can arrive with separators; the filter trims it, so allow
        // headroom beyond `length` before filtering.
        maxLength={length + 4}
        autoFocus={autoFocus}
        editable={!disabled}
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
        autoCorrect={false}
        style={s.hidden}
        accessibilityLabel={accessibilityLabel}
        testID={`${testID}-field`}
      />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", gap: 9, justifyContent: "center", marginBottom: 6 },
  cell: {
    width: 46,
    height: 56,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: C.slateBorder,
    backgroundColor: C.slateSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  cellActive: { borderColor: C.primary, backgroundColor: C.card },
  cellError: { borderColor: C.dangerInk },
  cellText: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
});
