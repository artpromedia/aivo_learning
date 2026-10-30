import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { C, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { useTeachingPlanSource } from "@/lib/lesson-shell/teachingPlan";
import { planResponseMethods, readAgentLearningPlan, type LearnerTeachingPlan } from "@/lib/api/learner-plan";

type PlanState =
  | { kind: "loading" }
  | { kind: "none" }
  | { kind: "ready"; plan: LearnerTeachingPlan; updated: boolean; problem: "unavailable" | "offline" | null }
  | { kind: "unavailable"; offline: boolean };

export function TeachingPlanChip({ sessionId }: { sessionId: string }) {
  const t = useTranslations("redteamD01.plan");
  const source = useTeachingPlanSource(sessionId);
  const sourceKey = source ? `${source.lessonSessionId}|${source.sessionRoute}|${source.agentSessionId}` : null;
  const hidden = /pre[_-]?symbolic/i.test(source?.negotiatedLevel ?? "");
  const [snapshot, setSnapshot] = React.useState<{ key: string | null; plan: PlanState }>({ key: null, plan: { kind: "loading" } });
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const readSeq = React.useRef(0);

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
    setOpen(false);
    setBusy(false);
    setSnapshot({ key: sourceKey, plan: { kind: "loading" } });
    if (sourceKey && !hidden) void readPlan();
    return () => { readSeq.current += 1; };
  }, [sourceKey, hidden, readPlan]);

  const plan = snapshot.key === sourceKey ? snapshot.plan : { kind: "loading" as const };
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
          if (!open) void readPlan();
        }}
        style={s.chip}
        testID="teaching-plan-chip"
      >
        <Text style={s.chipText}>{t("chip")}</Text>
      </Pressable>
      {open ? (
        <View style={s.panel} accessibilityState={{ busy }}>
          <Text style={s.heading}>{t("title")}</Text>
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
        </View>
      ) : null}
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
  retry: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 8 },
});
