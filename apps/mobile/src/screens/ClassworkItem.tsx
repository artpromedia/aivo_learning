import * as React from "react";
import { View, Pressable, StyleSheet, Linking } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import {
  getLearnerClassworkItem,
  recordClassworkState,
  startCompanionSession,
  type LearnerClassworkDetail,
} from "@/lib/api/classroom-sync";
import { useApp, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { MobileButton, MobileCard, MobileState, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { useParentalGate } from "@mobile/components/ParentalGate";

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
  const { navigate, goBack, role } = useApp();
  const intent = useRouteIntent("classwork-item");
  const t = useTranslations("learner.classwork");
  const tAuthA = useTranslations("mobileLearnerAuthA.classworkItem");
  const tShared = useTranslations("integrations.classroomSync");
  const learnerId = useSessionUserId();
  const { runGated, gateElement } = useParentalGate(!role || role === "learner");
  const openExternalLink = React.useCallback(
    (url: string) => {
      runGated(() => {
        void Linking.openURL(url).catch(() => {});
      });
    },
    [runGated],
  );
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
      <MobileThemeProvider tone="learner">
        <View style={s.center}>
          <MobileCard style={s.stateCard} testID="classwork-item-id-missing">
            <Text accessibilityRole="header" style={s.title}>{t("linkBrokenTitle")}</Text>
            <Text style={s.body}>{t("linkBrokenBody")}</Text>
            <MobileButton label={t("back")} onPress={() => { if (!goBack()) navigate("classwork"); }} />
          </MobileCard>
        </View>
      </MobileThemeProvider>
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

  const missingRecord = () => (
    <MobileCard style={s.stateCard} testID="classwork-item-not-found">
      <Text accessibilityRole="header" style={s.title}>{tAuthA("recordNotFound")}</Text>
      <Text style={s.body}>{tAuthA("recordNotFoundBody")}</Text>
      <MobileButton label={t("back")} onPress={() => { if (!goBack()) navigate("classwork"); }} />
    </MobileCard>
  );

  const renderDetail = (d: LearnerClassworkDetail) => {
    const { item, dualStatus, dueAt } = d;
    const providerName = item.provider === "google_classroom" ? "Google Classroom" : item.provider;
    const attachments = (item.attachments ?? []).map((att) => (
      <View
        key={att.id}
        style={[
          s.attachment,
          att.accessState === "ACCESS_RESTRICTED" ? s.restrictedAttachment : s.standardAttachment,
        ]}
      >
        <Text numberOfLines={1} style={s.attachmentText}>
          {att.accessState === "ACCESS_RESTRICTED"
            ? t("restrictedAttachment", { provider: providerName })
            : att.title ?? t("untitled")}
        </Text>
        {att.url ? (
          <Pressable
            onPress={() => att.url && openExternalLink(att.url)}
            accessibilityRole="link"
            accessibilityLabel={t("openIn", { provider: providerName })}
            style={s.link}
          >
            <Text style={s.linkText}>{t("openIn", { provider: providerName })}</Text>
          </Pressable>
        ) : null}
      </View>
    ));

    return (
      <MobileCard style={s.detailCard} testID="classwork-item-detail">
        <Text accessibilityRole="header" style={s.title}>{item.title}</Text>
        <Text style={s.course}>{item.course?.name ?? ""}</Text>

        {dueAt ? (
          <Text style={s.due}>
            {new Date(dueAt).getTime() < Date.now()
              ? t("wasDueStillOpen", { day: new Date(dueAt).toLocaleDateString() })
              : t("dueOn", { day: new Date(dueAt).toLocaleDateString() })}
          </Text>
        ) : null}

        <View style={s.chipRow}>
          {dualStatus.source ? (
            <Text style={s.sourceChip}>
              {dualStatus.source.state === "TURNED_IN" ? tShared("source.TURNED_IN") : dualStatus.source.state === "RETURNED" ? tShared("source.RETURNED") : tShared("source.ASSIGNED")}
            </Text>
          ) : (
            <Text style={s.chipMuted}>{t("noSourceStatus", { provider: providerName })}</Text>
          )}
          <Text style={s.practiceChip}>
            {dualStatus.practice.state === "COMPLETE" ? tShared("practice.COMPLETE") : dualStatus.practice.state === "IN_PROGRESS" ? tShared("practice.IN_PROGRESS") : tShared("practice.NOT_STARTED")}
          </Text>
        </View>

        {item.description ? <Text style={s.body}>{item.description}</Text> : null}
        {attachments}

        <Pressable
          onPress={() => void practice(item)}
          disabled={launching}
          accessibilityRole="button"
          accessibilityLabel={t("practiceCta")}
          testID="classwork-item-practice"
          style={[s.cta, launching && s.ctaDisabled]}
        >
          <Text style={s.ctaText}>{launching ? t("practiceStarting") : t("practiceCta")}</Text>
        </Pressable>
        {launchError ? <Text style={s.error} accessibilityRole="alert">{t("practiceFailed")}</Text> : null}

        {item.alternateUrl ? (
          <Pressable
            onPress={() => item.alternateUrl && openExternalLink(item.alternateUrl)}
            accessibilityRole="link"
            accessibilityLabel={t("openIn", { provider: providerName })}
            testID="classwork-item-open-source"
            style={s.sourceButton}
          >
            <Text style={s.sourceButtonText}>{t("openIn", { provider: providerName })}</Text>
          </Pressable>
        ) : null}

        <Text style={s.trust}>{t("trustNote")}</Text>
      </MobileCard>
    );
  };

  return (
    <MobileThemeProvider tone="learner">
      <View style={[s.root, tablet && s.tablet]}>
        {gateElement}
        {detail.status === "loading" ? (
          <MobileState kind="loading" testID="classwork-item-loading" />
        ) : detail.status === "error" && (detail.error?.code === "SVC_404" || detail.error?.code === "NOT_FOUND") ? (
          missingRecord()
        ) : detail.status === "error" ? (
          <MobileState
            kind={detail.error?.code === "FORBIDDEN" || detail.error?.code === "SVC_403" ? "permission" : "unavailable"}
            onRetry={detail.reload}
            testID="classwork-item-unavailable"
          />
        ) : detail.data ? (
          renderDetail(detail.data)
        ) : (
          missingRecord()
        )}
      </View>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  root: { width: "100%", gap: SPACE.md },
  tablet: { maxWidth: 760, alignSelf: "center" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: SPACE.lg },
  stateCard: { width: "100%", maxWidth: 600, alignSelf: "center" },
  detailCard: { width: "100%", maxWidth: 760, alignSelf: "center", gap: SPACE.md },
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink },
  course: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted },
  due: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.muted },
  chipRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.sm },
  sourceChip: { fontFamily: FONT.bodyBold, fontSize: 14, borderRadius: RADIUS.row, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, backgroundColor: C.successWash, color: C.successInk },
  practiceChip: { fontFamily: FONT.bodyBold, fontSize: 14, borderRadius: RADIUS.row, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, backgroundColor: C.primaryWash, color: C.primaryDeep },
  chipMuted: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted },
  body: { fontFamily: FONT.bodyMd, fontSize: 16, lineHeight: 24, color: C.ink },
  attachment: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: SPACE.sm,
    borderWidth: 2, borderRadius: RADIUS.row, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm,
  },
  restrictedAttachment: { borderStyle: "dashed", borderColor: C.border, backgroundColor: C.card },
  standardAttachment: { borderColor: C.border, backgroundColor: C.card },
  attachmentText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.ink, flexShrink: 1 },
  link: { minHeight: Math.max(48, TARGET.min), justifyContent: "center", paddingHorizontal: SPACE.xs },
  linkText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.primaryDeep },
  cta: {
    minHeight: Math.max(48, TARGET.min), backgroundColor: C.actionBg, borderRadius: RADIUS.action,
    alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, borderWidth: 2, borderColor: C.actionBg,
  },
  ctaDisabled: { opacity: 0.55 },
  ctaText: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.actionFg },
  error: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.dangerInk },
  sourceButton: { minHeight: Math.max(48, TARGET.min), borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.action, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm },
  sourceButtonText: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.ink },
  trust: { fontFamily: FONT.bodyMd, fontSize: 12, color: C.muted, textAlign: "center" },
});
