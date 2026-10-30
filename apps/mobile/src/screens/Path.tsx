import * as React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { getTutorShell } from "@aivo/lesson-shell";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TutorLevel } from "@mobile/shared";
import { useApp, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { buildPathTrail } from "@/lib/levels/pathTrail";

/**
 * FX02 Path screen (web /learner/path/[tutorId] parity): the band trail for
 * one tutor from BX04 levels: mastered / current / next. An unavailable read
 * says so; an unknown level renders the empty state, never a guessed node.
 */
export function Path() {
  const t = useTranslations("learner.progress");
  const { setScreen } = useApp();
  const intent = useRouteIntent("path");
  const tutorId = String(intent?.params?.tutorId ?? intent?.params?.id ?? "");
  const learnerId = useSessionUserId();
  const levels = useData<TutorLevel[]>(() => api.getLearnerLevels(learnerId), [learnerId], []);
  const tutorName = getTutorShell(tutorId)?.name ?? tutorId;
  const level = levels.status === "success" ? (levels.data ?? []).find((l) => l.tutorSlug === tutorId) : undefined;
  const nodes = level ? buildPathTrail(level.deliveryBand, level.gradeBand) : [];
  return (
    <ScrollView testID="path-map" contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text accessibilityRole="header" style={s.title}>{t("pathTitle", { tutor: tutorName })}</Text>
      {levels.status === "error" ? (
        <Text testID="path-unavailable" style={s.muted}>{t("pathUnavailable")}</Text>
      ) : levels.status === "success" && nodes.length === 0 ? (
        <Text testID="path-empty" style={s.muted}>{t("pathEmpty", { tutor: tutorName })}</Text>
      ) : (
        nodes.map((n) => (
          <View
            key={n.band}
            testID={`path-node-${n.band}`}
            accessibilityState={{ selected: n.state === "current" }}
            style={[s.node, n.state === "current" && s.current]}
          >
            <Text style={s.nodeLabel}>{t("pathNode", { band: n.band })}</Text>
            <Text style={s.muted}>{t(`pathState.${n.state}`)}</Text>
          </View>
        ))
      )}
      {level?.caughtUp ? <Text testID="path-caught-up" style={[s.nodeLabel, { color: C.teal, textAlign: "center" }]}>{t("caughtUp")}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => setScreen("tutors")} style={s.back}>
        <Text style={{ color: C.primary, fontWeight: "700" }}>{t("pathBack")}</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink },
  muted: { fontSize: 13, fontWeight: "600", color: C.muted },
  node: { minHeight: 44, borderRadius: 16, borderWidth: 1, borderColor: C.borderSoft, paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  current: { borderWidth: 2, borderColor: C.primary, backgroundColor: C.card },
  nodeLabel: { fontSize: 14.5, fontWeight: "800", color: C.ink },
  back: { minHeight: 44, justifyContent: "center" },
});
