import * as React from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { describeLevel, normalizeLevelBand } from "@aivo/learner-ui/level-vocabulary";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { MobileButton, MobileCard } from "@mobile/components/mobile-foundation";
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
    if (row.kind === "provisional" && row.band) {
      const d = describeLevel({ deliveryBand: row.band, gradeBand: null }, "learner");
      const level = tr(d.primary.key, d.primary.values);
      return parent ? t("parentProvisional", { tutor, level }) : t("provisional", { tutor, level });
    }
    if (row.kind === "deferred") {
      return parent ? t("parentDeferred", { tutor }) : t("deferred", { tutor });
    }
    if (row.kind === "observation") return parent ? t("parentObservation", { tutor }) : t("observation", { tutor });
    return parent ? t("parentFinding", { tutor }) : t("finding", { tutor });
  };
  const detail = (row: StartingLevel): string | null => {
    if (!parent || !target) return null;
    if ((row.kind === "placed" || row.kind === "provisional") && row.band) {
      return row.band === target ? tpa("onTrackLine", { target }) : tpa("subjectLine", { target, delivery: row.band });
    }
    const base = t("workingToward", { target });
    if (row.kind === "finding" && row.status === "insufficient_items" && row.reason) {
      const reasonCopy =
        row.reason === "no_independent_evidence"
          ? t("parentInsufficientNoEvidence")
          : row.reason === "below_min_items"
            ? t("parentInsufficientFewItems")
            : null;
      return reasonCopy ? `${base} — ${reasonCopy}` : base;
    }
    return base;
  };

  return (
    <View style={s.center}>
      <MobileCard style={s.card}>
        <Text style={s.title} accessibilityRole="header">{parent ? t("parentTitle", { name }) : t("title")}</Text>
        <Text style={s.sub}>{parent ? t("parentBody", { name }) : t("learnerBody")}</Text>
        {!res ? (
          <View style={s.status}>
            <ActivityIndicator color={C.primary} accessibilityLabel={t("loading")} />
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
                  <View style={s.rowIcon} accessibilityElementsHidden importantForAccessibility="no">
                    <Icon name={row.kind === "placed" || row.kind === "provisional" ? "stages" : "notes"} size={20} color={C.ink} strokeWidth={1.75} />
                  </View>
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
          <MobileButton label={t("cta")} onPress={onContinue} testID="baseline-result-continue" />
        </View>
      </MobileCard>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: SPACE.lg },
  card: { width: "100%", maxWidth: 560, alignSelf: "center", padding: SPACE.xl, borderRadius: RADIUS.panel },
  title: { fontFamily: FONT.heading, fontSize: 28, lineHeight: 34, color: C.ink, textAlign: "center" },
  sub: { fontSize: 16, color: C.ink2, marginTop: SPACE.xs, lineHeight: 24, textAlign: "center", fontFamily: FONT.bodyMd },
  status: { alignItems: "center", gap: SPACE.xs, marginTop: SPACE.lg },
  muted: { fontSize: 14, color: C.ink2, marginTop: 2, fontFamily: FONT.bodyMd, lineHeight: 20 },
  unavailable: { marginTop: SPACE.lg, fontSize: 14, fontFamily: FONT.bodyBold, color: C.ink, lineHeight: 21, padding: SPACE.md, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.row, backgroundColor: C.card },
  list: { marginTop: SPACE.lg, gap: SPACE.sm },
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.row, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, minHeight: 56 },
  rowIcon: { width: 36, height: 36, borderRadius: RADIUS.row, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  rowText: { fontFamily: FONT.heading, fontSize: 16, lineHeight: 22, color: C.ink },
});
