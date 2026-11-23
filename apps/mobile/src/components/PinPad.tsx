import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

/** 4-dot indicator + number pad. Calls onComplete when `length` digits are entered. */
export function PinPad({ length = 4, onComplete }: { length?: number; onComplete?: (pin: string) => void }) {
  const t = useTranslations("mobile.components.pinPad");
  const [pin, setPin] = React.useState("");
  const press = (d: string) => {
    if (pin.length >= length) return;
    const next = pin + d;
    setPin(next);
    if (next.length === length) setTimeout(() => onComplete?.(next), 180);
  };
  const back = () => setPin((p) => p.slice(0, -1));

  return (
    <View style={{ alignItems: "center" }}>
      {/* Decorative progress dots: hidden as individual elements, announced as
          one locale-neutral "entered / total" count on the container. */}
      <View style={s.dots} importantForAccessibility="no-hide-descendants" accessibilityLabel={`${pin.length} / ${length}`}>
        {Array.from({ length }).map((_, i) => (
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
    </View>
  );
}

const s = StyleSheet.create({
  dots: { flexDirection: "row", gap: 14, marginBottom: 26 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: C.primaryOnDark, backgroundColor: "transparent" },
  dotFilled: { backgroundColor: C.primary, borderColor: C.primary },
  pad: { width: 252, flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  key: { width: 72, height: 72, borderRadius: RADIUS.lg, backgroundColor: C.card, alignItems: "center", justifyContent: "center", ...shadow(3) },
  keyMuted: { backgroundColor: C.slateBorderSoft },
  keyText: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
});
