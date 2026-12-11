import { ACCESS, access } from "@mobile/components/auth/accessStyles";
import * as React from "react";
import { AccessibilityInfo, View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { C, FONT, SPACE, shadow } from "@mobile/theme";
import { validDevicePin } from "@mobile/accountEntry";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

/**
 * Masked hardware input, progress dots and number pad. Calls onComplete when `length` digits are
 * entered (or on Done in variable mode). The pad always clears once the
 * callback settles, so a refused PIN can be typed again; a callback that
 * resolves to `false` marks a refusal until the next entry and announces it.
 */
export function PinPad({ length = 4, variable = false, onComplete }: { length?: number; variable?: boolean; onComplete?: (pin: string) => void | boolean | Promise<void | boolean> }) {
  const t = useTranslations("mobile.components.pinPad");
  const [pin, setPin] = React.useState("");
  const entry = useTranslations("mobile.accountEntry");
  const [submitting, setSubmitting] = React.useState(false);
  const [refused, setRefused] = React.useState(false);
  const [shown, setShown] = React.useState(false);
  const [focused, setFocused] = React.useState<string | null>(null);
  const focus = (key: string) => ({
    onFocus: () => setFocused(key),
    onBlur: () => setFocused(null),
  });
  const pending = React.useRef(false);
  const live = React.useRef(true);
  React.useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const max = variable ? 6 : length;
  const submit = async (value: string) => {
    if (pending.current) return;
    pending.current = true; setSubmitting(true); setRefused(false); setShown(false);
    let result: void | boolean = undefined;
    try { result = await onComplete?.(value); } catch { result = false; } finally {
      pending.current = false;
      if (live.current) { setPin(""); setSubmitting(false); }
    }
    if (result === false && live.current) {
      setRefused(true);
      AccessibilityInfo.announceForAccessibility?.(t("refused"));
    }
  };
  const done = async () => {
    if (pending.current || !validDevicePin(pin)) return;
    await submit(pin);
  };
  const edit = (raw: string) => {
    if (pending.current) return;
    const next = raw.replace(/[^0-9]/g, "").slice(0, max);
    if (next === pin) return;
    setPin(next);
    if (refused) setRefused(false);
    if (!variable && next.length === length) {
      pending.current = true;
      setTimeout(() => { pending.current = false; if (live.current) void submit(next); }, 180);
    }
  };
  const press = (digit: string) => edit(pin + digit);
  const back = () => edit(pin.slice(0, -1));

  return (
    <View style={s.wrap}>
      <View style={s.inputRow}>
        <TextInput
          value={pin}
          onChangeText={edit}
          onSubmitEditing={() => { if (variable) void done(); }}
          onFocus={() => setFocused("field")}
          onBlur={() => { setFocused(null); setShown(false); }}
          editable={!submitting}
          autoComplete="off"
          autoCorrect={false}
          showSoftInputOnFocus={false}
          secureTextEntry={!shown}
          keyboardType="number-pad"
          accessibilityLabel={entry("learnerPin")}
          accessibilityValue={{ text: `${pin.length} / ${max}` }}
          style={[s.field, focused === "field" && access.focus]}
        />
        <Pressable {...focus("reveal")} accessibilityRole="button" disabled={submitting}
          accessibilityLabel={entry(shown ? "hidePin" : "showPin")}
          onPress={() => setShown(v => !v)} style={[s.toggle, focused === "reveal" && access.focus]}>
          <Text style={s.toggleText}>{entry(shown ? "hidePin" : "showPin")}</Text>
        </Pressable>
      </View>
      <View style={s.dots} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${pin.length} / ${max}`}>
        {Array.from({ length: max }).map((_, i) => (
          <View key={i} testID={refused ? "auth-pin-dot-refused" : undefined} style={[s.dot, i < pin.length && s.dotFilled, refused && s.dotRefused]} />
        ))}
      </View>
      <View style={s.pad}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Pressable key={d} onPress={() => press(d)} accessibilityRole="button" accessibilityLabel={d} testID={`auth-pin-key-${d}`} {...focus(d)} disabled={submitting} style={[s.key, focused === d && access.focus]}>
            <Text style={s.keyText}>{d}</Text>
          </Pressable>
        ))}
        <View style={s.spacer} />
        <Pressable onPress={() => press("0")} accessibilityRole="button" accessibilityLabel="0" testID="auth-pin-key-0" {...focus("0")} disabled={submitting} style={[s.key, focused === "0" && access.focus]}><Text style={s.keyText}>0</Text></Pressable>
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={t("delete")} testID="auth-pin-backspace" {...focus("delete")} disabled={submitting} style={[s.key, s.keyMuted, focused === "delete" && access.focus]}>
          <Icon name="backspace" size={22} color={C.slateMuted} />
        </Pressable>
      </View>
      {variable && <Pressable {...focus("done")} style={[s.done, focused === "done" && access.focus]} disabled={!validDevicePin(pin) || submitting} onPress={() => void done()}
        accessibilityRole="button" accessibilityState={{ disabled: !validDevicePin(pin) || submitting, busy: submitting }} testID="auth-pin-done">
        <Text style={s.doneText}>{entry("done")}</Text></Pressable>}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { width: "100%", maxWidth: 300, alignItems: "center", alignSelf: "center", gap: SPACE.sm },
  inputRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, width: "100%" },
  field: { ...access.field, flex: 1, minWidth: 0, width: 0, minHeight: ACCESS.learnerTarget, textAlign: "center", writingDirection: "ltr",
    borderWidth: 2, borderColor: C.strokeStrong, fontSize: 22, fontFamily: FONT.bodyBold },
  toggle: { minHeight: ACCESS.learnerTarget, minWidth: ACCESS.learnerTarget, maxWidth: "45%", justifyContent: "center",
    borderRadius: ACCESS.buttonRadius, backgroundColor: ACCESS.tint, paddingHorizontal: SPACE.xs },
  toggleText: { textAlign: "center", fontFamily: FONT.bodyBold, color: ACCESS.accent, fontSize: 16 },
  done: { width: "100%", minHeight: ACCESS.learnerTarget, paddingHorizontal: SPACE.lg, justifyContent: "center",
    backgroundColor: ACCESS.accent, borderRadius: ACCESS.buttonRadius },
  doneText: { color: ACCESS.surface, fontFamily: FONT.bodyBold, fontSize: 18, textAlign: "center" },
  dots: { flexDirection: "row", direction: "ltr", gap: SPACE.sm },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: ACCESS.muted, backgroundColor: ACCESS.surface },
  dotFilled: { backgroundColor: ACCESS.accent, borderColor: ACCESS.accent },
  dotRefused: { borderColor: C.warnInk, backgroundColor: C.warnWash },
  pad: { direction: "ltr", width: "100%", maxWidth: 256, flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, justifyContent: "center" },
  spacer: { width: "29%", minWidth: ACCESS.learnerTarget },
  key: { width: "29%", minWidth: ACCESS.learnerTarget, minHeight: ACCESS.learnerTarget, borderRadius: ACCESS.buttonRadius,
    backgroundColor: ACCESS.surface, borderWidth: 1, borderColor: ACCESS.line, alignItems: "center", justifyContent: "center", ...shadow(2) },
  keyMuted: { backgroundColor: ACCESS.tint },
  keyText: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: ACCESS.ink },
});
