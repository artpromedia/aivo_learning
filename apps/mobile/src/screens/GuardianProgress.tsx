import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, MasteryMap } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { DataState } from "@mobile/components/StateKit";
import { MasteryView } from "@mobile/components/RoleBits";
import { LatestSessionEvidenceSection } from "@mobile/components/AdaptiveDomain";

/** Guardian (parent/caregiver) progress — REAL: the first learner's getMasteryMap. */
export function GuardianProgress() {
  const {  } = useApp();
  const t = useTranslations("mobile.pages.guardianProgress");
  const guardianId = useSessionUserId();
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
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{learner ? t("masteryFor", { learner: learner.firstName }) : t("learnerProgress")}</Text>
      <LearnerSwitcher list={learnerList} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!learner} permitted={permitted} loading={loading} sectionKey="progress">
        <DataState<MasteryMap | undefined> r={r} isEmpty={(d) => !d}>
          {(m) => (
            <View style={{ gap: 14 }}>
              {/* WS8 design F: what the last lesson showed, before the mastery grid. */}
              {learner ? <LatestSessionEvidenceSection learnerId={learner.id} /> : null}
              <MasteryView mastery={m!} />
            </View>
          )}
        </DataState>
      </ScopeGate>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
});
