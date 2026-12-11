import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, TARGET, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TaskRequestRecord } from "@mobile/shared";
import { hasUnreadableKinds, tasksOfKind, unreadableFeed, type RoleTask, type RoleTaskFeed } from "@aivo/role-tasks";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { present, useData } from "@mobile/useData";
import { getCompleteRoleTaskFeed } from "@mobile/lib/roleTaskPagination";
import { useTranslations } from "@mobile/i18n";
import { MobileField, MobileState } from "@mobile/components/mobile-foundation";
import { isPermissionError } from "@mobile/components/mobile-staff-caregiver";
import { resolveTaskAction } from "@/components/home/task-actions";
import { navIntent } from "@mobile/routeParity";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";
import { DirArrow } from "@mobile/components/DirArrow";

/**
 * Caregiver Tasks (D05 mobile parity, 2026-09-17 handoff) — the respond
 * flow for the durable task feed (GL-F08 / R19).
 *
 * The screen renders the caregiver's REAL feed with its coverage verdicts:
 * an unreadable kind shows as "couldn't check", never as "all caught up".
 * An `observation_requested` card completes by TWO authoritative writes in
 * order — createObservation (the contribution, attributed to the caregiver
 * and joining the learner's evidence) then completeTaskRequest (recipient-
 * only, idempotent, clears the card). Scope note: this surface carries no
 * billing, privacy or clinical-notes actions — those are not caregiver
 * surfaces.
 */
export function CaregiverTasks({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("mobile.pages.caregiverTasks");
  const hc = useTranslations("home.common");
  const { navigate, activeLearnerId } = useApp();
  const [allLearners, setAllLearners] = React.useState(false);
  const openTask = (task: RoleTask) => {
    const action = resolveTaskAction(task);
    if (action.status !== "ok") return action;
    // Route-intent contract (audit check 7): the CTA's canonical path is
    // restated here from the literal templates the caregiver feed's three
    // destinations instantiate (ROLE_TASK_ACTION_DESTINATIONS via
    // createRoleTaskAction) — byte-identical to action.href, but statically
    // auditable against the caregiver parity table. Every id below was
    // already validated by resolveTaskAction (status "ok" guarantees it).
    const p = action.native.params;
    let href = action.href;
    if (action.actionId === "respond_observation") {
      href = `/caregiver/observations/respond/${encodeURIComponent(p.requestId ?? "")}?learner=${encodeURIComponent(p.learnerId ?? "")}`;
    } else if (action.actionId === "open_assignment") {
      href = `/caregiver/assignments?learner=${encodeURIComponent(p.learnerId ?? "")}&assignment=${encodeURIComponent(p.assignmentId ?? "")}`;
    } else if (action.actionId === "open_schedule") {
      href = `/caregiver/sessions?learner=${encodeURIComponent(p.learnerId ?? "")}&session=${encodeURIComponent(p.sessionId ?? "")}`;
    }
    navigate(action.native.screen, {
      intent: navIntent({
        canonicalPath: href,
        role: "caregiver",
        screen: action.native.screen,
        params: action.native.params,
        query: action.native.query,
      }),
    });
    return action;
  };
  // D05/B12 deep link (web /caregiver/observations/respond/[requestId]):
  // the intent names the EXACT request — its card renders first, and a
  // request the feed no longer lists gets the safe not-available state
  // instead of silently showing everyone else's cards.
  const intent = useRouteIntent("tasks");
  const focusRequestId = intent?.params.requestId ?? null;
  const learnerScope = intent?.params.learnerId ?? activeLearnerId ?? null;
  const feed = useData<RoleTaskFeed>(
    () => allLearners ? getCompleteRoleTaskFeed("caregiver") : learnerScope ? getCompleteRoleTaskFeed("caregiver", learnerScope) : present(unreadableFeed("caregiver", "learner_not_selected")),
    [learnerScope, allLearners],
    unreadableFeed("caregiver", "not loaded yet"),
  );
  // The deep-linked request's own record (same read the web respond flow
  // makes): it carries the requester's note, and its absence is the server
  // truth that the request is no longer this viewer's to answer.
  const received = useData<TaskRequestRecord[]>(
    () => api.listTaskRequests("received"),
    [focusRequestId, learnerScope, allLearners],
    [],
  );

  if (feed.status === "loading") {
    return (
      <View>
        <Text style={s.title}>{t("title")}</Text>
        <MobileState kind="loading" title={t("title")} />
      </View>
    );
  }
  if (feed.status === "error") {
    return (
      <View>
        <Text style={s.title}>{t("title")}</Text>
        <MobileState
          kind={isPermissionError(feed.error?.code) ? "permission" : "unavailable"}
          title={t("title")}
          onRetry={feed.reload}
        />
      </View>
    );
  }

  const data = feed.data ?? unreadableFeed("caregiver", "not loaded yet");
  const allObservationAsks = tasksOfKind(data, "observation_requested");
  // The deep-linked request's card first; the rest keep their feed order.
  const observationAsks = focusRequestId
    ? [...(allObservationAsks ?? [])].sort((a, b) =>
        (b.subjectId === focusRequestId ? 1 : 0) - (a.subjectId === focusRequestId ? 1 : 0),
      )
    : allObservationAsks;
  // Server truth for the named request (same read as the web respond flow):
  // not listed for this viewer (withdrawn, completed elsewhere, access ended)
  // → the safe not-available state, with no other child's data implied.
  const focusedRequest =
    focusRequestId && received.status === "success"
      ? ((received.data ?? []).find((r) => String(r.id) === focusRequestId) ?? null)
      : null;
  const focusMissing = focusRequestId !== null && received.status === "success" &&
    (!focusedRequest || focusedRequest.kind !== "observation_requested" ||
      focusedRequest.status === "WITHDRAWN" || focusedRequest.status === "COMPLETED" ||
      (learnerScope && focusedRequest.learnerId !== learnerScope));
  const availableAsks = (observationAsks ?? []).flatMap(task => {
    const row = received.status === "success" && received.data?.find(r =>
      r.id === task.subjectId && r.learnerId === task.learnerId && r.kind === "observation_requested" &&
      (r.status === "REQUESTED" || r.status === "EXPIRED"));
    return row && !focusMissing ? [{ task, row }] : [];
  });
  const hideOtherTasks = Boolean(focusRequestId && (received.status !== "success" || focusMissing));
  const sharedToday = hideOtherTasks ? [] : tasksOfKind(data, "shared_assignment_today");
  const upcoming = hideOtherTasks ? [] : tasksOfKind(data, "upcoming_session");
  const anyTasks =
    availableAsks.length + (sharedToday?.length ?? 0) + (upcoming?.length ?? 0) > 0;

  return (
    <View style={{ maxWidth: tablet ? 640 : undefined, width: "100%" }}>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("lead")}</Text>
      <Text style={s.sub}>{hc("tasksAcrossAllLearners")}</Text>
      <Pressable
        testID="caregiver-tasks-scope"
        accessibilityRole="button"
        accessibilityState={{ selected: allLearners }}
        onPress={() => setAllLearners((value) => !value)}
      >
        <Text style={s.scopeNote}>{allLearners ? t("activeLearner") : t("allLearners")}</Text>
      </Pressable>

      {/* Coverage honesty: a kind that could not be read is said out loud —
          this screen never renders "all caught up" over a failed read. */}
      {hasUnreadableKinds(data) ? (
        <View style={s.degraded} accessibilityRole="alert">
          <Text style={s.degradedText}>◌ {t("partialUnavailable")}</Text>
          <Pressable onPress={feed.reload} accessibilityRole="button" hitSlop={8}>
            <Text style={s.degradedRetry}>{t("retry")}</Text>
          </Pressable>
        </View>
      ) : null}

      {focusMissing ? (
        <View style={[s.card]} accessibilityRole="alert" testID="caregiver-tasks-request-missing">
          <Text style={s.cardHead}>○ {t("requestNotAvailableTitle")}</Text>
          <Text style={s.cardBody}>{t("requestNotAvailableBody")}</Text>
        </View>
      ) : null}

      {!anyTasks && !hasUnreadableKinds(data) && !focusMissing && received.status === "success" ? (
        <View style={[s.card]}>
          <Text style={s.cardHead}>{t("emptyTitle")}</Text>
          <Text style={s.cardBody}>{t("emptyBody")}</Text>
        </View>
      ) : null}

      <View style={{ gap: 12 }}>
        {received.status === "loading" && (focusRequestId || observationAsks?.length) ? <MobileState kind="loading" /> : null}
        {received.status === "error" && (focusRequestId || observationAsks?.length) ? (
          <MobileState kind="unavailable" onRetry={received.reload} />
        ) : null}
        {availableAsks.map(({ task, row }) => (
          <ObservationRequestCard
            key={task.id}
            task={task}
            request={row}
            onReload={received.reload}
            onDone={feed.reload}
          />
        ))}
        {(sharedToday ?? []).map((task) => (
          <View key={task.id} style={[s.card]}>
            <Text style={s.cardHead}>📚 {t("sharedAssignmentTitle", { name: task.learnerName ?? t("aLearner") })}</Text>
            <Text style={s.cardBody}>
              {task.learnerId !== activeLearnerId
                ? hc("forLearner", { name: task.learnerName ?? t("aLearner") })
                : task.learnerName ?? t("aLearner")}
            </Text>
            <Pressable
              onPress={() => openTask(task)}
              accessibilityRole="button"
              disabled={resolveTaskAction(task).status !== "ok"}
              style={{ minHeight: TARGET.min, justifyContent: "center" }}
            >
              <Text style={s.link}>
                {resolveTaskAction(task).status === "ok" ? t("openAssignments") : hc("taskCannotOpenYet")}{" "}<DirArrow dir="forward" variant="chevron" />
              </Text>
            </Pressable>
          </View>
        ))}
        {(upcoming ?? []).map((task) => (
          <View key={task.id} style={[s.card]}>
            <Text style={s.cardHead}>{t("upcomingSessionTitle", { name: task.learnerName ?? t("aLearner") })}</Text>
            <Text style={s.cardBody}>
              {task.learnerId !== activeLearnerId
                ? hc("forLearner", { name: task.learnerName ?? t("aLearner") })
                : task.learnerName ?? t("aLearner")}
            </Text>
            {task.dueAt ? <Text style={s.cardBody}>{new Date(task.dueAt).toLocaleString()}</Text> : null}
            <Pressable
              onPress={() => openTask(task)}
              accessibilityRole="button"
              disabled={resolveTaskAction(task).status !== "ok"}
              style={{ minHeight: TARGET.min, justifyContent: "center" }}
            >
              <Text style={s.link}>
                {resolveTaskAction(task).status === "ok" ? t("openSessions") : hc("taskCannotOpenYet")}{" "}<DirArrow dir="forward" variant="chevron" />
              </Text>
            </Pressable>
          </View>
        ))}
      </View>

      <Text style={s.scopeNote}>{t("scopeNote")}</Text>
    </View>
  );
}

/**
 * One observation ask. The order of the two writes matters: the observation
 * is saved FIRST (the contribution the professional asked for — server-side
 * access is re-verified against this caregiver's grant), and only a
 * successful save completes the request. A failed completion after a saved
 * observation says so honestly instead of pretending the card is done.
 */
function ObservationRequestCard({ task, request, onReload, onDone }: {
  task: RoleTask; request: TaskRequestRecord; onReload: () => void; onDone: () => void;
}) {
  const note = request.note;
  const reserved = request.completionEvidenceKind === "observation" ? request.completionEvidenceId : null;
  const t = useTranslations("mobile.pages.caregiverTasks");
  const [notes, setNotes] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [phase, setPhase] = React.useState<"idle" | "saved_not_completed" | "failed" | "done">("idle");
  useUnsavedChanges(`caregiver-observation-${task.id}`, notes.trim().length > 0 && !busy && phase !== "done", t("unsavedObservation"));
  // B12: the saved contribution's identity — completion references it, and
  // a retry after a saved response re-attempts ONLY completion (a mobile
  // retry never creates a second observation).
  const savedObservationId = React.useRef<string | null>(null);
  const inFlight = React.useRef(false);
  const retrying = Boolean(reserved || phase === "saved_not_completed");

  const completeWithEvidence = async (observationId: string) => {
    const completed = await api.completeTaskRequest(task.subjectId!, {
      kind: "observation",
      id: observationId,
    });
    setBusy(false);
    if (completed.status === "success") {
      setPhase("done");
      onDone();
    } else {
      // The observation IS saved; only clearing the card failed.
      setPhase("saved_not_completed");
      onReload();
    }
  };

  const respond = async () => {
    if (inFlight.current || !task.learnerId || !task.subjectId) return;
    inFlight.current = true;
    setBusy(true);
    setPhase("idle");
    try {
      // Retry path: the response is already saved — retry ONLY the completion.
      const evidence = savedObservationId.current ?? reserved;
      if (evidence) {
        await completeWithEvidence(evidence);
        return;
      }
      if (notes.trim().length === 0) return;
      const saved = await api.createObservation({
        learnerId: task.learnerId, notes: notes.trim(), taskRequestId: task.subjectId,
      });
      if (saved.status !== "success" || !saved.data?.id) {
        setPhase("failed");
        onReload();
        return;
      }
      savedObservationId.current = String(saved.data.id);
      await completeWithEvidence(savedObservationId.current);
    } catch {
      setPhase(savedObservationId.current || reserved ? "saved_not_completed" : "failed");
      onReload();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (phase === "done") {
    return (
      <View style={[s.card]}>
      <Text style={s.cardHead}>{t("respondedTitle")}</Text>
        <Text style={s.cardBody}>{t("respondedBody")}</Text>
      </View>
    );
  }

  return (
    <View style={[s.card, s.askCard]}>
      <Text style={s.cardHead}>{t("observationTitle", { name: task.learnerName ?? t("aLearner") })}</Text>
      <Text style={s.cardBody}>{t("observationLead")}</Text>
      {note ? <Text style={s.note}>“{note}”</Text> : null}
      {task.dueAt ? (
        <Text style={s.due}>{t("dueBy", { date: new Date(task.dueAt).toLocaleDateString() })}</Text>
      ) : null}
      <MobileField
        label={t("observationLead")}
        value={notes}
        onChangeText={setNotes}
        editable={!busy && !retrying}
        multiline
        numberOfLines={4}
        placeholder={t("observationPlaceholder")}
        placeholderTextColor={C.muted}
        style={s.input}
        accessibilityLabel={t("observationLead")}
      />
      {phase === "failed" && !retrying ? <Text style={s.errorText}>{t("saveFailed")}</Text> : null}
      {retrying ? (
        <Text style={s.errorText}>{t("savedNotCompleted")}</Text>
      ) : null}
      <Pressable
        onPress={() => void respond()}
        disabled={busy || (!retrying && notes.trim().length === 0)}
        accessibilityRole="button"
        accessibilityState={{ disabled: busy || (!retrying && notes.trim().length === 0) }}
        style={[s.primaryBtn, (busy || (!retrying && notes.trim().length === 0)) && s.primaryBtnDisabled]}
      >
        <Text style={s.primaryBtnText}>
          {busy
            ? t("sending")
            : retrying
              ? t("retryCompletion")
              : t("sendObservation")}
        </Text>
      </Pressable>
      <Text style={s.footNote}>{t("attributionNote")}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginBottom: 12 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.panel, padding: SPACE.md },
  askCard: { borderColor: C.primary },
  cardHead: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink },
  cardBody: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginTop: 4 },
  due: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2, marginTop: SPACE.xs },
  note: {
    fontFamily: FONT.adultRegular, fontSize: 12, color: C.ink, marginTop: 8,
    borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg,
    paddingHorizontal: SPACE.sm, paddingVertical: 8,
  },
  input: {
    borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12,
    minHeight: 96, textAlignVertical: "top", paddingTop: SPACE.sm, fontFamily: FONT.adultRegular,
    fontSize: 14, color: C.ink, backgroundColor: C.card, marginTop: SPACE.sm,
  },
  primaryBtn: {
    backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: TARGET.min,
    alignItems: "center", justifyContent: "center", marginTop: 12,
  },
  primaryBtnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: C.white, fontFamily: FONT.adultBold, fontSize: 14 },
  link: { fontFamily: FONT.adultBold, fontSize: 12, color: C.primary },
  degraded: {
    flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: C.warnBorderTan,
    backgroundColor: C.warnWash, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: SPACE.sm,
    marginBottom: 12,
  },
  degradedText: { flex: 1, fontFamily: FONT.adultBold, fontSize: 12, color: C.warnInk },
  degradedRetry: { fontFamily: FONT.adultBold, fontSize: 12, color: C.warnInk, textDecorationLine: "underline" },
  errorText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.dangerInk, marginTop: 8 },
  footNote: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginTop: SPACE.sm },
  scopeNote: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, textAlign: "center", marginTop: 16 },
});
