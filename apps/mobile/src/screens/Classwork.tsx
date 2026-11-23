import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import {
  getLearnerClasswork,
  type LearnerClassworkEntry,
  type LearnerClassworkTab,
} from "@/lib/api/classroom-sync";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { MobileCard, MobileState, MobileThemeProvider } from "@mobile/components/mobile-foundation";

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
  const t = useTranslations("learner.classwork");
  const tAuthA = useTranslations("mobileLearnerAuthA.classwork");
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
    <MobileThemeProvider tone="learner">
      <View style={[s.root, tablet && s.tablet]}>
        <View>
          <Text accessibilityRole="header" style={s.title}>{tAuthA("title")}</Text>
          <Text style={s.sub}>{t("subtitle")}</Text>
        </View>

        <View style={s.tabRow} accessibilityRole="tablist">
          {TABS.map((key) => (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              style={[s.tabChip, tab === key ? s.tabChipSelected : s.tabChipUnselected]}
            >
              <Text style={[s.tabChipText, tab === key && s.tabChipTextSelected]}>{tabLabel(key)}</Text>
            </Pressable>
          ))}
        </View>

        {feed.status === "loading" ? (
          <MobileState kind="loading" testID="classwork-loading" />
        ) : feed.status === "error" ? (
          <MobileState
            kind={feed.error?.code === "FORBIDDEN" || feed.error?.code === "SVC_403" ? "permission" : "unavailable"}
            onRetry={feed.reload}
            testID={feed.error?.code === "FORBIDDEN" || feed.error?.code === "SVC_403" ? "classwork-permission-denied" : "classwork-unavailable"}
          />
        ) : (feed.data ?? []).length === 0 ? (
          <MobileState kind="empty" testID="classwork-confirmed-empty" />
        ) : (
          <View style={s.entryList}>
            {(feed.data ?? []).map((entry: LearnerClassworkEntry) => {
              const item = entry.item;
              const providerName = entry.course?.provider === "google_classroom" ? "Google Classroom" : entry.course?.provider ?? "";
              return (
                <Pressable
                  key={entry.id}
                  testID={`classwork-row-${entry.id}`}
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
                >
                  <MobileCard style={s.row}>
                    <View style={s.providerDot}>
                      <Text style={s.providerDotText}>{(providerName || "?").charAt(0).toUpperCase()}</Text>
                    </View>
                    <View style={s.entryBody}>
                      <Text numberOfLines={1} style={s.rowTitle}>{item?.title ?? t("untitled")}</Text>
                      <Text numberOfLines={1} style={s.rowSub}>{entry.course?.name ?? ""}</Text>
                      <View style={s.chipRow}>
                        {entry.sourceStatus ? (
                          <Text style={[s.chip, s.sourceChip]}>
                            {entry.sourceStatus === "TURNED_IN" ? tShared("source.TURNED_IN") : entry.sourceStatus === "RETURNED" ? tShared("source.RETURNED") : tShared("source.ASSIGNED")}
                          </Text>
                        ) : null}
                        <Text style={[s.chip, s.practiceChip]}>
                          {entry.practiceStatus === "COMPLETE" ? tShared("practice.COMPLETE") : entry.practiceStatus === "IN_PROGRESS" ? tShared("practice.IN_PROGRESS") : tShared("practice.NOT_STARTED")}
                        </Text>
                      </View>
                    </View>
                  </MobileCard>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={s.trust}>{t("trustNote")}</Text>
      </View>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  root: { width: "100%", gap: SPACE.md },
  tablet: { maxWidth: 760, alignSelf: "center" },
  title: { fontFamily: FONT.heading, fontSize: 24, color: C.ink },
  sub: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted, marginTop: SPACE.xs },
  tabRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.xs },
  tabChip: {
    minHeight: Math.max(48, TARGET.min), borderRadius: RADIUS.action, borderWidth: 2, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm,
    alignItems: "center", justifyContent: "center",
  },
  tabChipSelected: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  tabChipUnselected: { backgroundColor: C.card, borderColor: C.border },
  tabChipText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.ink },
  tabChipTextSelected: { color: C.actionFg },
  entryList: { gap: SPACE.sm },
  row: {
    flexDirection: "row", alignItems: "center", gap: SPACE.md, minHeight: Math.max(48, TARGET.min),
  },
  providerDot: {
    width: 40, height: 40, borderRadius: RADIUS.action, borderWidth: 1, borderColor: C.border,
    alignItems: "center", justifyContent: "center", backgroundColor: C.primaryWash,
  },
  providerDotText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.muted },
  entryBody: { flex: 1, minWidth: 0, gap: SPACE.xs },
  rowTitle: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.ink },
  rowSub: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.xs },
  chip: {
    fontFamily: FONT.bodyBold, fontSize: 12, borderRadius: RADIUS.row,
    paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, overflow: "hidden",
  },
  sourceChip: { backgroundColor: C.successWash, color: C.successInk },
  practiceChip: { backgroundColor: C.primaryWash, color: C.primaryDeep },
  trust: { fontFamily: FONT.bodyMd, fontSize: 12, color: C.muted, textAlign: "center" },
});
