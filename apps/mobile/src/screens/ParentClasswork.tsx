import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { getParentClasswork, type ParentClassworkView } from "@/lib/api/classroom-sync";
import { useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";

/**
 * Parent classwork mirror (Classroom Sync P1/P4, web
 * /parent/learners/[learnerId]/classwork parity). Strictly read-only —
 * beyond navigation the only extra line is freshness ("Updated …" / "may be
 * behind"), and the copy stays jargon-free (no sync/token/scope words). The
 * learnerId is CONSUMED from the RouteIntent (params.learnerId).
 */
export function ParentClasswork({ tablet }: { tablet?: boolean }) {
  const intent = useRouteIntent("parent-classwork");
  const t = useTranslations("parent.classwork");
  const tShared = useTranslations("integrations.classroomSync");
  const learnerId = intent?.params.learnerId ?? intent?.learnerContext ?? "";

  const view = useData<ParentClassworkView | undefined>(
    () => getParentClasswork(learnerId),
    [learnerId],
    undefined as never,
  );

  return (
    <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle")}</Text>

      <DataState<ParentClassworkView | undefined> r={view} isEmpty={(d) => !d || d.entries.length === 0}>
        {(d) => {
          const behind = d!.updatedAt ? Date.now() - new Date(d!.updatedAt).getTime() > 48 * 3600_000 : true;
          return (
            <View style={{ gap: 10 }}>
              <Text style={s.freshness} accessibilityRole="text">
                {d!.updatedAt
                  ? behind
                    ? t("mayBeBehind", { when: new Date(d!.updatedAt).toLocaleString() })
                    : t("updatedAt", { when: new Date(d!.updatedAt).toLocaleString() })
                  : t("noUpdatesYet")}
              </Text>
              {d!.entries.map((entry) => (
                <View key={entry.id} style={[s.row, shadow(1)]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={s.rowTitle}>{entry.title ?? t("untitled")}</Text>
                    <Text numberOfLines={1} style={s.rowSub}>{entry.courseName ?? ""}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 4 }}>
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
              ))}
            </View>
          );
        }}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontFamily: FONT.adultRegular, fontSize: 13, color: C.muted, marginBottom: 8 },
  freshness: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, marginBottom: 4 },
  row: {
    flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card,
    borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 13,
  },
  rowTitle: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink },
  rowSub: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginTop: 1 },
  chip: {
    fontFamily: FONT.adultBold, fontSize: 10.5, borderRadius: 999,
    paddingHorizontal: 8, paddingVertical: 3, overflow: "hidden",
  },
});
