import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import * as Speech from "expo-speech";
import { useTranslations } from "@mobile/i18n";
import { C, RADIUS } from "@mobile/theme";

type Availability = "unknown" | "available" | "unavailable";

export function voiceAvailabilityFor(voices: ReadonlyArray<{ language: string }>, lang: string): Availability {
  if (voices.length === 0) return "unknown";
  const base = (tag: string) => tag.toLowerCase().split(/[-_]/)[0];
  return voices.some((voice) => base(voice.language) === base(lang)) ? "available" : "unavailable";
}

/** Calm line when this device has no read-aloud voice for the served lesson language (silent when the server names none). */
export function VoiceUnavailableNotice({ lang, enabled, languageName }: { lang: string | null; enabled: boolean; languageName: (locale: string) => string }) {
  const t = useTranslations("learner.lesson");
  const target = lang;
  const [availability, setAvailability] = React.useState<Availability>("unknown");
  React.useEffect(() => {
    let live = true;
    setAvailability("unknown");
    if (!target) return;
    Speech.getAvailableVoicesAsync()
      .then((voices) => { if (live) setAvailability(voiceAvailabilityFor(voices, target!)); })
      .catch(() => { if (live) setAvailability("unknown"); });
    return () => { live = false; };
  }, [target]);
  if (!enabled || !target || availability !== "unavailable") return null;
  return (
    <View style={s.notice} accessibilityRole="text" accessibilityLiveRegion="polite" testID="lesson-voice-unavailable">
      <Text style={s.text}>{t("voiceUnavailable", { language: languageName(target) })}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  notice: { backgroundColor: C.stateDegradedBg, borderWidth: 1.5, borderColor: C.stateDegradedFg, borderRadius: RADIUS.md, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 10 },
  text: { fontSize: 12.5, fontWeight: "700", color: C.stateDegradedFg },
});
