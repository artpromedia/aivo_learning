import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, TARGET } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { openExternal } from "@mobile/lib/openExternal";

/**
 * Canonical published legal document URLs.
 * Matches ActivationWelcome.tsx ("https://app.aivolearning.com/privacy") and
 * docs/mobile-app/21-store-review-package.md.
 */
export const LEGAL_URLS = {
  privacy: "https://app.aivolearning.com/privacy",
  terms: "https://app.aivolearning.com/terms",
} as const;

export function LegalLinks({
  align = "center",
  testIDPrefix = "legal-link",
}: {
  align?: "left" | "center";
  testIDPrefix?: string;
}) {
  const t = useTranslations("mobile.legal");
  const open = (url: string) => {
    void openExternal(url).catch(() => {});
  };
  return (
    <View style={[s.row, align === "left" && s.rowLeft]}>
      <Pressable
        onPress={() => open(LEGAL_URLS.terms)}
        accessibilityRole="link"
        testID={`${testIDPrefix}-terms`}
        style={s.linkBtn}
      >
        <Text style={s.linkText}>{t("termsOfUse")}</Text>
      </Pressable>
      <Text style={s.sep} accessibilityElementsHidden>
        ·
      </Text>
      <Pressable
        onPress={() => open(LEGAL_URLS.privacy)}
        accessibilityRole="link"
        testID={`${testIDPrefix}-privacy`}
        style={s.linkBtn}
      >
        <Text style={s.linkText}>{t("privacyPolicy")}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  rowLeft: {
    justifyContent: "flex-start",
  },
  linkBtn: {
    minHeight: TARGET.min,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  linkText: {
    fontFamily: FONT.body,
    fontSize: 13,
    fontWeight: "600",
    color: C.primary,
    textDecorationLine: "underline",
  },
  sep: {
    color: C.muted,
    fontSize: 13,
  },
});
