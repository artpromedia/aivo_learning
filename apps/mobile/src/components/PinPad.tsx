import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { validDevicePin } from "@mobile/accountEntry";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

/** 4-dot indicator + number pad. Calls onComplete when `length` digits are entered. */
export function PinPad({ length = 4, variable = false, onComplete }: { length?: number; variable?: boolean; onComplete?: (pin: string) => void | Promise<void> }) {
  const t = useTranslations("mobile.components.pinPad");
  const [pin, setPin] = React.useState("");
  const entry = useTranslations("mobile.accountEntry");
  const [submitting, setSubmitting] = React.useState(false);
  const pending = React.useRef(false);
  const max = variable ? 6 : length;
  const done = async () => {
    if (pending.current || !validDevicePin(pin)) return;
    pending.current = true; setSubmitting(true);
    try { await onComplete?.(pin); } finally { setPin(""); setSubmitting(false); pending.current = false; }
  };
  const press = (d: string) => {
    if (pending.current || pin.length >= max) return;
    const next = pin + d;
    setPin(next);
    if (!variable && next.length === length) setTimeout(() => onComplete?.(next), 180);
  };
  const back = () => setPin((p) => p.slice(0, -1));

  return (
    <View style={{ alignItems: "center" }}>
      {/* Decorative progress dots: hidden as individual elements, announced as
          one locale-neutral "entered / total" count on the container. */}
      <View style={s.dots} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${pin.length} / ${max}`}>
        {Array.from({ length: max }).map((_, i) => (
          <View key={i} style={[s.dot, i < pin.length && s.dotFilled]} />
        ))}
      </View>
      <View style={s.pad}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Pressable key={d} onPress={() => press(d)} accessibilityRole="button" accessibilityLabel={d} testID={`auth-pin-key-${d}`} style={s.key}>
            <Text style={s.keyText}>{d}</Text>
          </Pressable>
        ))}
        <View style={s.key} />
        <Pressable onPress={() => press("0")} accessibilityRole="button" accessibilityLabel="0" testID="auth-pin-key-0" style={s.key}><Text style={s.keyText}>0</Text></Pressable>
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={t("delete")} testID="auth-pin-backspace" style={[s.key, s.keyMuted]}>
          <Icon name="more" size={20} color={C.slateMuted} />
        </Pressable>
      </View>
      {variable && <Pressable style={s.done} disabled={!validDevicePin(pin) || submitting} onPress={() => void done()}
        accessibilityRole="button" accessibilityState={{ disabled: !validDevicePin(pin) || submitting, busy: submitting }} testID="auth-pin-done">
        <Text style={s.doneText}>{entry("done")}</Text></Pressable>}
    </View>
  );
}

const s = StyleSheet.create({
  done: { minHeight: 48, marginTop: 12, paddingHorizontal: 24, justifyContent: "center", backgroundColor: C.actionBg, borderRadius: RADIUS.lg },
  doneText: { color: C.actionFg, fontFamily: FONT.bodyBold, fontSize: 16 },
  dots: { flexDirection: "row", gap: 14, marginBottom: 26 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: C.primaryOnDark, backgroundColor: "transparent" },
  dotFilled: { backgroundColor: C.primary, borderColor: C.primary },
  pad: { width: 252, flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  key: { width: 72, height: 72, borderRadius: RADIUS.lg, backgroundColor: C.card, alignItems: "center", justifyContent: "center", ...shadow(3) },
  keyMuted: { backgroundColor: C.slateBorderSoft },
  keyText: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
});
