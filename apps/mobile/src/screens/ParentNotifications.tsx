import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet, AccessibilityInfo, ActivityIndicator } from "react-native";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Notification, MasteryMap, IEP, Session, Report } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { resolveNotificationRouting } from "@mobile/notificationDestination";
import { routeIntentKey } from "@mobile/routeParity";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { useData, present } from "@mobile/useData";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";

import { MobileCard } from "@mobile/components/mobile-foundation";
import { StatusBadge, ResultState } from "@mobile/components/mobile-staff-caregiver";
import { PriorityInbox } from "@mobile/components/home/HomeKit";
import type { HomeTask } from "@/components/home/contract";
import type { Recommendation } from "@/lib/contracts/types";

type Mode = "open" | "amend" | "context" | "decline" | "done";

const relative = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins || 1}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
};

export function ParentNotifications() {
  const { navigate, role } = useApp();
  const t = useTranslations("mobile.pages.parentNotifications");
  const parentId = useSessionUserId();
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { scope, list: learnerList, active: learner, activeId, setActiveLearnerId, mustChoose, noAccess, loading, permitted, can } =
    useGuardianLearners({ permission: "caregiver.notifications.receive" });
  const learnerId = learner?.id ?? "";
  // Per-domain caregiver authority (parents ⇒ all true). Recommendation writes
  // change the learner's plan — a parent-authority action, never a caregiver's.
  const canRecommendations = can("caregiver.recommendations.view");
  const canProgress = can("caregiver.progress.view");
  const canAssignments = can("caregiver.assignments.view");
  const canGoals = can("caregiver.goals.view");
  const canSchedule = can("caregiver.schedule.view");
  const canReports = can("caregiver.reports.view");
  const canRespond = scope !== "caregiver";
  const recs = useData<Recommendation[]>(() => (learner && canRecommendations ? api.listRecommendations(learner.id) : present<Recommendation[]>([])), [learner?.id, canRecommendations], []);
  // G1 aggregate — this screen is the home's "All tasks" destination; the
  // same server-composed task list the web notifications page consumes.
  // Parents only: the aggregate route is guardian-scoped and a narrowed
  // caregiver grant must not trigger it.
  const aggregate = useData<Awaited<ReturnType<typeof api.listParentTasks>>["data"] | null>(
    () => (learnerId && scope !== "caregiver" ? api.listParentTasks(learnerId) : present<null>(null)),
    [learnerId, scope],
    null,
  );
  const notifications = useData<Notification[]>(() => api.listNotifications(), [], []);
  // Web parity (caregiver notifications delegate to the shared caregiver surface,
  // which reads mastery, homework, IEP goals, sessions, reports and notification
  // preferences for the active learner) — each gated on the caregiver's real
  // permission for that domain so a narrowed grant never triggers the call.
  const mastery = useData<MasteryMap | undefined>(() => (learnerId && canProgress ? api.getMasteryMap(learnerId) : present<MasteryMap | undefined>(undefined)), [learnerId, canProgress], undefined as never);
  const homework = useData<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>(() => (learnerId && canAssignments ? api.listHomework(learnerId) : present<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>([])), [learnerId, canAssignments], []);
  const iep = useData<IEP | undefined>(() => (learnerId && canGoals ? api.getIEPForLearner(learnerId) : present<IEP | undefined>(undefined)), [learnerId, canGoals], undefined as never);
  const sessions = useData<Session[]>(() => (learnerId && canSchedule ? api.listSessions(learnerId) : present<Session[]>([])), [learnerId, canSchedule], []);
  const reports = useData<Report[]>(() => (learnerId && canReports ? api.listReports(learnerId) : present<Report[]>([])), [learnerId, canReports], []);
  const prefs = useData<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(() => (parentId && permitted ? api.getNotificationPreferences(parentId) : present<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(undefined)), [parentId, permitted], undefined as never);
  const [markBusy, setMarkBusy] = React.useState(false);
  const [markAllFailed, setMarkAllFailed] = React.useState(false);
  // Per-row pending / failed mark-read state (F24): a tap shows progress
  // immediately and a failed write keeps the unread tag with an inline retry.
  const [rowBusy, setRowBusy] = React.useState<string | null>(null);
  const [rowFailed, setRowFailed] = React.useState<Set<string>>(new Set());
  // Last route intent this screen dispatched. A double tap on the same row —
  // or a second tap while the first navigation is still settling — must open
  // the destination ONCE, so the identical intent is dropped (same key the
  // nav stack uses to collapse duplicate deep links).
  const lastIntentKey = React.useRef<string | null>(null);

  const openDestination = React.useCallback(
    (n: Notification) => {
      const routing = resolveNotificationRouting(role, n.destination, "internal_link");
      if (routing.status === "informational" || routing.status === "malformed") return;
      const { intent } = routing;
      const key = routeIntentKey(intent);
      if (lastIntentKey.current === key) return;
      lastIntentKey.current = key;
      // wrong_role / unsupported carry a link-recovery intent: the shell says
      // so explicitly rather than dropping the tap or opening someone else's
      // surface. A match navigates to the EXACT resource the row names, with
      // the row's own learner as context — never the active picker learner.
      navigate(intent.screen, {
        intent,
        detail: intent.learnerContext
          ? { kind: "learner", id: intent.learnerContext, title: "" }
          : undefined,
      });
    },
    [navigate, role],
  );

  const markRowRead = React.useCallback(
    async (n: Notification) => {
      if (rowBusy === n.id) return;
      setRowBusy(n.id);
      setRowFailed((prev) => {
        const next = new Set(prev);
        next.delete(n.id);
        return next;
      });
      const res = await api.markNotificationRead([n.id]);
      setRowBusy(null);
      if (res.status === "success") {
        AccessibilityInfo.announceForAccessibility(t("announceMarkedRead"));
        notifications.reload();
      } else {
        setRowFailed((prev) => new Set(prev).add(n.id));
        AccessibilityInfo.announceForAccessibility(t("announceMarkFailed"));
      }
    },
    [rowBusy, notifications, t],
  );
  const contextBits = [
    mastery.data?.overallPct != null ? t("masteryPct", { pct: mastery.data.overallPct }) : null,
    homework.data?.length ? t("homeworkCount", { count: homework.data.length }) : null,
    iep.data?.goals?.length ? t("goalsCount", { count: iep.data.goals.length }) : null,
    sessions.data?.length ? t("sessionsCount", { count: sessions.data.length }) : null,
    reports.data?.length ? t("reportsCount", { count: reports.data.length }) : null,
    ((prefs.data as { channels?: { push?: unknown } } | undefined)?.channels?.push ?? prefs.data?.push) ? t("pushOn") : null,
  ].filter(Boolean);

  return (
    <View testID="notif-root">
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{learner ? t("subWithLearner", { name: learner.firstName }) : t("sub")}</Text>
      <LearnerSwitcher list={learnerList} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!learner} permitted={permitted} loading={loading} sectionKey="notifications">
      {contextBits.length ? <Text style={s.strip}>{contextBits.join(" · ")}</Text> : null}
      {scope !== "caregiver" && learnerId ? (
        <View style={{ marginBottom: 14 }}>
          <AllTasksList aggregate={aggregate} learnerId={learnerId} />
        </View>
      ) : null}
      {canRecommendations ? (
        <>
          <Text style={s.section}>{t("recommendations")}</Text>
          <ResultState<Recommendation[]> r={recs} isEmpty={(d) => !d || d.length === 0}>
            {(list) => <View style={{ gap: SPACE.md }}>{list.map((rec) => <RecCard key={rec.id} rec={rec} canRespond={canRespond} learnerName={learner?.firstName ?? ""} />)}</View>}
          </ResultState>
        </>
      ) : null}
      <View style={s.sectionRow}>
        <Text style={[s.section, { marginTop: 18 }]}>{t("otherUpdates")}</Text>
        {(notifications.data ?? []).some((n) => !n.read) ? (
          <Pressable
            onPress={async () => {
              // Real server write: readAt is flipped in comms-svc, then the
              // list re-reads — the dot never clears on a failed write. The
              // failure is VISIBLE (banner + announce), never silent (F24).
              if (markBusy) return;
              setMarkBusy(true);
              setMarkAllFailed(false);
              const res = await api.markNotificationRead({ all: true });
              setMarkBusy(false);
              if (res.status === "success") {
                AccessibilityInfo.announceForAccessibility(t("announceAllMarkedRead"));
                notifications.reload();
              } else {
                setMarkAllFailed(true);
                AccessibilityInfo.announceForAccessibility(t("announceMarkFailed"));
              }
            }}
            disabled={markBusy}
            accessibilityRole="button"
            accessibilityState={{ busy: markBusy }}
            style={s.markAll}
          >
            <Text style={s.markAllText}>{markBusy ? t("marking") : t("markAllRead")}</Text>
          </Pressable>
        ) : null}
      </View>
      {markAllFailed ? (
        <View style={s.failBanner} accessibilityRole="alert">
          <Text style={s.failBannerText}>{t("markAllFailed")}</Text>
        </View>
      ) : null}
      <ResultState<Notification[]> r={notifications} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {list.map((n) => {
              const navigable = n.destination?.kind !== "none" && !!n.destination?.path;
              const busy = rowBusy === n.id;
              const failed = rowFailed.has(n.id);
              const accessibilityLabel = n.read ? n.text : t("unreadLabel", { text: n.text });
              const cardBody = (
                <MobileCard testID={`notif-row-${n.id}`}>
                  <View style={s.notifRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle}>{n.text}</Text>
                      <Text style={s.rowSub}>{relative(n.at)}</Text>
                      {!navigable ? (
                        <Text testID={`notif-row-${n.id}-notice`} style={s.rowSub}>
                          {t("noDestination")}
                        </Text>
                      ) : null}
                    </View>
                    <View style={s.notifStatus}>
                      {busy ? (
                        !n.read ? (
                          <View testID={`notif-row-${n.id}-unread`}>
                            <ActivityIndicator size="small" color={C.primary} />
                          </View>
                        ) : (
                          <ActivityIndicator size="small" color={C.primary} />
                        )
                      ) : !n.read ? (
                        <View testID={`notif-row-${n.id}-unread`}>
                          <StatusBadge label={t("unread")} tone="warn" />
                        </View>
                      ) : null}
                    </View>
                  </View>
                  {failed ? (
                    <View style={s.rowFailRow}>
                      <Text style={s.rowFailText}>{t("markFailed")}</Text>
                      <Pressable
                        onPress={() => void markRowRead(n)}
                        accessibilityRole="button"
                        accessibilityLabel={t("retryMark", { text: n.text })}
                        style={s.retryBtn}
                      >
                        <Text testID={`notif-row-${n.id}-retry`} style={s.retryBtnText}>{t("retry")}</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </MobileCard>
              );
              if (navigable) {
                return (
                  <Pressable
                    testID={`notif-row-${n.id}-open`}
                    key={n.id}
                    onPress={() => {
                      // Navigation and mark-read are INDEPENDENT: the row opens
                      // its exact destination whether or not the read write
                      // succeeds, and a failed write leaves a retry behind
                      // instead of swallowing the tap (F24/F25).
                      if (!n.read) void markRowRead(n);
                      openDestination(n);
                    }}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityState={{ busy }}
                    accessibilityLabel={accessibilityLabel}
                    accessibilityHint={t("rowHint")}
                  >
                    {cardBody}
                  </Pressable>
                );
              }
              return (
                <Pressable
                  testID={`notif-row-${n.id}-mark-read`}
                  key={n.id}
                  onPress={() => {
                    if (!n.read) void markRowRead(n);
                  }}
                  disabled={busy || n.read}
                  accessibilityRole="button"
                  accessibilityState={{ busy }}
                  accessibilityLabel={accessibilityLabel}
                >
                  {cardBody}
                </Pressable>
              );
            })}
          </View>
        )}
      </ResultState>
      </ScopeGate>
    </View>
  );
}

function RecCard({ rec, canRespond, learnerName }: { rec: Recommendation; canRespond: boolean; learnerName: string }) {
  const t = useTranslations("mobile.pages.parentNotifications");
  // The shared parent vocabulary for what a row stores and how it was decided — the same
  // keys the web inbox renders, so a row reads the same on both surfaces.
  const tp = useTranslations("parent.notifications");
  const errorText = useErrorText();
  // A card starts in the state its ROW is in (Recommendation.status ← brain_recommendations
  // .status): a row the server already decided renders as decided, never as an open card
  // whose actions the respond route would answer with 409. Only a pending row opens.
  const [mode, setMode] = React.useState<Mode>(rec.status === "pending" ? "open" : "done");
  // proposedChange is null when the row stores no before/after; only a row with a proposed
  // value (`to`) can be amended — there is nothing to edit otherwise.
  const proposedTo = rec.proposedChange?.to ?? null;
  const proposedFrom = rec.proposedChange?.from ?? null;
  const [value, setValue] = React.useState(proposedTo ?? "");
  const [context, setContext] = React.useState("");
  const [status, setStatus] = React.useState<string | null>(null);
  // How a row that arrived decided was decided (Recommendation.status / amendedValue).
  const decidedLabel =
    rec.status === "applied" ? tp("appliedLabel", { learner: learnerName })
      : rec.status === "amended" && rec.amendedValue !== null ? tp("amendedLabel", { learner: learnerName, value: rec.amendedValue })
        : rec.status === "amended" ? tp("amendedLabelNoValue", { learner: learnerName })
          : rec.status === "context_added" ? tp("contextAddedLabel", { learner: learnerName })
            : rec.status === "declined" ? tp("declinedLabel")
              : null;
  // F26: actions disable while a response is in flight, and a failure keeps
  // the chosen mode with an explicit Try again + accessibility announcement.
  const [busy, setBusy] = React.useState(false);
  const [lastAttempt, setLastAttempt] = React.useState<{
    decision: "applied" | "amended" | "context_added" | "declined";
    amended?: string;
  } | null>(null);

  const respond = async (decision: "applied" | "amended" | "context_added" | "declined", amended?: string) => {
    if (busy) return;
    setBusy(true);
    setLastAttempt(null);
    const res = await api.respondToRecommendation(rec.learnerId, rec.id, decision, amended, rec.type);
    setBusy(false);
    if (res.status === "success") {
      setStatus(decision.replace("_", " "));
      setMode("done");
      AccessibilityInfo.announceForAccessibility(t("announceRespSaved"));
    } else {
      setStatus(errorText(res.error, t("saveRespFailed")));
      setLastAttempt({ decision, amended });
      AccessibilityInfo.announceForAccessibility(t("saveRespFailed"));
    }
  };

  return (
    <MobileCard>
      <View style={s.recHead}>
        <StatusBadge label={rec.category} tone="info" />
        {/* evidence ← source_signals / evidence jsonb; null = nothing recorded. */}
        <Text style={s.evidence}>{rec.evidence ?? tp("noEvidence")}</Text>
      </View>
      <Text style={s.cardTitle}>{rec.title}</Text>
      <Text style={s.body}>{rec.summary}</Text>
      <View style={s.change}>
        <Text style={s.changeLabel}>{t("change")}</Text>
        {/* Only what the row stores: both sides, one side, or an honest "none" — never an
            invented pair. */}
        <Text style={s.changeText}>
          {proposedFrom !== null && proposedTo !== null
            ? tp("change", { from: proposedFrom, to: proposedTo })
            : proposedTo !== null
              ? tp("changeTo", { to: proposedTo })
              : proposedFrom !== null
                ? tp("changeFrom", { from: proposedFrom })
                : tp("noProposedChange")}
        </Text>
      </View>

      {/* Responding to a recommendation edits the learner's plan — a parent /
          guardian authority action. Caregivers (canRespond=false) get the same
          recommendation VISIBILITY but no plan-editing controls. */}
      {!canRespond ? (
        <Text style={s.readOnly}>{t("readOnlyNotice")}</Text>
      ) : null}

      {canRespond && mode === "open" ? (
        <View style={s.actions}>
          <Pressable disabled={busy} accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} onPress={() => void respond("applied")} style={[s.action, s.primary, busy && s.busyAction]}><Text style={s.primaryText}>{busy ? t("saving") : t("accept")}</Text></Pressable>
          {proposedTo !== null ? (
            <Pressable disabled={busy} accessibilityRole="button" onPress={() => setMode("amend")} style={[s.action, busy && s.busyAction]}><Text style={s.actionText}>{t("amend")}</Text></Pressable>
          ) : null}
          <Pressable disabled={busy} accessibilityRole="button" onPress={() => setMode("context")} style={[s.action, busy && s.busyAction]}><Text style={s.actionText}>{t("context")}</Text></Pressable>
          <Pressable disabled={busy} accessibilityRole="button" onPress={() => setMode("decline")} style={[s.action, busy && s.busyAction]}><Text style={s.actionText}>{t("decline")}</Text></Pressable>
        </View>
      ) : null}

      {canRespond && mode === "amend" ? (
        <View style={{ marginTop: SPACE.md }}>
          <TextInput value={value} onChangeText={setValue} editable={!busy} style={s.input} />
          <Pressable disabled={busy} accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} onPress={() => void respond("amended", value.trim())} style={[s.action, s.primary, { marginTop: 10 }, busy && s.busyAction]}><Text style={s.primaryText}>{busy ? t("saving") : t("saveAmendment")}</Text></Pressable>
        </View>
      ) : null}

      {canRespond && mode === "context" ? (
        <View style={{ marginTop: SPACE.md }}>
          <TextInput value={context} onChangeText={setContext} editable={!busy} style={[s.input, s.multiline]} multiline placeholder={t("addContext")} placeholderTextColor={C.slateMutedLight} />
          <Pressable disabled={busy} accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} onPress={() => void respond("context_added", context.trim() || undefined)} style={[s.action, s.primary, { marginTop: 10 }, busy && s.busyAction]}><Text style={s.primaryText}>{busy ? t("saving") : t("sendContext")}</Text></Pressable>
        </View>
      ) : null}

      {canRespond && mode === "decline" ? (
        <View style={s.actions}>
          <Pressable disabled={busy} accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} onPress={() => void respond("declined")} style={[s.action, s.danger, busy && s.busyAction]}><Text style={s.dangerText}>{busy ? t("saving") : t("confirmDecline")}</Text></Pressable>
          <Pressable disabled={busy} accessibilityRole="button" onPress={() => setMode("open")} style={[s.action, busy && s.busyAction]}><Text style={s.actionText}>{t("cancel")}</Text></Pressable>
        </View>
      ) : null}

      {status ? <Text style={mode === "done" ? s.saved : s.error}>{mode === "done" ? t("savedStatus", { status }) : status}</Text> : null}
      {/* A row decided before this session: the recorded decision, no actions. */}
      {mode === "done" && status === null && decidedLabel ? <Text style={s.saved}>{decidedLabel}</Text> : null}
      {/* Failure keeps the chosen mode; Try again re-sends the SAME decision (F26). */}
      {canRespond && lastAttempt && mode !== "done" ? (
        <Pressable
          disabled={busy}
          onPress={() => void respond(lastAttempt.decision, lastAttempt.amended)}
          accessibilityRole="button"
          accessibilityLabel={t("tryAgain")}
          style={[s.action, { marginTop: SPACE.sm, alignSelf: "flex-start" }, busy && s.busyAction]}
        >
          <Text style={s.actionText}>{busy ? t("saving") : t("tryAgain")}</Text>
        </Pressable>
      ) : null}
    </MobileCard>
  );
}

const s = StyleSheet.create({
  sectionRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  markAll: { marginTop: 18, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: 6 },
  markAllText: { fontWeight: "800", fontSize: 12, color: C.primary },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: 14, lineHeight: 19 },
  strip: { fontSize: 12, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 14 },
  section: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink, marginBottom: 10 },
  notifRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  notifStatus: { alignItems: "flex-end" },
  rowTitle: { fontWeight: "800", color: C.ink, fontSize: 14 },
  rowSub: { color: C.muted, fontSize: 12, marginTop: 2 },
  recHead: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, justifyContent: "space-between" },
  evidence: { flex: 1, color: C.muted, fontSize: 12, textAlign: "right", fontWeight: "600" },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, marginTop: 10 },
  body: { color: C.muted, fontSize: 14, lineHeight: 18, marginTop: SPACE.xs },
  change: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: C.slateBorderSoft, borderRadius: RADIUS.md, padding: 11, marginTop: SPACE.md },
  changeLabel: { color: C.muted, fontWeight: "800", fontSize: 12 },
  changeText: { flex: 1, color: C.ink, fontWeight: "800", textAlign: "right" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, marginTop: SPACE.md },
  action: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 10, backgroundColor: C.card },
  primary: { backgroundColor: C.primary, borderColor: C.primary },
  danger: { borderColor: C.dangerBorder, backgroundColor: C.dangerWash },
  actionText: { color: C.ink, fontWeight: "800" },
  primaryText: { color: C.white, fontWeight: "800" },
  dangerText: { color: C.dangerInk, fontWeight: "800" },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 13, minHeight: 46, color: C.ink, fontWeight: "700" },
  multiline: { minHeight: 82, paddingTop: SPACE.md, textAlignVertical: "top" },
  saved: { color: C.teal, fontWeight: "800", marginTop: 10 },
  error: { color: C.dangerInk, fontWeight: "800", marginTop: 10 },
  readOnly: { color: C.muted, fontSize: 12, fontStyle: "italic", marginTop: SPACE.md },
  busyAction: { opacity: 0.55 },
  failBanner: { backgroundColor: C.dangerWash, borderColor: C.dangerBorder, borderWidth: 1, borderRadius: RADIUS.md, padding: 10, marginBottom: 10 },
  failBannerText: { color: C.dangerInk, fontWeight: "800", fontSize: 12 },
  rowFailRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: SPACE.sm, gap: SPACE.sm },
  rowFailText: { color: C.dangerInk, fontWeight: "800", fontSize: 12, flex: 1 },
  retryBtn: { borderWidth: 1, borderColor: C.dangerBorder, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: SPACE.xs },
  retryBtnText: { color: C.dangerInk, fontWeight: "800", fontSize: 12 },
});

/* ------------------------------------------------------------------ */
/* All tasks — the G1 aggregate (the home inbox's "All tasks" target)  */
/* ------------------------------------------------------------------ */

function AllTasksList({
  aggregate,
  learnerId,
}: {
  aggregate: ReturnType<typeof useData<Awaited<ReturnType<typeof api.listParentTasks>>["data"] | null>>;
  learnerId: string;
}) {
  const tp = useTranslations("parent.home");
  const { navigate } = useApp();
  const data = aggregate.status === "success" ? aggregate.data : null;
  const rows = data?.tasks ?? [];
  // No false all-clear: a failed aggregate read or ANY not-ok source means
  // the task state is unknown (doc 13).
  const degraded =
    aggregate.status === "error" || (data?.sources ?? []).some((src) => !src.ok);

  // Localize with the SAME parent.home vocabulary the home inbox uses, and
  // map each typed row onto its native destination.
  const SCREEN: Record<string, string> = {
    iep_signature: "iep-review",
    assessment: "onboarding",
    brain: "brain",
    recommendation: "brain",
    session: "sessions",
    message: "messages",
  };
  const tasks: HomeTask[] = rows.map((row) => {
    const base = { id: row.id, category: row.category as HomeTask["category"], screen: SCREEN[row.type] ?? "notifications" };
    switch (row.type) {
      case "iep_signature":
        return {
          ...base,
          icon: "notes",
          title: tp("iepSignature.title"),
          context: tp("iepSignature.waiting", { count: Number(row.params?.count ?? 1) }),
          statusChip: tp("iepSignature.chip"),
          actionLabel: tp("iepSignature.cta"),
        };
      case "assessment":
        return { ...base, icon: "home", title: tp("inbox.rebaseline"), context: row.context, actionLabel: tp("inbox.start") };
      case "recommendation":
        return {
          ...base,
          icon: "brain",
          title: tp("inbox.recommendation", { title: row.title ?? "" }),
          context: row.context,
          actionLabel: tp("inbox.seeWhy"),
        };
      case "session":
        return { ...base, icon: "calendar", title: tp("inbox.sessionToday", { title: row.title ?? "" }), actionLabel: tp("inbox.see") };
      case "message":
        return {
          ...base,
          icon: "messages",
          title: tp("inbox.message", { name: String(row.params?.name ?? "") }),
          context: row.context,
          actionLabel: tp("inbox.reply"),
        };
      default:
        return { ...base, icon: "brain", title: row.title ?? "", context: row.context, actionLabel: tp("inbox.open") };
    }
  });

  return (
        <PriorityInbox
          flat
          tasks={tasks}
      pending={aggregate.status === "loading"}
      visibleCount={Math.max(tasks.length, 1)}
      onOpenTask={(task) => {
        if (!task.screen) return;
        const learnerScoped = new Set(["brain", "learner-detail", "onboarding", "iep-review"]);
        navigate(
          task.screen,
          learnerScoped.has(task.screen)
            ? { detail: { kind: "learner", id: learnerId, title: "" } }
            : undefined,
        );
      }}
      degraded={
        degraded
          ? { message: tp("inbox.sourcesUnavailable"), onRetry: aggregate.reload }
          : undefined
      }
    />
  );
}
