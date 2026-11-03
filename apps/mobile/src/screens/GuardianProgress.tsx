import { View } from "react-native";
import { SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { MasteryMap } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { MasteryView } from "@mobile/components/RoleBits";
import { LatestSessionEvidenceSection } from "@mobile/components/AdaptiveDomain";
import { ResultState, ScreenTitle } from "@mobile/components/mobile-staff-caregiver";

/** Guardian (parent/caregiver) progress — REAL: the first learner's getMasteryMap. */
export function GuardianProgress() {
  useApp();
  const t = useTranslations("mobile.pages.guardianProgress");
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { scope, list: learnerList, active: learner, activeId, setActiveLearnerId, mustChoose, noAccess, loading, permitted } =
    useGuardianLearners({ permission: "caregiver.progress.view" });
  const r = useData<MasteryMap | undefined>(
    () => (learner && permitted ? api.getMasteryMap(learner.id) : present<MasteryMap | undefined>(undefined)),
    [learner?.id, permitted],
    undefined as never,
  );
  return (
    <View>
      <ScreenTitle
        title={t("title")}
        subtitle={learner ? t("masteryFor", { learner: learner.firstName }) : t("learnerProgress")}
      />
      <LearnerSwitcher list={learnerList} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!learner} permitted={permitted} loading={loading} sectionKey="progress">
        <ResultState<MasteryMap | undefined> r={r} isEmpty={(d) => !d}>
          {(m) => (
            <View style={{ gap: SPACE.md }}>
              {/* WS8 design F: what the last lesson showed, before the mastery grid. */}
              {learner ? <LatestSessionEvidenceSection learnerId={learner.id} /> : null}
              <MasteryView mastery={m} />
            </View>
          )}
        </ResultState>
      </ScopeGate>
    </View>
  );
}
