import * as React from "react";
import { View, Image, ActivityIndicator, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { SafeAreaView } from "react-native-safe-area-context";
import { FONT, C, SPACE } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

const LOGO = require("@assets/aivo-logo-purple.png");

/** Brand splash (A1) in the warm system: real Aivo logo on the warm canvas and a
 *  "Preparing your learning space" status. It only ever says *preparing* — the
 *  shell decides what comes next once auth rehydration resolves — and the
 *  existing timed hand-off to sign-in is unchanged. No looping decorative
 *  motion, so reduced-motion users get the same calm surface. */
export function Splash({ onDone }: { onDone: () => void }) {
  const t = useTranslations("mobile.pages.splash");
  const tBrand = useTranslations("mobileFoundation");

  React.useEffect(() => {
    const timer = setTimeout(onDone, 1900);
    return () => clearTimeout(timer);
  }, []);

  return (
    <SafeAreaView style={s.fill} testID="auth-splash">
      <View style={s.center}>
        <Image source={LOGO} style={s.logo} accessibilityRole="image" accessibilityLabel={tBrand("brand")} />
        <View style={s.status} accessibilityRole="progressbar" accessibilityLabel={t("preparing")} accessibilityState={{ busy: true }}>
          <ActivityIndicator color={C.primary} />
          <Text style={s.title} accessibilityLiveRegion="polite">{t("preparing")}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg },
  center: { alignItems: "center", gap: SPACE.xl, padding: SPACE.xl },
  logo: { width: 168, height: 52, resizeMode: "contain" },
  status: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
  title: { fontFamily: FONT.headingMd, fontSize: 18, color: C.ink },
});
