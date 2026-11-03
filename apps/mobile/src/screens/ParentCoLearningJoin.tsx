import * as React from "react";
import { CO_LEARNING_INVITE_POLICY } from "@aivo/aivo-intelligence-contracts";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { joinCoLearning } from "@mobile/lib/learning-experience/api";
import { useLearningExperienceAvailability } from "@mobile/lib/learning-experience/capabilities";
import { MobileButton, MobileField } from "@mobile/components/mobile-foundation";
import { ParentPage, ParentResultPanel } from "@mobile/components/mobile-parent";

/**
 * Grown-up joins a learner's lesson with the code on the learner's screen
 * (web /parent/co-learning).
 *
 * Route context: ?code pre-fills the join code. The learner's "hand off to a
 * grown-up" action (CoLearningLearnerPanel) stores exactly this route —
 * parent/co-learning?code=<code> — so the adult who signs in next lands here
 * with the code already entered. Joining is by code only (contract API).
 */
export function ParentCoLearningJoin() {
  const t = useTranslations("learningExperience");
  const { intent, navigate } = useApp();
  const featureAvailable = useLearningExperienceAvailability("coLearning");
  const [code, setCode] = React.useState(intent?.query.code ?? "");
  const [error, setError] = React.useState("");
  const [runtimeAvailable, setRuntimeAvailable] = React.useState(true);
  const join = React.useCallback(async (body: { code?: string }) => {
    const result = await joinCoLearning(body);
    if (result.ok) navigate("parent-co-learning-session", { intent: navIntent({ canonicalPath: `/parent/co-learning/${result.data.coLearningId}`, role: "parent", screen: "parent-co-learning-session", params: { coLearningId: result.data.coLearningId }, parentDestination: "home" }) });
    else {
      if (result.kind === "unavailable") { setRuntimeAvailable(false); return; }
      const detail = result.error as unknown;
      const code = typeof detail === "string"
        ? detail
        : detail && typeof detail === "object" && "code" in detail && typeof detail.code === "string"
          ? detail.code
          : "joinFailed";
      const copy: Record<string, string> = {
        invite_expired: "invitationExpired",
        invite_attempts_exhausted: "invitationExpired",
        adult_relationship_required: "notLinked",
        adult_not_invited: "wrongLearner",
        invite_invalid: "joinFailed",
      };
      setError(t(`coLearning.errors.${copy[code] ?? "joinFailed"}`));
    }
  }, [navigate, t]);
  if (!featureAvailable) {
    return (
      <ParentPage title={t("coLearning.joinTitle")}>
        <ParentResultPanel kind="unavailable" title={t("coLearning.sessionUnavailable")} />
      </ParentPage>
    );
  }
  if (!runtimeAvailable) {
    const retry = () => {
      setRuntimeAvailable(true);
      void join({ code });
    };
    return (
      <ParentPage title={t("coLearning.joinTitle")}>
        <ParentResultPanel kind="unavailable" title={t("coLearning.sessionUnavailable")} onRetry={retry} />
      </ParentPage>
    );
  }
  return (
    <ParentPage title={t("coLearning.joinTitle")}>
      <MobileField
        label={t("coLearning.learnerCodeLabel", { codeLength: CO_LEARNING_INVITE_POLICY.codeLength })}
        value={code}
        onChangeText={(value) => setCode(value.toUpperCase().slice(0, CO_LEARNING_INVITE_POLICY.codeLength))}
        autoCapitalize="characters"
        autoComplete="off"
      />
      {error ? <ParentResultPanel kind="error" title={error} /> : null}
      <MobileButton
        label={t("coLearning.join")}
        onPress={() => void join({ code })}
        disabled={code.length !== CO_LEARNING_INVITE_POLICY.codeLength}
      />
    </ParentPage>
  );
}
