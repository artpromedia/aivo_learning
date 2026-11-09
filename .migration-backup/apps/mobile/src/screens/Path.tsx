import * as React from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { api } from "@mobile/shared";
import type { TutorLevel } from "@mobile/shared";
import { useApp, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { buildPathTrail } from "@/lib/levels/pathTrail";
import { MobileState, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { UnitNotice, UnitTitle } from "@mobile/components/mobile-learner-auth-b";

/**
 * FX02 Path screen (web /learner/path/[tutorId] parity): the band trail for
 * one tutor from BX04 levels: mastered / current / next. An unavailable read
 * says so; an unknown level renders the empty state, never a guessed node.
 */
export function Path() {
  const t = useTranslations("learner.progress");
  useApp();
  const intent = useRouteIntent("path");
  const tutorId = String(intent?.params?.tutorId ?? intent?.params?.id ?? "");
  const learnerId = useSessionUserId();
  const levels = useData<TutorLevel[]>(() => api.getLearnerLevels(learnerId), [learnerId], []);
  const tutorName = getTutorShell(tutorId)?.name ?? tutorId;
  const level = levels.status === "success" ? (levels.data ?? []).find((l) => l.tutorSlug === tutorId) : undefined;
  const nodes = level ? buildPathTrail(level.deliveryBand, level.gradeBand) : [];
  return (
    <MobileThemeProvider tone="learner">
      <ScrollView testID="path-map" style={s.screen} contentContainerStyle={s.content}>
        <UnitTitle title={t("pathTitle", { tutor: tutorName })} />
        {levels.status === "loading" ? <MobileState kind="loading" testID="path-loading" /> : null}
        {levels.status === "error" ? (
          <View testID="path-unavailable"><MobileState kind="unavailable" reason={t("pathUnavailable")} onRetry={levels.reload} /></View>
        ) : levels.status === "success" && nodes.length === 0 ? (
          <View testID="path-empty"><MobileState kind="empty" title={t("pathEmpty", { tutor: tutorName })} reason="" /></View>
        ) : (
          <View style={s.trail}>
            {nodes.map((n, i) => (
              <View key={n.band} style={s.stepRow}>
                <View style={s.rail}>
                  <View style={[s.dot, n.state === "mastered" && s.dotDone, n.state === "current" && s.dotCurrent]}>
                    {n.state === "mastered" ? <Icon name="check" size={16} color={C.white} /> : null}
                  </View>
                  {i < nodes.length - 1 ? <View style={s.line} /> : null}
                </View>
                <View
                  testID={`path-node-${n.band}`}
                  accessible
                  accessibilityLabel={`${t("pathNode", { band: n.band })}, ${t(`pathState.${n.state}`)}`}
                  accessibilityState={{ selected: n.state === "current" }}
                  style={[s.node, n.state === "current" && s.current]}
                >
                  <Text style={s.nodeLabel}>{t("pathNode", { band: n.band })}</Text>
                  <Text style={s.muted}>{t(`pathState.${n.state}`)}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
        {level?.caughtUp ? <View testID="path-caught-up"><UnitNotice tone="success">{t("caughtUp")}</UnitNotice></View> : null}
      </ScrollView>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: SPACE.lg, gap: SPACE.lg, width: "100%", maxWidth: 760, alignSelf: "center" },
  trail: { gap: 0 },
  stepRow: { flexDirection: "row", gap: SPACE.md },
  rail: { width: 28, alignItems: "center" },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: C.strokeStrong, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  dotDone: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  dotCurrent: { borderColor: C.primary, borderWidth: 4 },
  line: { flex: 1, width: 2, minHeight: SPACE.lg, backgroundColor: C.border },
  node: { flex: 1, minHeight: TARGET.min, padding: SPACE.md, marginBottom: SPACE.md, borderRadius: RADIUS.card, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, gap: SPACE.xs },
  current: { borderColor: C.primary, borderWidth: 2, backgroundColor: C.primaryWash3 },
  nodeLabel: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.ink },
  muted: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted },
});
