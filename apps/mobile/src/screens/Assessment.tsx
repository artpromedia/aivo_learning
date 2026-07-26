import * as React from "react";
import { View, Text, Pressable, Image, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { AssessmentForm } from "@mobile/components/AssessmentForm";

/**
 * Invited-assessor surface — when a teacher / caregiver / therapist is invited to
 * provide an assessment for a child, they fill out the SAME shared instrument the
 * parent completed (AssessmentForm). The learner is carried in `detail`.
 */
export function Assessment() {
  const { detail, setScreen } = useApp();
  const t = useTranslations("mobile.pages.assessment");
  const [done, setDone] = React.useState(false);
  const learnerId = detail?.id ?? "";
  const name = detail?.title ?? t("yourLearner");

  if (!learnerId) {
    return (
      <View style={s.center}>
        <Text style={s.title}>{t("noLearnerTitle")}</Text>
        <Text style={s.sub}>{t("noLearnerSub")}</Text>
        <Pressable onPress={() => setScreen("home")} style={s.linkBtn}><Text style={s.linkText}>{t("goToDashboard")}</Text></Pressable>
      </View>
    );
  }

  if (done) {
    return (
      <View style={s.center}>
        <View style={s.tick}><Icon name="check" size={34} color={C.green} strokeWidth={2.4} /></View>
        <Text style={s.title}>{t("thankYou")} 🎉</Text>
        <Text style={s.sub}>{t("sharedMsg", { name })}</Text>
        <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={[s.cta, shadowPurple(10)]}>
          <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
            <Text style={s.ctaText}>{t("goToMyDashboard")}</Text>
          </LinearGradient>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#fff" }}>
      <View style={s.top}>
        <Text style={s.brand}>{t("assessing", { name })}</Text>
        <Pressable onPress={() => setScreen("home")}><Text style={s.later}>{t("saveExit")}</Text></Pressable>
      </View>
      <AssessmentForm learnerId={learnerId} finalLabel={t("submitAssessment")} onComplete={() => setDone(true)} />
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 12, backgroundColor: "#fff" },
  tick: { width: 74, height: 74, borderRadius: 37, backgroundColor: C.successWash, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk, textAlign: "center" },
  sub: { fontSize: 14.5, color: C.slateMuted, textAlign: "center", lineHeight: 21, fontFamily: FONT.adultRegular, maxWidth: 360 },
  linkBtn: { marginTop: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.primary },
  linkText: { color: C.primary, fontWeight: "800", fontSize: 14 },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 14, alignSelf: "stretch", maxWidth: 360 },
  ctaGrad: { height: 52, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingTop: 14, paddingBottom: 4 },
  brand: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 16, color: C.slateInk },
  later: { fontWeight: "800", fontSize: 13.5, color: C.slateMuted },
});
