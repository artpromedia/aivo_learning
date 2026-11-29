import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { LITERACY_MESSAGE_KEYS as K } from "@/lib/literacy/literacy-language";

/**
 * E2E-13: say which language literacy lessons use. Same rule, keys and
 * messages as the web notes (apps/web LiteracyLanguageNote): literacy is
 * option A, so reading, writing and speech lessons are taught in English and
 * menus, buttons and messages follow the person's language settings. Callers
 * decide when to show it with `showsLiteracyLanguageInSettings` /
 * `showsLiteracyLanguageInLesson`.
 */
export function LiteracyLanguageSettingsNote() {
  const t = useTranslations("language.literacy");
  const language = t(K.languageName);
  return (
    <View style={s.settings} testID="literacy-language-note" accessibilityRole="text">
      <Text style={s.title} accessibilityRole="header">
        {t(K.title)}
      </Text>
      <Text style={s.body}>
        {t(K.statement, { language })} {t(K.settingsDetail)}
      </Text>
    </View>
  );
}

/** In a literacy lesson: the lesson is in English; the learner's menus are not. */
export function LiteracyLanguageLessonNote({ yourLanguage }: { yourLanguage: string }) {
  const t = useTranslations("language.literacy");
  const language = t(K.languageName);
  return (
    <View style={s.lesson} accessibilityRole="text" accessibilityLiveRegion="polite" testID="lesson-literacy-language">
      <Text style={s.lessonText}>
        {t(K.statement, { language })} {t(K.lessonDetail, { yourLanguage })}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  settings: { marginTop: 16, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 14 },
  title: { fontWeight: "800", fontSize: 14, color: C.ink },
  body: { fontSize: 12.2, color: C.muted, marginTop: 2, lineHeight: 16 },
  lesson: {
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  lessonText: { fontSize: 13.5, fontWeight: "700", color: C.ink, lineHeight: 19 },
});
