import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import { C, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import type { RepresentationState } from "@/lib/lesson-shell/representations";
import { useTeachingPlanSource } from "@/lib/lesson-shell/teachingPlan";
import { planResponseMethods, readAgentLearningPlan, type LearnerTeachingPlan } from "@/lib/api/learner-plan";
import type { LearnerInterestTheme } from "@/lib/api/learner-interests";
import { confirmThemeAction, readUsableTheme, type ThemeControlAction, type ThemeSaveResult } from "@mobile/lib/teachingPlanTheme";

type PlanState =
  | { kind: "loading" }
  | { kind: "none" }
  | { kind: "ready"; plan: LearnerTeachingPlan; updated: boolean; problem: "unavailable" | "offline" | null }
  | { kind: "unavailable"; offline: boolean };

/**
 * Interest-theme control state (D01 native parity with the web chip). A tap
 * is a request until family-svc's re-ranked list confirms it. "Saved" says the
 * change applies to NEW lessons: today's pinned steps, goal and progress stay,
 * and nothing here claims the explanation on screen changed.
 */
type ThemeState =
  | { kind: "hidden" }
  | { kind: "idle"; theme: LearnerInterestTheme }
  | { kind: "pending"; theme: LearnerInterestTheme; previous: "idle" | "stopped" }
  | { kind: "saved"; theme: LearnerInterestTheme; result: ThemeSaveResult }
  | { kind: "failed"; theme: LearnerInterestTheme; previous: "idle" | "stopped" };

export function TeachingPlanChip({ sessionId, representations }: { sessionId: string; representations?: RepresentationState }) {
  const t = useTranslations("redteamD01.plan");
  const tr = useTranslations("redteamD01.representation");
  const labels = { nature_example: tr("nature"), plain_example: tr("plain"), another_example: tr("another"), simplify_words: tr("simplifyWords"), show_me: tr("show"), read_aloud: tr("read"), break: tr("break") };
  const source = useTeachingPlanSource(sessionId);
  const sourceKey = source ? `${source.lessonSessionId}|${source.sessionRoute}|${source.agentSessionId}` : null;
  const hidden = /pre[_-]?symbolic/i.test(source?.negotiatedLevel ?? "");
  const [snapshot, setSnapshot] = React.useState<{ key: string | null; plan: PlanState }>({ key: null, plan: { kind: "loading" } });
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const readSeq = React.useRef(0);
  // Theme state is bound to the lesson run it was read under: themeSeq is an
  // epoch bumped only when the run changes, so a late answer for another run
  // (sibling, re-entry) is dropped while a same-run re-read never strands a
  // pending control.
  const [themeSnap, setThemeSnap] = React.useState<{ key: string | null; theme: ThemeState }>({ key: null, theme: { kind: "hidden" } });
  const liveKeyRef = React.useRef<string | null>(null);
  const themeSeq = React.useRef(0);

  const readPlan = React.useCallback(async () => {
    if (!source || !sourceKey || hidden) return;
    const seq = ++readSeq.current;
    setBusy(true);
    let result: Awaited<ReturnType<typeof readAgentLearningPlan>>;
    try {
      result = await readAgentLearningPlan(source.sessionRoute, source.agentSessionId);
    } catch {
      result = { kind: "unavailable", offline: false };
    }
    if (seq !== readSeq.current) return;
    setBusy(false);
    setSnapshot((previous) => {
      const prev = previous.key === sourceKey ? previous.plan : { kind: "loading" as const };
      if (result.kind === "ready") {
        const updated = prev.kind === "ready" && (prev.updated || result.plan.planVersion > prev.plan.planVersion);
        return { key: sourceKey, plan: { kind: "ready", plan: result.plan, updated, problem: null } };
      }
      if (prev.kind === "ready") {
        return { key: sourceKey, plan: { ...prev, problem: result.kind === "unavailable" && result.offline ? "offline" : "unavailable" } };
      }
      return { key: sourceKey, plan: result.kind === "none" ? { kind: "none" } : { kind: "unavailable", offline: result.offline } };
    });
  }, [source, sourceKey, hidden]);

  React.useEffect(() => {
    readSeq.current += 1;
    themeSeq.current += 1;
    liveKeyRef.current = sourceKey;
    setOpen(false);
    setBusy(false);
    setSnapshot({ key: sourceKey, plan: { kind: "loading" } });
    setThemeSnap({ key: sourceKey, theme: { kind: "hidden" } });
    if (sourceKey && !hidden) void readPlan();
    return () => { readSeq.current += 1; themeSeq.current += 1; liveKeyRef.current = null; };
  }, [sourceKey, hidden, readPlan]);

  const loadTheme = React.useCallback(async () => {
    const key = sourceKey;
    if (!key) return;
    const epoch = themeSeq.current;
    const usable = await readUsableTheme();
    if (epoch !== themeSeq.current || liveKeyRef.current !== key) return;
    setThemeSnap((prev) => {
      const current = prev.key === key ? prev.theme : { kind: "hidden" as const };
      // A confirmed or in-flight control is never overwritten by a re-read.
      if (current.kind === "pending" || current.kind === "saved") return { key, theme: current };
      return { key, theme: usable ? { kind: "idle", theme: usable } : { kind: "hidden" } };
    });
  }, [sourceKey]);

  const actOnTheme = React.useCallback(
    async (theme: LearnerInterestTheme, action: ThemeControlAction, previous: "idle" | "stopped") => {
      const key = sourceKey;
      if (!key) return;
      const epoch = themeSeq.current;
      setThemeSnap({ key, theme: { kind: "pending", theme, previous } });
      const outcome = await confirmThemeAction(theme.slug, action);
      if (epoch !== themeSeq.current || liveKeyRef.current !== key) return;
      setThemeSnap({
        key,
        theme: outcome.kind === "saved" ? { kind: "saved", theme, result: outcome.result } : { kind: "failed", theme, previous },
      });
    },
    [sourceKey],
  );

  const plan = snapshot.key === sourceKey ? snapshot.plan : { kind: "loading" as const };
  const themeState: ThemeState = themeSnap.key === sourceKey ? themeSnap.theme : { kind: "hidden" };
  if (!source || hidden || plan.kind === "loading" || plan.kind === "none") return null;
  const ready = plan.kind === "ready" ? plan : null;
  const problem = ready ? ready.problem : plan.kind === "unavailable" ? (plan.offline ? "offline" : "unavailable") : null;

  return (
    <View style={s.wrap} testID="teaching-plan">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open, busy }}
        onPress={() => {
          setOpen(!open);
          if (!open) {
            void readPlan();
            void loadTheme();
          }
        }}
        style={s.chip}
        testID="teaching-plan-chip"
      >
        <Text style={s.chipText}>{t("chip")}</Text>
      </Pressable>
      {open ? (
        <View style={s.panel} accessibilityState={{ busy }}>
          <Text style={s.heading}>{t("title")}</Text>
          {representations?.applied ? <Text style={s.body} testID="teaching-plan-step-representation">{tr("stepUses", { kind: labels[representations.applied.kind] })}</Text> : null}
          {representations?.status !== "unavailable" && representations?.status !== "unauthorized" && representations?.offers?.offers.some((offer) => offer.available && (offer.kind === "nature_example" || offer.kind === "plain_example")) ? <Text style={s.body} testID="teaching-plan-step-hint">{tr("stepHint")}</Text> : null}
          {problem ? (
            <View>
              <Text accessibilityLiveRegion="polite" accessibilityState={{ busy }} style={s.body} testID="teaching-plan-problem">{t(problem)}</Text>
              <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={() => void readPlan()} style={s.retry}>
                <Text style={s.chipText}>{t("retry")}</Text>
              </Pressable>
            </View>
          ) : null}
          {ready?.updated ? <Text accessibilityLiveRegion="polite" accessibilityState={{ busy }} style={s.body} testID="teaching-plan-updated">{t("updated")}</Text> : null}
          {ready ? (
            <>
              <Text style={s.label}>{t("goalHeading")}</Text>
              <Text style={s.body}>{ready.plan.goal}</Text>
              {ready.plan.whyThis ? <><Text style={s.label}>{t("whyHeading")}</Text><Text style={s.body}>{ready.plan.whyThis}</Text></> : null}
              {planResponseMethods(ready.plan).length ? (
                <>
                  <Text style={s.label}>{t("answerHeading")}</Text>
                  {planResponseMethods(ready.plan).map((method) => <Text key={method} style={s.body}>{t(`methods.${method}`)}</Text>)}
                </>
              ) : null}
            </>
          ) : null}
          <ThemeControls state={themeState} onAct={actOnTheme} />
        </View>
      ) : null}
    </View>
  );
}

function ThemeControls({
  state,
  onAct,
}: {
  state: ThemeState;
  onAct: (theme: LearnerInterestTheme, action: ThemeControlAction, previous: "idle" | "stopped") => void;
}) {
  const t = useTranslations("redteamD01.plan.theme");
  if (state.kind === "hidden") return null;
  const label = state.theme.label;
  const pending = state.kind === "pending";
  const showChoices = state.kind === "idle" || (pending && state.previous === "idle") || (state.kind === "failed" && state.previous === "idle");
  const showUndo =
    (state.kind === "saved" && state.result === "stopped") ||
    (pending && state.previous === "stopped") ||
    (state.kind === "failed" && state.previous === "stopped");
  const control = (testID: string, text: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: pending, disabled: pending }}
      disabled={pending}
      onPress={onPress}
      style={[s.control, pending ? s.disabled : null]}
      testID={testID}
    >
      <Text style={s.controlText}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={s.theme} accessibilityState={{ busy: pending }} testID="teaching-plan-theme">
      <Text accessibilityRole="header" style={s.themeHeading}>{t("heading", { label })}</Text>
      <Text style={s.body}>{t("body")}</Text>
      {showChoices ? (
        <View style={s.row}>
          {control("teaching-plan-theme-not-today", t("notToday"), () => onAct(state.theme, "not_today", "idle"))}
          {control("teaching-plan-theme-stop", t("stop"), () => onAct(state.theme, "stop", "idle"))}
        </View>
      ) : null}
      <View accessibilityLiveRegion="polite" testID="teaching-plan-theme-status">
        {pending ? <Text style={s.body}>{t("pending")}</Text> : null}
        {state.kind === "saved" ? (
          <Text style={s.saved} testID="teaching-plan-theme-saved">
            {t(state.result === "stopped" ? "stoppedSaved" : state.result === "paused" ? "pausedSaved" : "restoredSaved", { label })}
          </Text>
        ) : null}
        {state.kind === "saved" && state.result !== "restored" ? <Text style={s.body}>{t("thisLessonNote")}</Text> : null}
        {state.kind === "failed" ? <Text style={s.failed} testID="teaching-plan-theme-failed">{t("failed")}</Text> : null}
      </View>
      {showUndo ? control("teaching-plan-theme-undo", t("undo"), () => onAct(state.theme, "use", "stopped")) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignSelf: "stretch", marginVertical: 4 },
  chip: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.primary },
  chipText: { color: C.primary, fontWeight: "800" },
  panel: { marginTop: 8, padding: 14, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", gap: 4 },
  heading: { color: C.ink, fontWeight: "800", fontSize: 16 },
  label: { color: C.muted, fontWeight: "800", marginTop: 8 },
  body: { color: C.ink, lineHeight: 20 },
  theme: { marginTop: 10, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, gap: 4 },
  themeHeading: { color: C.ink, fontWeight: "800" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  control: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border },
  controlText: { color: C.ink, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  saved: { color: C.ink, fontWeight: "700", lineHeight: 20 },
  failed: { color: C.ink, fontWeight: "700", lineHeight: 20 },
  retry: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 8 },
});
