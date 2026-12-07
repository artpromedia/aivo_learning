import * as React from "react";
import { AccessibilityInfo, View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { validDevicePin } from "@mobile/accountEntry";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

/**
 * 4-dot indicator + number pad. Calls onComplete when `length` digits are
 * entered (or on Done in variable mode). The pad always clears once the
 * callback settles, so a refused PIN can be typed again; a callback that
 * resolves to `false` marks a refusal (the dots flash and it is announced).
 */
export function PinPad({ length = 4, variable = false, onComplete }: { length?: number; variable?: boolean; onComplete?: (pin: string) => void | boolean | Promise<void | boolean> }) {
  const t = useTranslations("mobile.components.pinPad");
  const [pin, setPin] = React.useState("");
  const entry = useTranslations("mobile.accountEntry");
  const [submitting, setSubmitting] = React.useState(false);
  const [refused, setRefused] = React.useState(false);
  const pending = React.useRef(false);
  const live = React.useRef(true);
  React.useEffect(() => () => { live.current = false; }, []);
  const max = variable ? 6 : length;
  const submit = async (value: string) => {
    if (pending.current) return;
    pending.current = true; setSubmitting(true); setRefused(false);
    let result: void | boolean = undefined;
    try { result = await onComplete?.(value); } catch { result = false; } finally {
      pending.current = false;
      if (live.current) { setPin(""); setSubmitting(false); }
    }
    if (result === false && live.current) {
      setRefused(true);
      AccessibilityInfo.announceForAccessibility?.(t("refused"));
      setTimeout(() => { if (live.current) setRefused(false); }, 900);
    }
  };
  const done = async () => {
    if (pending.current || !validDevicePin(pin)) return;
    await submit(pin);
  };
  const press = (d: string) => {
    if (pending.current || pin.length >= max) return;
    const next = pin + d;
    setPin(next);
    if (refused) setRefused(false);
    if (!variable && next.length === length) {
      pending.current = true;
      setTimeout(() => { pending.current = false; void submit(next); }, 180);
    }
  };
  const back = () => setPin((p) => p.slice(0, -1));

  return (
    <View style={{ alignItems: "center" }}>
      {/* Decorative progress dots: hidden as individual elements, announced as
          one locale-neutral "entered / total" count on the container. */}
      <View style={s.dots} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${pin.length} / ${max}`}>
        {Array.from({ length: max }).map((_, i) => (
          <View key={i} testID={refused ? "auth-pin-dot-refused" : undefined} style={[s.dot, i < pin.length && s.dotFilled, refused && s.dotRefused]} />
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
          <Icon name="backspace" size={22} color={C.slateMuted} />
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
  dotRefused: { borderColor: C.dangerBorder, backgroundColor: C.dangerWash },
  pad: { width: 252, flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  key: { width: 72, height: 72, borderRadius: RADIUS.lg, backgroundColor: C.card, alignItems: "center", justifyContent: "center", ...shadow(3) },
  keyMuted: { backgroundColor: C.slateBorderSoft },
  keyText: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
});
