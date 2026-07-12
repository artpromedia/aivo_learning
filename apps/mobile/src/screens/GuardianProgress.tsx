import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, MasteryMap } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { LearnerSwitcher, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { DataState } from "@mobile/components/StateKit";
import { MasteryView } from "@mobile/components/RoleBits";

/** Guardian (parent/caregiver) progress — REAL: the first learner's getMasteryMap. */
export function GuardianProgress() {
  const {  } = useApp();
  const guardianId = useSessionUserId();
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { roster: learners, list: learnerList, active: learner, setActiveLearnerId } = useGuardianLearners();
  const r = useData<MasteryMap | undefined>(
    () => (learner ? api.getMasteryMap(learner.id) : present<MasteryMap | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  return (
    <View>
      <Text style={s.title}>Progress</Text>
      <Text style={s.sub}>{learner ? `Mastery for ${learner.firstName}` : "Learner progress."}</Text>
      <LearnerSwitcher list={learnerList} activeId={learner?.id} onPick={setActiveLearnerId} />
      <DataState<MasteryMap | undefined> r={r} isEmpty={(d) => !d}>
        {(m) => <MasteryView mastery={m!} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
});
