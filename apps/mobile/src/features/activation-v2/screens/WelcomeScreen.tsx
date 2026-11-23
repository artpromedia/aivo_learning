/**
 * Welcome & role entry (A2 board: A1, A10). Replaces Login.tsx's cosmetic
 * role picker with real routes. Auth itself stays on the existing ClerkAuth
 * surfaces — this screen only routes into them.
 */
import * as React from "react";
import { Image, Pressable, View } from "react-native";
import { Text } from "../../../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { GradientButton, OutlineButton } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import { MIN_TARGET } from "../accessibility/a11y";
import { emitActivationEvent } from "../analytics/events";
import { ActivationScaffold } from "../components/ActivationScaffold";

export interface WelcomeScreenProps {
  onGetStarted: () => void;
  onSignIn: () => void;
  onLearnerPin: () => void;
  onPrivacy: () => void;
}

export function WelcomeScreen(p: WelcomeScreenProps) {
  const t = useTranslations("activation.welcome");
  React.useEffect(() => emitActivationEvent("activation_step_viewed", { step: "welcome" }), []);
  return (
    <ActivationScaffold testID="act-welcome-screen">
      <View style={{ alignItems: "center", marginTop: 28 }}>
        <Image
          source={require("../../../../assets/aivo-logo-purple.png")}
          accessibilityIgnoresInvertColors
          accessible={false}
          style={{ height: 54, width: 200, resizeMode: "contain" }}
        />
        <Text
          accessibilityRole="header"
          style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 25, lineHeight: 30, color: C.ink, textAlign: "center", marginTop: 26 }}
        >
          {t("headline")}
        </Text>
        <Text style={{ fontSize: 14, lineHeight: 21, color: C.muted, fontWeight: "600", textAlign: "center", marginTop: 10 }}>
          {t("sub")}
        </Text>
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: C.primaryBorderSoft, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 7, marginTop: 16 }}
        >
          <Text style={{ fontSize: 11.5, fontWeight: "800", color: C.primaryDeep }}>{t("privacyPill")}</Text>
        </View>
        <View style={{ alignSelf: "stretch", marginTop: 24, gap: 10 }}>
          <GradientButton
            label={t("getStarted")}
            onPress={() => {
              emitActivationEvent("activation_step_completed", { step: "welcome" });
              p.onGetStarted();
            }}
            testID="act-welcome-get-started"
          />
          <OutlineButton label={t("signIn")} onPress={p.onSignIn} style={{ minHeight: 52 }} />
          <Pressable
            onPress={p.onLearnerPin}
            accessibilityRole="button"
            accessibilityLabel={t("learner")}
            testID="act-welcome-learner"
            style={({ pressed }) => [
              {
                minHeight: MIN_TARGET,
                borderRadius: RADIUS.pill,
                borderWidth: 1,
                borderColor: C.infoBorder,
                backgroundColor: C.infoWash,
                alignItems: "center",
                justifyContent: "center",
              },
              pressed && { opacity: 0.88 },
            ]}
          >
            <Text style={{ fontSize: 13, fontWeight: "800", color: C.infoInkOcean }}>{t("learner")}</Text>
          </Pressable>
        </View>
        <Pressable onPress={p.onPrivacy} accessibilityRole="link" testID="act-welcome-privacy" style={{ minHeight: MIN_TARGET, justifyContent: "center" }}>
          <Text style={{ fontSize: 11, fontWeight: "600", color: C.slateMutedLight, textAlign: "center" }}>
            {t("compliance")} · <Text style={{ textDecorationLine: "underline" }}>{t("privacyLink")}</Text>
          </Text>
        </Pressable>
      </View>
    </ActivationScaffold>
  );
}

/** A10 — learner path on a device with no remembered family. */
export function LearnerEmptyScreen(p: { onAdultSetup: () => void }) {
  const t = useTranslations("activation.welcome");
  return (
    <ActivationScaffold testID="act-learner-empty-screen">
      <View style={{ alignItems: "center", marginTop: 40 }}>
        <Image source={require("../../../../assets/cloud-coach.png")} accessible={false} style={{ height: 96, width: 120, resizeMode: "contain" }} />
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 20, color: C.ink, marginTop: 14, textAlign: "center" }}>
          {t("learnerEmptyTitle")}
        </Text>
        <Text style={{ fontSize: 13.5, lineHeight: 20, color: C.muted, fontWeight: "600", textAlign: "center", marginTop: 8 }}>
          {t("learnerEmptyBody")}
        </Text>
        <OutlineButton label={t("learnerEmptyCta")} onPress={p.onAdultSetup} style={{ alignSelf: "stretch", marginTop: 18, minHeight: 48 }} />
      </View>
    </ActivationScaffold>
  );
}
