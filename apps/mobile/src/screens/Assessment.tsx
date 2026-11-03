import * as React from "react";
import { View } from "react-native";
import { useApp } from "@mobile/AppContext";
import type { Role } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";
import { AssessmentForm } from "@mobile/components/AssessmentForm";
import { MobileButton } from "@mobile/components/mobile-foundation";
import { ScreenTitle } from "@mobile/components/mobile-staff-caregiver";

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
      <View style={{ alignItems: "center", flex: 1, justifyContent: "center" }}>
        <ScreenTitle title={t("noLearnerTitle")} subtitle={t("noLearnerSub")} />
        <MobileButton label={t("goToDashboard")} variant="outline" onPress={() => setScreen("home")} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }} testID="assessment-root">
      <ScreenTitle
        title={t("assessing", { name })}
        trailing={<MobileButton label={t("saveExit")} variant="outline" onPress={() => setScreen("home")} />}
      />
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
