import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import {
  getLearnerClasswork,
  type LearnerClassworkEntry,
  type LearnerClassworkTab,
} from "@/lib/api/classroom-sync";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { navIntent } from "@mobile/routeParity";

/**
 * My Classwork (Classroom Sync L1/L7, web /learner/classwork parity).
 *
 * The unified feed of classwork imported from the school's classroom
 * provider. Dual-status rule carried from the design: the source submission
 * state renders only when the school granted submission read, and the AIVO
 * practice state is a separate chip — the two are never merged. Overdue
 * copy stays neutral (never red on a learner surface).
 */
const TABS: LearnerClassworkTab[] = ["today", "upcoming", "needs-attention", "completed"];

export function Classwork({ tablet }: { tablet?: boolean }) {
  const { navigate } = useApp();
  const { theme, a11y } = useLearnerProfile();
  const t = useTranslations("learner.classwork");
  const tShared = useTranslations("integrations.classroomSync");
  const learnerId = useSessionUserId();
  const [tab, setTab] = React.useState<LearnerClassworkTab>("today");
  const feed = useData<LearnerClassworkEntry[]>(
    () => getLearnerClasswork(learnerId, tab),
    [learnerId, tab],
    [],
  );

  const tabLabel = (key: LearnerClassworkTab) =>
    key === "today" ? t("tabToday")
    : key === "upcoming" ? t("tabUpcoming")
    : key === "needs-attention" ? t("tabNeedsAttention")
    : t("tabDone");

  return (
    <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      <Text style={[s.title, { color: theme.text }]}>{t("title")}</Text>
      <Text style={[s.sub, { color: theme.textMuted }]}>{t("subtitle")}</Text>

      <View style={s.tabRow} accessibilityRole="tablist">
        {TABS.map((key) => (
          <Pressable
            key={key}
            onPress={() => setTab(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            style={[
              s.tabChip,
              { minHeight: Math.max(36, a11y.hitTarget - 12) },
              tab === key
                ? { backgroundColor: C.primary, borderColor: C.primary }
                : { backgroundColor: theme.card, borderColor: theme.cardBorder },
            ]}
          >
            <Text style={[s.tabChipText, { color: tab === key ? "#FFFFFF" : theme.text }]}>{tabLabel(key)}</Text>
          </Pressable>
        ))}
      </View>

      <DataState<LearnerClassworkEntry[]> r={feed} isEmpty={(d) => d.length === 0}>
        {(entries) => (
          <View style={{ gap: 10 }}>
            {entries.map((entry) => {
              const item = entry.item;
              const providerName = entry.course?.provider === "google_classroom" ? "Google Classroom" : entry.course?.provider ?? "";
              return (
                <Pressable
                  key={entry.id}
                  disabled={!item}
                  onPress={() =>
                    item &&
                    navigate("classwork-item", {
                      intent: navIntent({
                        canonicalPath: `/learner/classwork/${item.id}`,
                        role: "learner",
                        screen: "classwork-item",
                        params: { itemId: item.id },
                        parentDestination: "classwork",
                      }),
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${item?.title ?? t("untitled")} · ${entry.course?.name ?? ""}`}
                  style={[s.row, { backgroundColor: theme.card, borderColor: theme.cardBorder, minHeight: a11y.hitTarget }, shadow(2)]}
                >
                  <View style={s.providerDot}>
                    <Text style={s.providerDotText}>{(providerName || "?").charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[s.rowTitle, { color: theme.text }]}>
                      {item?.title ?? t("untitled")}
                    </Text>
                    <Text numberOfLines={1} style={[s.rowSub, { color: theme.textMuted }]}>
                      {entry.course?.name ?? ""}
                    </Text>
                    <View style={s.chipRow}>
                      {/* Source truth chip only when the scope exists — never an empty chip. */}
                      {entry.sourceStatus ? (
                        <Text style={[s.chip, { backgroundColor: C.successWash, color: C.ink }]}>
                          {entry.sourceStatus === "TURNED_IN" ? `✓ ${tShared("source.TURNED_IN")}` : entry.sourceStatus === "RETURNED" ? tShared("source.RETURNED") : tShared("source.ASSIGNED")}
                        </Text>
                      ) : null}
                      <Text style={[s.chip, { backgroundColor: C.primaryWash, color: C.primary }]}>
                        ✦ {entry.practiceStatus === "COMPLETE" ? tShared("practice.COMPLETE") : entry.practiceStatus === "IN_PROGRESS" ? tShared("practice.IN_PROGRESS") : tShared("practice.NOT_STARTED")}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </DataState>

      <Text style={[s.trust, { color: theme.textMuted }]}>{t("trustNote")}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 24, marginBottom: 2 },
  sub: { fontFamily: FONT.body, fontSize: 13, marginBottom: 12 },
  tabRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  tabChip: {
    borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 8,
    alignItems: "center", justifyContent: "center",
  },
  tabChipText: { fontFamily: FONT.bodyBold, fontSize: 13 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1.5,
    borderRadius: RADIUS.lg, padding: 14,
  },
  providerDot: {
    width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: C.border,
    alignItems: "center", justifyContent: "center", backgroundColor: C.card,
  },
  providerDotText: { fontFamily: FONT.bodyBold, fontSize: 13, color: C.muted },
  rowTitle: { fontFamily: FONT.bodyBold, fontSize: 15 },
  rowSub: { fontFamily: FONT.body, fontSize: 12, marginTop: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  chip: {
    fontFamily: FONT.bodyBold, fontSize: 11, borderRadius: 999,
    paddingHorizontal: 8, paddingVertical: 3, overflow: "hidden",
  },
  trust: { fontFamily: FONT.body, fontSize: 12, textAlign: "center", marginTop: 18 },
});
