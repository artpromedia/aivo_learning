import * as React from "react";
import { View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

/**
 * Native mirror of web `components/consent/AiUseDisclosure`: the AI-use
 * disclosure every enrollment consent shows above its agreement line, and the
 * one-time third-party-AI question repeats (product owner decision
 * 2026-12-03). Same `parent.aiConsent.disclosure` copy, same order; the text
 * version is AI_DISCLOSURE_TEXT_VERSION, recorded in each grant's evidenceRef.
 */
const LINES = ["lessons", "sources", "provider", "permission"] as const;

export function AiUseDisclosureNative({
  style,
  textStyle,
  testID = "ai-use-disclosure",
}: {
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
}) {
  const t = useTranslations("parent.aiConsent.disclosure");
  return (
    <View style={[{ gap: 6 }, style]} testID={testID}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.adultExtraBold, fontSize: 13, color: C.ink }}>
        {t("heading")}
      </Text>
      {LINES.map((line) => (
        <View key={line} style={{ flexDirection: "row", gap: 8 }}>
          <View
            importantForAccessibility="no"
            accessibilityElementsHidden
            style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: C.ink2, marginTop: 7 }}
          />
          <Text style={[{ flex: 1, fontSize: 12.5, lineHeight: 19, color: C.ink2, fontWeight: "600" }, textStyle]}>
            {t(line)}
          </Text>
        </View>
      ))}
    </View>
  );
}
