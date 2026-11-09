import * as React from "react";
import { Image, type StyleProp, type ImageStyle } from "react-native";
import { useResponsive } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

// The real brand asset (shared with web via the @assets alias — identical to
// apps/mobile/assets/aivo-logo-purple.png). Bundled locally by Metro: the
// wordmark never depends on the network.
const AIVO_WORDMARK = require("@assets/aivo-logo-purple.png");

/**
 * The AIVO wordmark, as an image — the one way any screen renders the brand.
 *
 * Headers must never reconstruct the brand with <Text>AIVO Learning</Text>:
 * typed text is not the wordmark, and it is exactly what shipped to the iPad
 * onboarding as plain purple text. Sized for phones by default and scaled up
 * on tablets (useResponsive breakpoint), letterboxed inside its frame via
 * resizeMode="contain" so the PNG's own aspect ratio is preserved.
 */
export function AivoWordmark({
  testID = "aivo-wordmark",
  style,
}: {
  testID?: string;
  style?: StyleProp<ImageStyle>;
}) {
  const { tablet } = useResponsive();
  const t = useTranslations("brand");
  return (
    <Image
      source={AIVO_WORDMARK}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel={t("logoAlt")}
      testID={testID}
      style={[tablet ? s.tablet : s.phone, style]}
    />
  );
}

const s = {
  phone: { width: 112, height: 28 },
  tablet: { width: 132, height: 32 },
} as const;
