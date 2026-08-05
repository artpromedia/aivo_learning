import * as React from "react";
import { View, Text, Pressable, StyleSheet, Linking } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import {
  getLearnerClassworkItem,
  recordClassworkState,
  startCompanionSession,
  type LearnerClassworkDetail,
} from "@/lib/api/classroom-sync";
import { useApp, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { navIntent } from "@mobile/routeParity";

/**
 * Classwork item detail (Classroom Sync L2, web /learner/classwork/[itemId]
 * parity). The itemId is CONSUMED from the RouteIntent — a link to one item
 * never lands on the generic feed. Dual status stays two separate lines
 * (source truth vs AIVO practice); restricted attachments render the generic
 * provider label, never the withheld title; "Practice with AIVO" starts the
 * homework-svc companion session and hands off to the homework session
 * screen. Turning in always happens at the source.
 */
export function ClassworkItem({ tablet }: { tablet?: boolean }) {
  const { navigate, goBack } = useApp();
  const intent = useRouteIntent("classwork-item");
  const t = useTranslations("learner.classwork");
  const tShared = useTranslations("integrations.classroomSync");
  const { theme, a11y } = useLearnerProfile();
  const learnerId = useSessionUserId();
  const itemId = intent?.params.itemId ?? "";
  const [launching, setLaunching] = React.useState(false);
  const [launchError, setLaunchError] = React.useState(false);

  const detail = useData<LearnerClassworkDetail | undefined>(
    () => getLearnerClassworkItem(learnerId, itemId),
    [learnerId, itemId],
    undefined as never,
  );

  React.useEffect(() => {
    if (itemId) void recordClassworkState(learnerId, itemId, "opened");
  }, [learnerId, itemId]);

  if (!itemId) {
    return (
      <RecoveryCard
        kind="not-found"
        title={t("linkBrokenTitle")}
        body={t("linkBrokenBody")}
        actions={[{ label: t("back"), onPress: () => { if (!goBack()) navigate("classwork"); } }]}
      />
    );
  }

  const practice = async (item: LearnerClassworkDetail["item"]) => {
    setLaunching(true);
    setLaunchError(false);
    const res = await startCompanionSession({
      learnerId,
      subject: item.alignment?.subject ?? "general",
      sourceItemId: item.id,
    });
    setLaunching(false);
    if (res.status === "success" && res.data?.assignmentId) {
      const assignmentId = res.data.assignmentId;
      navigate("homework-session", {
        intent: navIntent({
          canonicalPath: `/learner/homework/${assignmentId}`,
          role: "learner",
          screen: "homework-session",
          params: { assignmentId },
          parentDestination: "homework",
        }),
      });
      return;
    }
    setLaunchError(true);
  };

  return (
    <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      <DataState<LearnerClassworkDetail | undefined> r={detail} isEmpty={(d) => !d}>
        {(d) => {
          const { item, dualStatus, dueAt } = d!;
          const providerName = item.provider === "google_classroom" ? "Google Classroom" : item.provider;
          return (
            <View style={[s.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }, shadow(3)]}>
              <Text style={[s.title, { color: theme.text }]}>{item.title}</Text>
              <Text style={[s.course, { color: theme.textMuted }]}>{item.course?.name ?? ""}</Text>

              {dueAt ? (
                <Text style={[s.due, { color: theme.textMuted }]}>
                  {new Date(dueAt).getTime() < Date.now()
                    ? t("wasDueStillOpen", { day: new Date(dueAt).toLocaleDateString() })
                    : t("dueOn", { day: new Date(dueAt).toLocaleDateString() })}
                </Text>
              ) : null}

              {/* Dual status — two separate lines, never merged. */}
              <View style={s.chipRow}>
                {dualStatus.source ? (
                  <Text style={[s.chip, { backgroundColor: C.successWash, color: C.ink }]}>
                    {dualStatus.source.state === "TURNED_IN" ? `✓ ${tShared("source.TURNED_IN")}` : dualStatus.source.state === "RETURNED" ? tShared("source.RETURNED") : tShared("source.ASSIGNED")}
                  </Text>
                ) : (
                  <Text style={[s.chipMuted, { color: theme.textMuted }]}>
                    {t("noSourceStatus", { provider: providerName })}
                  </Text>
                )}
                <Text style={[s.chip, { backgroundColor: C.primaryWash, color: C.primary }]}>
                  ✦ {dualStatus.practice.state === "COMPLETE" ? tShared("practice.COMPLETE") : dualStatus.practice.state === "IN_PROGRESS" ? tShared("practice.IN_PROGRESS") : tShared("practice.NOT_STARTED")}
                </Text>
              </View>

              {item.description ? (
                <Text style={[s.body, { color: theme.text }]}>{item.description}</Text>
              ) : null}

              {(item.attachments ?? []).map((att) => (
                <View
                  key={att.id}
                  style={[
                    s.attachment,
                    att.accessState === "ACCESS_RESTRICTED"
                      ? { borderStyle: "dashed", borderColor: C.border, backgroundColor: C.card }
                      : { borderColor: theme.cardBorder, backgroundColor: theme.card },
                  ]}
                >
                  <Text numberOfLines={1} style={[s.attachmentText, { color: theme.text }]}>
                    {att.accessState === "ACCESS_RESTRICTED"
                      ? t("restrictedAttachment", { provider: providerName })
                      : att.title ?? t("untitled")}
                  </Text>
                  {att.url ? (
                    <Pressable
                      onPress={() => att.url && Linking.openURL(att.url)}
                      accessibilityRole="link"
                      accessibilityLabel={t("openIn", { provider: providerName })}
                    >
                      <Text style={s.link}>{t("openIn", { provider: providerName })} ↗</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}

              <Pressable
                onPress={() => void practice(item)}
                disabled={launching}
                accessibilityRole="button"
                accessibilityLabel={t("practiceCta")}
                style={[s.cta, { minHeight: a11y.hitTarget, opacity: launching ? 0.6 : 1 }]}
              >
                <Text style={s.ctaText}>{launching ? t("practiceStarting") : `✦ ${t("practiceCta")}`}</Text>
              </Pressable>
              {launchError ? (
                <Text style={[s.error, { color: C.warnInk }]}>{t("practiceFailed")}</Text>
              ) : null}

              {item.alternateUrl ? (
                <Pressable
                  onPress={() => item.alternateUrl && Linking.openURL(item.alternateUrl)}
                  accessibilityRole="link"
                  accessibilityLabel={t("openIn", { provider: providerName })}
                  style={[s.sourceBtn, { minHeight: a11y.hitTarget, borderColor: theme.cardBorder }]}
                >
                  <Text style={[s.sourceBtnText, { color: theme.text }]}>{t("openIn", { provider: providerName })} ↗</Text>
                </Pressable>
              ) : null}

              <Text style={[s.trust, { color: theme.textMuted }]}>{t("trustNote")}</Text>
            </View>
          );
        }}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: RADIUS.card, padding: 18 },
  title: { fontFamily: FONT.heading, fontSize: 20 },
  course: { fontFamily: FONT.body, fontSize: 13, marginTop: 2 },
  due: { fontFamily: FONT.bodyBold, fontSize: 12.5, marginTop: 8 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 8 },
  chip: {
    fontFamily: FONT.bodyBold, fontSize: 11.5, borderRadius: 999,
    paddingHorizontal: 9, paddingVertical: 4, overflow: "hidden",
  },
  chipMuted: { fontFamily: FONT.body, fontSize: 11.5 },
  body: { fontFamily: FONT.body, fontSize: 14, lineHeight: 21, marginTop: 12 },
  attachment: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8,
    borderWidth: 1.5, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9, marginTop: 10,
  },
  attachmentText: { fontFamily: FONT.bodyBold, fontSize: 13, flexShrink: 1 },
  link: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.primary },
  cta: {
    marginTop: 16, backgroundColor: C.primary, borderRadius: RADIUS.lg,
    alignItems: "center", justifyContent: "center", paddingVertical: 13,
  },
  ctaText: { fontFamily: FONT.bodyBold, fontSize: 15, color: "#FFFFFF" },
  error: { fontFamily: FONT.bodyBold, fontSize: 12.5, marginTop: 8, textAlign: "center" },
  sourceBtn: {
    marginTop: 10, borderWidth: 1.5, borderRadius: RADIUS.lg,
    alignItems: "center", justifyContent: "center", paddingVertical: 13,
  },
  sourceBtnText: { fontFamily: FONT.bodyBold, fontSize: 14 },
  trust: { fontFamily: FONT.body, fontSize: 12, textAlign: "center", marginTop: 14 },
});
