import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import type { Role } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";
import { AssessmentForm } from "@mobile/components/AssessmentForm";

/** The roles that may provide the shared learner assessment. */
const ASSESSOR_ROLES: ReadonlySet<Role> = new Set<Role>(["parent", "caregiver", "teacher", "therapist"]);

/**
 * Invited-assessor surface — when a teacher / caregiver / therapist is invited to
 * provide an assessment for a child, they fill out the SAME shared instrument the
 * parent completed (AssessmentForm). The learner is carried in `detail`; the
 * role the invite was accepted under travels with it (`detail.assessRole`) and
 * falls back to the session's active role, so the submission's `relationship`
 * reflects who is actually answering.
 *
 * The thank-you panel is rendered INSIDE AssessmentForm from the canonical
 * submit acknowledgement (server-visible syncStatus) — "shared with the AIVO
 * team" appears only once the canonical write is confirmed (synced); a
 * still-syncing submission shows the honest amber pending state there instead.
 */
export function Assessment() {
  const { detail, role, setScreen } = useApp();
  const t = useTranslations("mobile.pages.assessment");
  const learnerId = detail?.id ?? "";
  const name = detail?.title?.trim() ? detail.title : t("yourLearner");
  // The invite's role wins (a multi-role user may assess under a specific
  // relationship); otherwise the signed-in active role.
  const respondentRole: Role = detail?.assessRole ?? role;

  if (!learnerId || !ASSESSOR_ROLES.has(respondentRole)) {
    return (
      <View style={s.center}>
        <Text style={s.title}>{t("noLearnerTitle")}</Text>
        <Text style={s.sub}>{t("noLearnerSub")}</Text>
        <Pressable onPress={() => setScreen("home")} style={s.linkBtn}><Text style={s.linkText}>{t("goToDashboard")}</Text></Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.card }} testID="assessment-root">
      <View style={s.top}>
        <Text style={s.brand}>{t("assessing", { name })}</Text>
        <Pressable onPress={() => setScreen("home")}><Text style={s.later}>{t("saveExit")}</Text></Pressable>
      </View>
      <AssessmentForm
        learnerId={learnerId}
        learnerName={name}
        respondentRole={respondentRole}
        continueLabel={t("goToMyDashboard")}
        onComplete={() => setScreen("home")}
      />
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 12, backgroundColor: C.card },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk, textAlign: "center" },
  sub: { fontSize: 14.5, color: C.slateMuted, textAlign: "center", lineHeight: 21, fontFamily: FONT.adultRegular, maxWidth: 360 },
  linkBtn: { marginTop: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.primary },
  linkText: { color: C.primary, fontWeight: "800", fontSize: 14 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingTop: 14, paddingBottom: 4 },
  brand: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 16, color: C.slateInk },
  later: { fontWeight: "800", fontSize: 13.5, color: C.slateMuted },
});
