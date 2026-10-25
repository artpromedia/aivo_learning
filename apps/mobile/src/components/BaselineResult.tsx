import * as React from "react";
import { View, Text, ActivityIndicator, StyleSheet } from "react-native";
import { getTutorShell } from "@aivo/lesson-shell";
import { describeLevel, normalizeLevelBand } from "@aivo/learner-ui/level-vocabulary";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { Card, GradientButton } from "@mobile/components/ui";
import { getBaselinePlacements, type BaselinePlacementsResult } from "@/lib/api/baseline-new";
import type { Result } from "@/lib/contracts/types";
import { startingLevels, type StartingLevel } from "@/lib/baseline/startingLevels";

/**
 * FX01 — "Here is where you start" (web parity: BaselineResultCards). One
 * card per tutor from BX02 /placements; the CTA is the only way forward, so
 * onboarding advances after the learner has seen where they start.
 */
export function BaselineResult({
  learnerId,
  name,
  audience = "parent",
  earlyDone,
  onContinue,
}: {
  learnerId: string;
  name: string;
  audience?: "learner" | "parent";
  earlyDone?: boolean;
  onContinue: () => void;
}) {
  const t = useTranslations("onboarding.baselineResult");
  const tpa = useTranslations("parent.adaptationExplainability");
  const tr = useTranslations();
  const parent = audience === "parent";
  const [res, setRes] = React.useState<Result<BaselinePlacementsResult> | null>(null);
  React.useEffect(() => {
    let live = true;
    void getBaselinePlacements(learnerId).then((r) => live && setRes(r));
    return () => { live = false; };
  }, [learnerId]);
  const ready = res?.status === "success" && res.data ? res.data : null;
  const rows = ready ? startingLevels(ready.placements, { earlyDone }) : [];
  const target = normalizeLevelBand(ready?.gradeBand ?? null);

  const line = (row: StartingLevel, tutor: string): string => {
    if (row.kind === "placed" && row.band) {
      const d = describeLevel({ deliveryBand: row.band, gradeBand: null }, "learner");
      const level = tr(d.primary.key, d.primary.values);
      return parent ? t("parentPlaced", { tutor, level }) : t("placed", { tutor, level });
    }
    if (row.kind === "observation") return parent ? t("parentObservation", { tutor }) : t("observation", { tutor });
    return parent ? t("parentFinding", { tutor }) : t("finding", { tutor });
  };
  const detail = (row: StartingLevel): string | null => {
    if (!parent || !target) return null;
    if (row.kind === "placed" && row.band) {
      return row.band === target ? tpa("onTrackLine", { target }) : tpa("subjectLine", { target, delivery: row.band });
    }
    return t("workingToward", { target });
  };

  return (
    <View style={s.center}>
      <Card style={s.card}>
        <Text style={s.title} accessibilityRole="header">{parent ? t("parentTitle", { name }) : t("title")}</Text>
        <Text style={s.sub}>{parent ? t("parentBody", { name }) : t("learnerBody")}</Text>
        {!res ? (
          <View style={s.status}>
            <ActivityIndicator color={C.primary} />
            <Text style={s.muted}>{t("loading")}</Text>
          </View>
        ) : !ready ? (
          <Text style={s.unavailable} testID="baseline-result-unavailable">{t("unavailable")}</Text>
        ) : (
          <View style={s.list}>
            {rows.map((row) => {
              const shell = getTutorShell(row.tutorSlug);
              const tutor = shell?.name ?? row.tutorSlug;
              const sub = detail(row);
              return (
                <View
                  key={row.tutorSlug}
                  testID={`baseline-result-${row.tutorSlug}-${row.status}`}
                  style={[s.row, shell ? { backgroundColor: shell.tint, borderColor: shell.border } : null]}
                >
                  {shell?.emoji ? (
                    <Text style={s.emoji} accessibilityElementsHidden importantForAccessibility="no">{shell.emoji}</Text>
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowText}>{line(row, tutor)}</Text>
                    {sub ? <Text style={s.muted}>{sub}</Text> : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
        <View style={{ marginTop: 18 }} testID="baseline-result-continue-wrap">
          <GradientButton label={t("cta")} onPress={onContinue} testID="baseline-result-continue" />
        </View>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  card: { width: "100%", maxWidth: 520, alignSelf: "center", padding: 22 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.ink, textAlign: "center" },
  sub: { fontSize: 14.5, color: C.muted, marginTop: 8, lineHeight: 21, textAlign: "center" },
  status: { alignItems: "center", gap: 8, marginTop: 16 },
  muted: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  unavailable: { marginTop: 16, fontSize: 13.5, fontWeight: "700", color: C.ink, lineHeight: 20 },
  list: { marginTop: 16, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12, minHeight: 48 },
  emoji: { fontSize: 24 },
  rowText: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 15.5, color: C.ink },
});
