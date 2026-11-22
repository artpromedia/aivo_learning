import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../components/ApprovedType";
import { api } from "@mobile/shared";
import type { LessonRun, Session, MasteryMap, IEP, Report } from "@mobile/shared";
import { useApp, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { SessionList } from "@mobile/components/RoleBits";
import { MobileButton, MobileListRow, MobileState } from "@mobile/components/mobile-foundation";
import { BodyText, MetaText, ResultState, ScreenTitle, StatusBadge } from "@mobile/components/mobile-staff-caregiver";
import { announce, focusOn, useReducedMotion } from "@mobile/features/activation-v2/accessibility/a11y";
import { SESSIONS_PAGE_SIZE, useOlderSessions } from "@mobile/lib/olderSessions";
import { C, FONT, SPACE } from "@mobile/theme";

/**
 * Route entries (their intent objects) on which the parent has picked a
 * learner in the switcher. Weak, so a popped entry is not retained.
 */
const PICKED_ROUTE_ENTRIES = new WeakSet<object>();

export function ParentSessions() {
  const { navigate, setScreen } = useApp();
  const t = useTranslations("mobile.pages.parentSessions");
  const parentId = useSessionUserId();
  const intent = useRouteIntent("sessions");
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { scope, list: learnerList, active: learner, activeId, setActiveLearnerId, mustChoose, noAccess, loading, permitted, can } =
    useGuardianLearners({ permission: "caregiver.schedule.view" });
  const requestedLearnerId = intent?.params.learnerId;
  // A deep link opens on ITS learner; once the parent picks a learner in the
  // switcher, the pick wins for the rest of that route entry. It used to be
  // `requestedLearnerId ?? learner.id`, so a pick moved the highlight but not
  // the sessions shown. The pick is remembered against the intent it was
  // made under, so a new deep link opens on its own learner again. It is kept
  // OUTSIDE component state: opening a session pushes session-review and this
  // screen unmounts, and Back restores the same route entry (the same intent
  // object, navState.goBack); the pick must still win there.
  const [, notePick] = React.useReducer((n: number) => n + 1, 0);
  const picked = !!intent && PICKED_ROUTE_ENTRIES.has(intent);
  const followLink = !!requestedLearnerId && !picked;
  const learnerId = (followLink ? requestedLearnerId : learner?.id) ?? "";
  const shownLearner = followLink ? learnerList.find((l) => l.id === requestedLearnerId) : learner;
  const pickLearner = (id: string) => {
    if (intent) PICKED_ROUTE_ENTRIES.add(intent);
    notePick();
    setActiveLearnerId(id);
  };
  // A deep-linked session belongs to the learner it was opened for. When the
  // parent switches to another learner the seek is cancelled: the new
  // learner's list shows in full and no page of it is fetched looking for
  // the other learner's session (C8). The first resolved learner owns it.
  const linkedSessionId = intent?.params.sessionId;
  const seekOwner = React.useRef<{ sessionId: string; learnerId: string } | null>(null);
  if (!linkedSessionId) seekOwner.current = null;
  else if (learnerId && seekOwner.current?.sessionId !== linkedSessionId) seekOwner.current = { sessionId: linkedSessionId, learnerId };
  const requestedSessionId = linkedSessionId && seekOwner.current?.learnerId === learnerId ? linkedSessionId : undefined;
  // Per-domain caregiver authority (parents own the roster ⇒ every `can` is
  // true). Each read is gated on its OWN key so a suspended/narrowed grant
  // stops the API call BEFORE it is made — not merely hidden after the fetch.
  const canSchedule = permitted;
  const canProgress = can("caregiver.progress.view");
  const canAssignments = can("caregiver.assignments.view");
  const canGoals = can("caregiver.goals.view");
  const canReports = can("caregiver.reports.view");
  const canNotifications = can("caregiver.notifications.receive");
  // One row more than a page is asked for: it says whether older sessions
  // exist (lib/olderSessions). An older family-svc ignores the limit and
  // answers its 20 most recent, which then show with no "older" control.
  const sessions = useData<Session[]>(() => (learnerId && canSchedule ? api.listSessions(learnerId, { limit: SESSIONS_PAGE_SIZE + 1 }) : present<Session[]>([])), [learnerId, canSchedule], []);
  const older = useOlderSessions({
    learnerId,
    // The same gate as the first read: no older page for a caregiver whose
    // schedule permission is off, or before a learner is resolved.
    enabled: !!learnerId && canSchedule,
    firstPage: sessions.status === "success" && sessions.data ? sessions.data : undefined,
    seekId: requestedSessionId,
  });
  const reduceMotion = useReducedMotion(false);
  const endRef = React.useRef<Text>(null);
  const pressedOlder = React.useRef(false);
  // Where screen-reader focus goes when the control it was on goes away
  // during a seek: the searching state, then the found row, the missing
  // state, the bounded message or the error (C8).
  const seekSearchingRef = React.useRef<Text>(null);
  const seekFoundRef = React.useRef<View>(null);
  const seekMissingRef = React.useRef<Text>(null);
  const seekBoundedRef = React.useRef<View>(null);
  const seekErrorRef = React.useRef<View>(null);
  const olderAnnouncement =
    older.seek === "found" && older.paged
      ? t("seekFound")
      : older.status === "loading"
      ? older.seek === "searching" ? t("seekSearching") : t("olderLoading")
      : older.status === "error"
        ? t("olderError")
        : older.seek === "missing" && older.paged
          ? t("seekMissing")
          : older.seek === "bounded"
            ? t("seekBounded", { count: older.rows.length })
            : older.seek === "none" && older.paged && older.lastAdded > 0
              ? `${t("olderLoaded", { count: older.lastAdded })}${older.status === "end" ? ` ${t("olderEnd")}` : ""}`
              : older.seek === "none" && older.paged && older.status === "end"
                ? t("olderEnd")
                : "";
  // Polite status through the platform announcer (the app's a11y helper): one
  // announcement per state change, including two equal-sized pages in a row.
  React.useEffect(() => {
    if (olderAnnouncement) announce(olderAnnouncement);
  }, [olderAnnouncement, older.pages]);
  // When the last page arrives the control goes away; move screen-reader
  // focus to the end-of-list line instead of letting it fall to the top.
  // During a seek there is no end line: the seek effect below places focus.
  React.useEffect(() => {
    if (older.status === "end" && pressedOlder.current && !requestedSessionId) {
      pressedOlder.current = false;
      focusOn(endRef);
    }
  }, [older.status, requestedSessionId]);
  // A press during a seek swaps the control for the searching state, so the
  // element focus was on unmounts: carry focus to what replaces it.
  // Each state is focused once, on arrival: the searching state stays up
  // across several pages and is not re-focused on each one.
  React.useEffect(() => {
    if (!pressedOlder.current || !requestedSessionId) return;
    if (older.seek === "searching") {
      focusOn(seekSearchingRef);
      return;
    }
    pressedOlder.current = false;
    if (older.seek === "found") focusOn(seekFoundRef);
    else if (older.seek === "missing") focusOn(seekMissingRef);
    else if (older.seek === "bounded") focusOn(seekBoundedRef);
    else if (older.seek === "error") focusOn(seekErrorRef);
  }, [older.seek, requestedSessionId]);
  const pressOlder = () => {
    if (older.status === "loading") return;
    pressedOlder.current = true;
    void older.loadOlder({ grant: older.seek === "bounded" });
  };
  const loadingOlder = older.status === "loading";
  const olderControl = older.showControl ? (
    <View style={{ gap: SPACE.sm, alignItems: "center" }}>
      {older.status === "error" ? (
        <View ref={seekErrorRef} accessible>
          <BodyText testID="sessions-older-error" accessibilityRole="alert" style={{ color: C.dangerInk }}>{t("olderError")}</BodyText>
        </View>
      ) : null}
      {/* One element through every state (same position, same component), so
          a screen reader keeps focus on it while a page loads. Under reduced
          motion it is busy without the spinner. */}
      <MobileButton
        label={loadingOlder ? t("olderLoading") : older.status === "error" ? t("olderRetry") : t("olderShow")}
        variant="outline"
        icon={loadingOlder ? undefined : "refresh"}
        loading={loadingOlder && !reduceMotion}
        busy={loadingOlder && reduceMotion}
        onPress={pressOlder}
        testID={loadingOlder ? "sessions-older-loading" : "sessions-older"}
      />
    </View>
  ) : null;
  const olderEnd = older.paged && older.status === "end" && older.seek !== "missing" ? (
    <Text ref={endRef} testID="sessions-older-end" accessible style={styles.end}>{t("olderEnd")}</Text>
  ) : null;
  const runs = useData<LessonRun[]>(() => (learnerId && canSchedule ? api.listLessonRuns(learnerId) : present<LessonRun[]>([])), [learnerId, canSchedule], []);
  const ready = runs.data?.find((r) => r.status === "ready");
  // Web parity (caregiver sessions delegate to the shared caregiver surface which
  // also reads mastery, homework, IEP goals, reports and notification prefs) —
  // each gated on the caregiver's real permission for that domain.
  const mastery = useData<MasteryMap | undefined>(() => (learnerId && canProgress ? api.getMasteryMap(learnerId) : present<MasteryMap | undefined>(undefined)), [learnerId, canProgress], undefined as never);
  const homework = useData<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>(() => (learnerId && canAssignments ? api.listHomework(learnerId) : present<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>([])), [learnerId, canAssignments], []);
  const iep = useData<IEP | undefined>(() => (learnerId && canGoals ? api.getIEPForLearner(learnerId) : present<IEP | undefined>(undefined)), [learnerId, canGoals], undefined as never);
  const reports = useData<Report[]>(() => (learnerId && canReports ? api.listReports(learnerId) : present<Report[]>([])), [learnerId, canReports], []);
  const prefs = useData<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(() => (parentId && canNotifications ? api.getNotificationPreferences(parentId) : present<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(undefined)), [parentId, canNotifications], undefined as never);
  const contextBits = [
    mastery.data?.overallPct != null ? t("masterySummary", { pct: mastery.data.overallPct }) : null,
    homework.data?.length ? t("homeworkSummary", { count: homework.data.length }) : null,
    iep.data?.goals?.length ? t("goalsSummary", { count: iep.data.goals.length }) : null,
    reports.data?.length ? t("reportsSummary", { count: reports.data.length }) : null,
    ((prefs.data as { channels?: { push?: unknown } } | undefined)?.channels?.push ?? prefs.data?.push) ? t("pushOn") : null,
  ].filter(Boolean);

  const openReady = () => {
    if (!ready) return;
    setScreen("learners");
  };

  return (
    <View testID="sessions-root">
      <ScreenTitle
        title={t("title")}
        subtitle={shownLearner ? t("subForLearner", { name: shownLearner.firstName }) : t("sub")}
      />
      <LearnerSwitcher list={learnerList} activeId={followLink ? requestedLearnerId : activeId} onPick={pickLearner} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!learner} permitted={permitted} loading={loading} sectionKey="sessions">
        {contextBits.length ? <MetaText>{contextBits.join(" · ")}</MetaText> : null}
        {ready ? (
          <MobileListRow
            title={ready.title}
            description={t("queuedWith", { tutor: ready.tutorId.charAt(0).toUpperCase() + ready.tutorId.slice(1) })}
            trailing={<StatusBadge label={t("ready")} tone="ok" />}
            onPress={openReady}
            testID="sessions-ready-row"
          />
        ) : null}
        <ResultState<Session[]> r={sessions} isEmpty={(d) => d.length === 0}>
          {() => (
            <View style={{ gap: SPACE.md }}>
              {older.seek === "searching" ? (
                <MobileState key="seek-searching" kind="loading" title={t("seekSearching")} testID="sessions-seek-searching" titleRef={seekSearchingRef} />
              ) : older.seek === "missing" ? (
                // The list ended without the requested session: say so,
                // never an empty list that reads as "no such session".
                <MobileState key="seek-missing" kind="empty" title={t("seekMissing")} reason={t("olderEnd")} testID="sessions-seek-missing" titleRef={seekMissingRef} />
              ) : older.seek === "bounded" || older.seek === "error" ? (
                <>
                  {older.seek === "bounded" ? (
                    <View ref={seekBoundedRef} accessible>
                      <BodyText testID="sessions-seek-bounded">{t("seekBounded", { count: older.rows.length })}</BodyText>
                    </View>
                  ) : null}
                  {olderControl}
                </>
              ) : (
                <>
                  {/* Server order (newest first, a total order), the same as
                      the web Sessions view: an older page appends below,
                      where the control sits, without moving any row already
                      shown. It used to be sorted oldest first on the client,
                      which would have put older pages above the rows being
                      read. */}
                  <SessionList
                    sessions={requestedSessionId ? older.rows.filter((item) => item.id === requestedSessionId) : older.rows}
                    focusRow={requestedSessionId ? { id: requestedSessionId, ref: seekFoundRef } : undefined}
                    onOpen={(e) =>
                      navigate("session-review", {
                        detail: { kind: "learner", id: learnerId, title: shownLearner?.firstName ?? "" },
                        intent: navIntent({
                          canonicalPath: `/parent/learners/${learnerId}/sessions/${encodeURIComponent(e.id)}`,
                          role: "parent",
                          screen: "session-review",
                          params: { learnerId, sessionId: e.id },
                          parentDestination: "sessions",
                        }),
                      })
                    }
                  />
                  {requestedSessionId ? null : olderControl}
                  {requestedSessionId ? null : olderEnd}
                </>
              )}
            </View>
          )}
        </ResultState>
      </ScopeGate>
    </View>
  );
}

const styles = StyleSheet.create({
  end: { color: C.muted, fontFamily: FONT.bodyMd, fontSize: 14, textAlign: "center" },
});
