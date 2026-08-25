import * as React from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { HomeworkAssignment } from "@mobile/shared";
import type { HomeworkSessionStart } from "@/lib/contracts/types";
import { useApp, useRouteIntent, useRouteCommand, useSessionUserId } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useData } from "@mobile/useData";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations, useLocale } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { RecoveryCard, type RecoveryKind } from "@mobile/components/RecoveryCard";
import { recoveryFor, statusFromResultEnvelope } from "@mobile/recoveryFor";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";

/**
 * Assignment-specific homework session (web /learner/homework/[assignmentId] /
 * HomeworkSessionClient parity, P-06).
 *
 * The assignmentId is CONSUMED from the RouteIntent — a specific assignment
 * link never lands on generic intake. Same tutor-svc contract as the web:
 *   • api.startHomeworkSession(learnerId, assignmentId) → session + the
 *     assignment's REAL adapted problems (server-authorized: 403/404 are
 *     honest recovery states, never another child's work);
 *   • api.sendHomeworkMessage(sessionId, message, locale) → guided chat;
 *   • api.completeHomeworkSession(sessionId, {problemsAttempted,
 *     problemsCompleted}) → server-confirmed completion; XP is rendered ONLY
 *     from the server's response (the web client sends no problemsCompleted,
 *     so mobile reporting real counts is a strictly more truthful write).
 * Details (subject, problem count, upload date, status) come from the same
 * listHomework read the web homework surfaces use.
 */
export function HomeworkSession({ tablet }: { tablet?: boolean }) {
  const { goBack, canGoBack, navigate } = useApp();
  const intent = useRouteIntent("homework-session");
  const t = useTranslations("mobile.pages.homeworkSession");
  const tr = useTranslations("mobile.recovery");
  const { theme, a11y } = useLearnerProfile();
  const { locale } = useLocale();
  const learnerId = useSessionUserId();

  // Address vs command (handoff §01.2): the ADDRESS seeds the initial record
  // so a remount via Back re-renders the entry's assignment; the
  // consumed-once COMMAND re-addresses a mounted session when a NEW delivery
  // arrives. Re-renders and duplicate deliveries never re-issue it — the
  // record survives in this screen's OWN state.
  const command = useRouteCommand("homework-session");
  const [assignmentId, setAssignmentId] = React.useState(intent?.params.assignmentId ?? "");
  React.useEffect(() => {
    if (command?.params.assignmentId) setAssignmentId(command.params.assignmentId);
  }, [command]);
  const assignments = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);

  const backToHomework = () => {
    if (canGoBack) goBack();
    else navigate("homework");
  };
  const safeLearnerHome = () => navigate("home");

  // Every honest outcome of this destination renders under ONE root carrying
  // the assignment id as its record (handoff §04.2): ready / processing /
  // ingest-failed / not-found each expose a distinct id, so a device run can
  // classify a failure (fixture vs application) from the hierarchy alone.
  const wrap = (child: React.ReactNode) => (
    <View testID="homework-session-root" accessibilityValue={{ text: assignmentId }}>
      {child}
    </View>
  );

  if (!assignmentId) {
    // The intent carried no assignment id — never substitute a record.
    return wrap(
      <View testID="homework-session-notfound">
        <RecoveryCard
          kind="not-found"
          title={t("notFoundTitle")}
          body={t("notFoundBody")}
          actions={[
            { label: t("backToHomework"), onPress: backToHomework },
            { label: tr("goHome"), onPress: safeLearnerHome, kind: "secondary" },
          ]}
        />
      </View>,
    );
  }

  return wrap(
    <DataState<HomeworkAssignment[]> r={assignments} isEmpty={() => false}>
      {(list) => {
        const assignment = list.find((a) => a.id === assignmentId);
        if (!assignment) {
          // Not this learner's assignment (or deleted): honest not-found —
          // NEVER substituted with the first assignment.
          return (
            <View testID="homework-session-notfound">
              <RecoveryCard
                kind="not-found"
                title={t("notFoundTitle")}
                body={t("notFoundBody")}
                actions={[
                  { label: t("backToHomework"), onPress: backToHomework },
                  { label: tr("goHome"), onPress: safeLearnerHome, kind: "secondary" },
                ]}
              />
            </View>
          );
        }
        if (assignment.status === "PROCESSING") {
          // Ingestion still running — a polite status, not an alert, and a
          // seed-shaped signature the flows classify as FIXTURE (§03/§04.2).
          return (
            <View testID="homework-session-processing">
              <RecoveryCard
                kind="processing"
                title={t("processingTitle")}
                body={t("processingBody")}
                actions={[
                  { label: t("refresh"), onPress: assignments.reload },
                  { label: t("backToHomework"), onPress: backToHomework, kind: "secondary" },
                ]}
              />
            </View>
          );
        }
        if (assignment.status === "FAILED") {
          // The upload never processed — an APPLICATION/pipeline state, named
          // distinctly from not-found and processing (§04.2).
          return (
            <View testID="homework-session-ingest-failed">
              <RecoveryCard
                kind="server-error"
                title={t("ingestFailedTitle")}
                body={t("ingestFailedBody")}
                actions={[
                  { label: t("backToHomework"), onPress: backToHomework },
                  { label: tr("goHome"), onPress: safeLearnerHome, kind: "secondary" },
                ]}
              />
            </View>
          );
        }
        return (
          <SessionBody
            assignment={assignment}
            learnerId={learnerId}
            locale={locale}
            tablet={tablet}
            theme={theme}
            hitTarget={a11y.hitTarget}
            onExit={backToHomework}
            onTutorHandoff={async (tutorId) => {
              // Same handoff as the generic intake (Homework.tsx): enter the
              // tutor stage with a homework-mode RouteIntent — TutorStage runs
              // the canonical Adaptive Lesson Shell (ADR 0004) and prepares
              // its OWN durable session from intent.mode, so pre-opening a
              // legacy learning-svc session here would only leak one.
              navigate("stage", {
                intent: navIntent({
                  canonicalPath: `/learner/stage/${tutorId}?mode=homework`,
                  role: "learner",
                  screen: "stage",
                  params: { tutorId },
                  query: { mode: "homework" },
                  mode: "homework",
                  parentDestination: "homework",
                }),
                stageTutor: tutorId,
              });
              return true;
            }}
          />
        );
      }}
    </DataState>
  );
}

const SUBJECT_TUTOR: Record<string, string> = {
  math: "nova", ela: "sage", reading: "sage", writing: "muse", science: "spark",
  history: "chrono", coding: "pixel", social_studies: "atlas", arts: "cadence", speech: "echo", general: "nova",
};

type Msg = { who: "learner" | "tutor"; text: string };

function SessionBody({
  assignment, learnerId, locale, tablet, theme, hitTarget, onExit, onTutorHandoff,
}: {
  assignment: HomeworkAssignment;
  learnerId: string;
  locale: string;
  tablet?: boolean;
  theme: { card: string; cardBorder: string; text: string; textMuted: string; accent: string; dark?: boolean };
  hitTarget: number;
  onExit: () => void;
  onTutorHandoff: (tutorId: string) => Promise<boolean>;
}) {
  const t = useTranslations("mobile.pages.homeworkSession");
  const tr = useTranslations("mobile.recovery");
  const [session, setSession] = React.useState<HomeworkSessionStart | null>(null);
  const [startError, setStartError] = React.useState<{ kind: RecoveryKind; message: string | null; ref: string | null } | null>(null);
  const [starting, setStarting] = React.useState(false);
  const [messages, setMessages] = React.useState<Msg[]>([]);
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [chatError, setChatError] = React.useState<string | null>(null);
  const [doneSet, setDoneSet] = React.useState<Set<number>>(new Set());
  const [finishing, setFinishing] = React.useState(false);
  const [finished, setFinished] = React.useState<{ xpEarned?: number } | null>(null);
  const [finishError, setFinishError] = React.useState<string | null>(null);
  const cardStyle = { backgroundColor: theme.card, borderColor: theme.cardBorder };

  // A live chat exchange is work in progress: arm the shared unsaved guard so
  // hardware Back asks before leaving (server keeps the transcript, but the
  // on-screen thread is not restored — same as the web client).
  useUnsavedChanges("homework-session", messages.length > 0 && !finished, t("leaveGuard"));

  // AIVO Focus (Phase 14): protect the homework session per policy. The
  // adapter engages only when the synced policy protects "homework" and
  // entitlement grants; complete/exit follow the REAL lifecycle below.
  const focus = useProtectedSession({
    sessionType: "homework",
    learnerId,
    sessionRef: session?.sessionId ?? null,
    active: session !== null && !finished,
  });
  React.useEffect(() => {
    if (finished) void focus.complete();
  }, [finished, focus]);
  const exitSession = React.useCallback(() => {
    // Release focus BEFORE navigating so the guard lets the exit through.
    // There is no server pause call here (transcript is server-kept) — the
    // existing exit semantics are unchanged.
    void focus.exit().finally(onExit);
  }, [focus, onExit]);

  const start = React.useCallback(async () => {
    setStarting(true);
    setStartError(null);
    const r = await api.startHomeworkSession(learnerId, assignment.id);
    setStarting(false);
    if (r.status === "success" && r.data) {
      setSession(r.data);
      return;
    }
    // Preserve the typed failure (Prompt 3 defect 3): a 403 renders forbidden
    // recovery, a 404 not-found, a 5xx server-error with the correlation ref —
    // never one generic dead end that erases the API envelope. RBAC holds:
    // no other assignment is ever substituted.
    const status = statusFromResultEnvelope(r);
    const kind = recoveryFor({
      status: status ?? undefined,
      offline: r.error?.code === "SERVICE_UNREACHABLE" || r.error?.code === "NETWORK",
      conflictKind: "conflict",
    });
    setStartError({ kind, message: r.error?.message ?? null, ref: r.error?.ref ?? null });
  }, [learnerId, assignment.id]);

  React.useEffect(() => { void start(); }, [start]);

  const problems = (session?.adaptedProblems ?? []).filter((p) => {
    const text = problemText(p);
    return typeof text === "string" && text.trim().length > 0;
  });

  const send = async () => {
    const message = draft.trim();
    if (!message || sending || !session) return;
    setSending(true);
    setChatError(null);
    setMessages((m) => [...m, { who: "learner", text: message }]);
    setDraft("");
    const r = await api.sendHomeworkMessage(session.sessionId, message, locale);
    setSending(false);
    if (r.status === "success" && r.data) {
      setMessages((m) => [...m, { who: "tutor", text: r.data!.response }]);
    } else {
      setChatError(r.error?.message ?? t("chatError"));
    }
  };

  const finish = async () => {
    if (finishing || !session || finished) return;
    setFinishing(true);
    setFinishError(null);
    const r = await api.completeHomeworkSession(session.sessionId, {
      problemsAttempted: problems.length,
      problemsCompleted: doneSet.size,
    });
    setFinishing(false);
    // COMPLETED is claimed only on the server's 200 — never locally.
    if (r.status === "success" && r.data) setFinished({ xpEarned: r.data.xpEarned });
    else setFinishError(r.error?.message ?? t("finishError"));
  };

  const tutorId = SUBJECT_TUTOR[(assignment.detectedSubject ?? assignment.subject ?? "").toLowerCase()] ?? "nova";

  return (
    <View style={tablet ? { maxWidth: 760 } : undefined}>
      <Pressable onPress={exitSession} accessibilityRole="button" testID="homework-session-save-exit" style={[s.back, cardStyle, { minHeight: 44 }]}>
        <Text style={[s.backText, { color: theme.accent }]}>←  {t("saveExit")}</Text>
      </Pressable>

      <Text style={[s.title, { color: theme.text }, tablet && { fontSize: 30 }]} accessibilityRole="header">
        {t("title", { subject: assignment.detectedSubject || assignment.subject })}
      </Text>
      <Text style={[s.meta, { color: theme.textMuted }]}>
        {t("meta", { count: assignment.problemCount, date: new Date(assignment.createdAt).toDateString() })}
        {" · "}{assignment.status}
      </Text>

      {finished ? (
        <View style={[s.doneCard, cardStyle]} accessibilityLiveRegion="polite">
          <Text style={{ fontSize: 34 }}>🎉</Text>
          <Text style={[s.doneTitle, { color: theme.text }]}>{t("finishedTitle")}</Text>
          <Text style={[s.doneMeta, { color: theme.textMuted }]}>{t("finishedBody", { done: doneSet.size, total: problems.length })}</Text>
          {typeof finished.xpEarned === "number" && finished.xpEarned > 0 ? (
            <Text style={[s.xp, { color: C.teal }]}>{t("xp", { xp: finished.xpEarned })}</Text>
          ) : null}
          <Pressable onPress={exitSession} accessibilityRole="button" style={[s.primary, shadowPurple(12), { marginTop: 12 }]}>
            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: hitTarget }]}>
              <Text style={s.primaryText}>{t("backToHomework")}</Text>
            </LinearGradient>
          </Pressable>
        </View>
      ) : null}

      {starting ? (
        <View style={[s.loading, cardStyle]}><ActivityIndicator color={C.primary} /><Text style={[s.loadingText, { color: theme.textMuted }]}>{t("starting")}</Text></View>
      ) : startError ? (
        // Typed recovery (Prompt 3 defect 3): the mapped kind decides the
        // surface; retry only where meaningful; the correlation ref rides the
        // card for server failures. Session-expired/forbidden re-route rather
        // than retry-loop.
        <RecoveryCard
          kind={startError.kind}
          title={t("startErrorTitle")}
          body={startError.message ?? t("startError")}
          supportRef={
            (startError.kind === "server-error" || startError.kind === "upstream-unavailable") && startError.ref
              ? tr("supportRef", { ref: startError.ref })
              : null
          }
          actions={[
            ...(startError.kind === "forbidden" || startError.kind === "not-found"
              ? []
              : [{ label: t("retry"), onPress: () => void start() }]),
            { label: t("backToHomework"), onPress: exitSession, kind: "secondary" as const },
          ]}
        />
      ) : session ? (
        <>
          <Text style={[s.section, { color: theme.text }]}>{t("problemsHead")}</Text>
          <View style={{ gap: 10 }} testID="homework-session-problems">
            {problems.map((p, i) => {
              const done = doneSet.has(i);
              return (
                <Pressable
                  key={i}
                  onPress={() => {
                    if (finished) return;
                    setDoneSet((prev) => {
                      const next = new Set(prev);
                      if (next.has(i)) next.delete(i); else next.add(i);
                      return next;
                    });
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: done, disabled: !!finished }}
                  accessibilityLabel={t("markDone", { number: problemNumber(p, i) })}
                  style={[s.problemRow, cardStyle, { minHeight: Math.max(52, hitTarget) }]}
                >
                  <View style={[s.checkbox, done && { backgroundColor: C.teal, borderColor: C.teal }]}>
                    {done ? <Text style={s.checkboxTick}>✓</Text> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.problemNum, { color: theme.textMuted }]}>{t("problemLabel", { number: problemNumber(p, i) })}</Text>
                    <Text style={[s.problemText, { color: theme.text }]}>{problemText(p)}</Text>
                    {problemChoices(p).length > 0 ? (
                      <Text style={[s.problemChoices, { color: theme.textMuted }]}>{problemChoices(p).join("   ")}</Text>
                    ) : null}
                    {p.scaffolding ? (
                      <Text style={[s.scaffold, { color: theme.accent }]}>💡 {p.scaffolding}</Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Text style={[s.section, { color: theme.text, marginTop: 18 }]}>{t("chatHead")}</Text>
          <View style={[s.chatCard, cardStyle]}>
            {messages.length === 0 ? (
              <Text style={[s.chatEmpty, { color: theme.textMuted }]}>{t("chatEmpty")}</Text>
            ) : (
              messages.map((m, i) => (
                <View key={i} style={[s.bubble, m.who === "learner" ? s.bubbleLearner : [s.bubbleTutor, { backgroundColor: theme.dark ? "rgba(255,255,255,0.08)" : C.primaryWash }]]}>
                  <Text style={[s.bubbleText, m.who === "learner" ? { color: "#fff" } : { color: theme.text }]}>{m.text}</Text>
                </View>
              ))
            )}
            {sending ? <ActivityIndicator color={C.primary} style={{ alignSelf: "flex-start", marginTop: 6 }} /> : null}
            {chatError ? <Text style={s.error} accessibilityLiveRegion="polite">{chatError}</Text> : null}
            <View style={s.composer}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                editable={!sending && !finished}
                placeholder={t("inputPlaceholder")}
                placeholderTextColor={theme.textMuted}
                accessibilityLabel={t("inputPlaceholder")}
                style={[s.input, { borderColor: theme.cardBorder, color: theme.text }]}
                multiline
              />
              <Pressable
                onPress={send}
                disabled={sending || !draft.trim() || !!finished}
                accessibilityRole="button"
                accessibilityLabel={t("send")}
                style={[s.sendBtn, (sending || !draft.trim() || !!finished) && { opacity: 0.5 }, { minHeight: hitTarget, minWidth: hitTarget }]}
              >
                <Text style={s.sendText}>↑</Text>
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={async () => {
              const ok = await onTutorHandoff(tutorId);
              if (!ok) setChatError(t("startError"));
            }}
            disabled={!!finished}
            accessibilityRole="button"
            style={[s.secondary, cardStyle, { minHeight: hitTarget }]}
          >
            <Text style={[s.secondaryText, { color: theme.accent }]}>{t("tutorHandoff")}</Text>
          </Pressable>

          {finishError ? <Text style={s.error} accessibilityLiveRegion="polite">{finishError}</Text> : null}
          {!finished ? (
            finishing ? (
              <View style={[s.primary, s.busy, shadowPurple(12)]}><ActivityIndicator color="#fff" /><Text style={s.primaryText}>  {t("finishing")}</Text></View>
            ) : (
              <Pressable onPress={finish} accessibilityRole="button" style={[s.primary, shadowPurple(12)]}>
                <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: hitTarget }]}>
                  <Text style={s.primaryText}>{t("finish", { done: doneSet.size, total: problems.length })}</Text>
                </LinearGradient>
              </Pressable>
            )
          ) : null}
        </>
      ) : null}
    </View>
  );
}

// The adapted-problem payload is loosely shaped (OCR output); these mirror the
// web client's field preferences exactly (HomeworkSessionClient.tsx:27-36).
type Problem = import("@/lib/contracts/types").HomeworkProblem;
function problemText(p: Problem): string {
  // tutor-svc falls back to RAW OCR problems (plain strings) when adaptation
  // fails — a string row is a real problem, not an empty one.
  if (typeof p === "string") return p;
  return String(p.adapted ?? p.problem_text ?? p.original ?? p.text ?? "");
}
function problemNumber(p: Problem, index: number): string {
  if (typeof p === "string") return String(index + 1);
  return String(p.problem_number ?? p.number ?? index + 1);
}
function problemChoices(p: Problem): string[] {
  const c = p.choices ?? p.extracted_choices;
  return Array.isArray(c) ? c.map(String) : [];
}

const s = StyleSheet.create({
  back: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14 },
  backText: { fontWeight: "800", fontSize: 13.5 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.ink },
  meta: { fontSize: 13, fontFamily: FONT.body, marginTop: 2, marginBottom: 14 },
  section: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16.5, marginBottom: 10 },
  loading: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADIUS.lg, padding: 16 },
  loadingText: { fontWeight: "700", fontSize: 13.5 },
  problemRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderWidth: 1, borderRadius: RADIUS.tile, padding: 14, ...shadow(2) },
  checkbox: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center", marginTop: 2 },
  checkboxTick: { color: "#fff", fontWeight: "800", fontSize: 14 },
  problemNum: { fontWeight: "800", fontSize: 11.5, textTransform: "uppercase", letterSpacing: 0.4 },
  problemText: { fontWeight: "700", fontSize: 15, lineHeight: 21, marginTop: 2, fontFamily: FONT.body },
  problemChoices: { fontSize: 13, marginTop: 5, fontFamily: FONT.body },
  scaffold: { fontSize: 12.5, fontWeight: "700", marginTop: 6 },
  chatCard: { borderWidth: 1, borderRadius: RADIUS.card, padding: 14, ...shadow(2) },
  chatEmpty: { fontSize: 13.5, fontFamily: FONT.body, lineHeight: 19 },
  bubble: { borderRadius: RADIUS.lg, paddingHorizontal: 13, paddingVertical: 9, marginBottom: 8, maxWidth: "88%" },
  bubbleLearner: { alignSelf: "flex-end", backgroundColor: C.primary },
  bubbleTutor: { alignSelf: "flex-start" },
  bubbleText: { fontSize: 14, lineHeight: 20, fontFamily: FONT.body, fontWeight: "600" },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 10 },
  input: { flex: 1, borderWidth: 1, borderRadius: RADIUS.lg, paddingHorizontal: 13, paddingVertical: 10, minHeight: 46, maxHeight: 120, fontSize: 14.5, fontFamily: FONT.body },
  sendBtn: { backgroundColor: C.primary, borderRadius: RADIUS.lg, alignItems: "center", justifyContent: "center" },
  sendText: { color: "#fff", fontWeight: "800", fontSize: 18 },
  secondary: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: RADIUS.lg, marginTop: 14 },
  secondaryText: { fontWeight: "800", fontSize: 14.5 },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13, marginTop: 10, textAlign: "center" },
  primary: { width: "100%", borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 14 },
  primaryGrad: { flexDirection: "row", gap: 10, height: 54, alignItems: "center", justifyContent: "center" },
  busy: { flexDirection: "row", height: 54, alignItems: "center", justifyContent: "center", backgroundColor: C.primary },
  primaryText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16.5 },
  doneCard: { alignItems: "center", borderWidth: 1, borderRadius: RADIUS.card, padding: 20, marginBottom: 14, ...shadow(4) },
  doneTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, marginTop: 4 },
  doneMeta: { fontSize: 13.5, fontFamily: FONT.body, marginTop: 3 },
  xp: { fontWeight: "800", fontSize: 15, marginTop: 6 },
});
