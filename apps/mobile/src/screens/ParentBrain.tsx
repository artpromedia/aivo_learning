import * as React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { BrainTask, TaskCenter } from "@/lib/api/main-brain";
import { useApp, useLearnerApiId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Loading, ErrorState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";
import { navIntent, resolveDeepRoute } from "@mobile/routeParity";
import { BrainInsights } from "@mobile/screens/BrainInsights";

/**
 * Parent Main Brain view (design handoff MB-11 — the mobile twin of the web
 * /parent/learners/[learnerId]/brain page). The durable task center (BD-12:
 * server-persisted rows with read/complete lifecycle — never deleted, a
 * failed delivery is shown, not hidden) above the same findings + evidence
 * panels the professionals see, projected for the parent relationship by
 * the server. Decisions stay on the recommendation surfaces; nothing here
 * fabricates state the services didn't persist.
 */

function TaskRow({ task, onChanged }: { task: BrainTask; onChanged: () => void }) {
  const t = useTranslations("mobile.pages.parentBrain");
  const { role, navigate } = useApp();
  const [busy, setBusy] = React.useState(false);
  const unread = !task.readAt;

  const open = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (unread) await api.markBrainTaskRead(task.id);
      // Navigate through the SAME parity router deep links use, so a task
      // can only land on a declared, role-scoped screen.
      const path = task.deepLink?.path;
      if (path) {
        const resolved = resolveDeepRoute(role, path.split("/").filter(Boolean), { source: "internal_link" });
        // Only a real same-role match navigates; wrong-role/unsupported task
        // links stay put (server-composed tasks should never carry them).
        if (resolved && resolved.status === "match") {
          const { intent } = resolved;
          navigate(intent.screen, {
            intent,
            detail: intent.learnerContext ? { kind: "learner", id: intent.learnerContext, title: task.title } : undefined,
          });
          return;
        }
      }
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const complete = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.completeBrainTask(task.id);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={st.task}>
      <View style={st.taskHead}>
        {task.escalatedAt ? <Tag label={t("escalated")} tone="warn" /> : null}
        {task.priority === "high" ? <Tag label={t("priorityHigh")} tone="warn" /> : null}
        {task.status === "failed" ? <Tag label={t("deliveryFailed")} tone="warn" /> : null}
        {unread ? <View style={st.unreadDot} /> : null}
      </View>
      <Text style={[st.taskTitle, unread && st.taskTitleUnread]}>{task.title}</Text>
      <Text style={st.taskBody}>{task.body}</Text>
      <View style={st.taskActions}>
        <Pressable onPress={open} accessibilityRole="button" style={st.action}>
          <Text style={st.actionText}>{t("open")}</Text>
        </Pressable>
        {task.status !== "completed" ? (
          <Pressable onPress={complete} accessibilityRole="button" style={st.action}>
            <Text style={st.actionText}>{t("markDone")}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function ParentBrain({ tablet }: { tablet?: boolean }) {
  void tablet;
  const t = useTranslations("mobile.pages.parentBrain");
  const tb = useTranslations("mobile.pages.brainCloneWatch");
  const { role, detail, navigate } = useApp();
  const learnerApiId = useLearnerApiId();
  const center = useData<TaskCenter | null>(() => api.listBrainTasks("active"), [], null);

  // Entry into the Virtual Brain Control Center (parent lens only — the web
  // brain-profile route exists only under /parent). Same intent shape a deep
  // link would produce, so tap and URL stay on one code path.
  const learnerId = detail?.kind === "learner" ? detail.id : (learnerApiId ?? "");
  const openBrainProfile = () =>
    navigate("brain-profile", {
      detail: detail?.kind === "learner" ? detail : { kind: "learner", id: learnerId, title: "" },
      intent: navIntent({
        canonicalPath: `/parent/learners/${learnerId}/brain-profile`,
        role: "parent",
        screen: "brain-profile",
        params: { learnerId },
        parentDestination: "brain",
      }),
    });

  return (
    <ScrollView contentContainerStyle={st.scroll}>
      <View style={st.header}>
        <Text style={st.title}>{t("title")}</Text>
        <Text style={st.subtitle}>{t("subtitle")}</Text>
      </View>

      {role === "parent" && learnerId ? (
        <Pressable onPress={openBrainProfile} accessibilityRole="button" style={st.profileLink}>
          <Text style={st.profileLinkText}>{tb("reviewCorrect")}</Text>
        </Pressable>
      ) : null}

      <Card style={st.section}>
        <View style={st.sectionHead}>
          <Text style={st.sectionTitle}>{t("tasksTitle")}</Text>
          {center.status === "success" && center.data ? (
            <Text style={st.counts}>
              {t("counts", {
                unread: center.data.unreadCount,
                escalated: center.data.escalatedCount,
              })}
            </Text>
          ) : null}
        </View>
        {center.status === "loading" ? (
          <Loading />
        ) : center.status === "error" ? (
          <ErrorState onRetry={center.reload} />
        ) : !center.data || center.data.tasks.length === 0 ? (
          <Text style={st.empty}>{t("noTasks")}</Text>
        ) : (
          center.data.tasks.map((task) => (
            <TaskRow key={task.id} task={task} onChanged={center.reload} />
          ))
        )}
      </Card>

      <BrainInsights embedded />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  scroll: { padding: 14, paddingBottom: 40, gap: 12 },
  header: { gap: 2 },
  title: { fontFamily: FONT.adultBold, fontSize: 19, color: C.ink },
  subtitle: { fontFamily: FONT.adult, fontSize: 12.5, color: C.muted },
  section: { padding: 14, gap: 10 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontFamily: FONT.adultBold, fontSize: 13, color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  counts: { fontFamily: FONT.adult, fontSize: 11.5, color: C.muted },
  empty: { fontFamily: FONT.adult, fontSize: 12.5, color: C.muted },
  task: { gap: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.slateBorder, paddingTop: 10 },
  taskHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary },
  taskTitle: { fontFamily: FONT.adult, fontSize: 14.5, color: C.ink },
  taskTitleUnread: { fontFamily: FONT.adultBold },
  taskBody: { fontFamily: FONT.adult, fontSize: 12.5, color: C.muted, lineHeight: 18 },
  taskActions: { flexDirection: "row", gap: 14, marginTop: 2 },
  action: { paddingVertical: 6, borderRadius: RADIUS.pill },
  actionText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.primaryDeep },
  profileLink: { alignSelf: "flex-start", borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8 },
  profileLinkText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.primaryDeep },
});
