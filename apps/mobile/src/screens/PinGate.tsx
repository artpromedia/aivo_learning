import { ACCESS, access } from "@mobile/components/auth/accessStyles";
import * as React from "react";
import { View, Pressable, Image, ScrollView, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { SafeAreaView } from "react-native-safe-area-context";
import { C, FONT, SPACE } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { accountEntryEnabled } from "@mobile/accountEntry";
import { speak } from "@mobile/speak";
import { PinPad } from "@mobile/components/PinPad";
import { MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { UnitAvatar, UnitChip, UnitNotice } from "@mobile/components/mobile-learner-auth-b";

const LOGO = require("@assets/aivo-logo-purple.png");

/** Kid-safe PIN entry. The entered code is passed to onUnlock for real verification (identity-svc);
 *  errors (wrong/locked PIN) surface via the `error` prop.
 *
 *  Identity discipline (handoff §04.4): the CALLER decides which learner this
 *  gate belongs to and passes `learnerId`; the root carries it as the record
 *  attribute so a flow can prove WHICH child's gate opened — a gate addressed
 *  to a specific learner never falls back to roster order. `pin-gate-root` /
 *  `pin-gate-title` are additive; the historical auth-pin-* ids stay. */
export function PinGate({ name, learnerId, bg: _bg, img, onUnlock, error, onExit, onAdultHelp }: { name: string; learnerId: string; bg: string; img?: number; onUnlock: (pin: string) => void | boolean | Promise<void | boolean>; error?: string; onExit: () => void; onAdultHelp?: () => void }) {
  const t = useTranslations("mobile.pages.pinGate");
  const te = useTranslations("mobile.accountEntry");
  return (
    <MobileThemeProvider tone="learner">
      <SafeAreaView edges={["left", "right", "bottom"]} style={s.wrap} testID="pin-gate-root" accessibilityValue={{ text: learnerId }}>
        <View style={s.top} testID="auth-pin-screen">
          <Pressable onPress={onExit} style={s.exit} testID="auth-pin-exit" accessibilityRole="button" accessibilityLabel={t("exitToParent")}>
            <Icon name="chevronLeft" color={C.ink} />
            <Text style={s.exitText}>{t("exitToParent")}</Text>
          </Pressable>
          <Image source={LOGO} style={s.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
        </View>
        <ScrollView contentContainerStyle={s.center} keyboardShouldPersistTaps="handled">
          <View style={s.card}>
            <View style={s.hi}>
              {img ? <Image source={img} style={s.avatarImg} /> : <UnitAvatar name={name} />}
              <Text style={s.hiText} testID="pin-gate-title" accessibilityRole="header">{t("hi", { name })}</Text>
            </View>
            <View style={s.kidsafe}>
              <Icon name="lock" color={C.primaryDark} size={16} />
              <UnitChip label={t("kidSafe")} tone="learner" />
            </View>
            <Text style={s.title}>{t("title")}</Text>
            <Text style={s.sub}>{accountEntryEnabled() ? te("pinInstruction") : t("sub")}</Text>
            {error ? <View testID="auth-pin-error" accessibilityLiveRegion="polite"><UnitNotice tone="danger">{error}</UnitNotice></View> : null}
            <PinPad variable={accountEntryEnabled()} onComplete={onUnlock} />
            {accountEntryEnabled() && <Pressable accessibilityRole="button" style={s.exit} onPress={() => speak(te("pinInstruction"))}><Text style={s.forgotStrong}>{te("hear")}</Text></Pressable>}
            {accountEntryEnabled() && onAdultHelp ? <Pressable accessibilityRole="button" style={s.exit} onPress={onAdultHelp}><Text style={s.forgotStrong}>{te("adultHelp")}</Text></Pressable> : <Text style={s.forgot}>{t("forgot")}<Text style={s.forgotStrong}>{t("askGrownUp")}</Text></Text>}
          </View>
        </ScrollView>
      </SafeAreaView>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  wrap: access.page,
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, gap: SPACE.md },
  exit: { minHeight: ACCESS.learnerTarget, minWidth: ACCESS.learnerTarget, flexShrink: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: ACCESS.buttonRadius, borderWidth: 1, borderColor: ACCESS.line, backgroundColor: ACCESS.surface },
  exitText: { flexShrink: 1, fontFamily: FONT.bodyBold, fontSize: 16, color: ACCESS.ink },
  logo: { width: 96, height: 38, marginEnd: ACCESS.learnerTarget },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.sm, paddingTop: SPACE.md, paddingBottom: SPACE.xl },
  card: { ...access.card, padding: SPACE.md, maxWidth: 440, alignItems: "center", gap: SPACE.sm },
  hi: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: SPACE.sm },
  avatarImg: { width: 64, height: 64, borderRadius: 32 },
  hiText: { fontFamily: FONT.heading, fontSize: 26, color: ACCESS.ink, textAlign: "center" },
  kidsafe: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  title: { fontFamily: FONT.heading, fontSize: 20, color: ACCESS.ink, textAlign: "center" },
  sub: { fontFamily: FONT.bodyMd, fontSize: 16, lineHeight: 22, color: C.muted, textAlign: "center" },
  forgot: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted, textAlign: "center" },
  forgotStrong: { flexShrink: 1, textAlign: "center", fontFamily: FONT.bodyBold, color: ACCESS.accent },
});
