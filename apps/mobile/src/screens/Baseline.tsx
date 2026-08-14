import * as React from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { Card, GradientButton } from "@mobile/components/ui";
import {
  startAdaptiveBaseline,
  respondAdaptiveBaseline,
  finalizeAdaptiveBaseline,
  ADULT_BASELINE_UNSUPPORTED,
  BASELINE_BANK_INSUFFICIENT,
  type RenderItem,
} from "@/lib/api/baseline-new";
import { isBaselinePrereqIncomplete } from "@mobile/lib/assessmentSubmission";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";

type Phase =
  | "intro" | "loading" | "item" | "finalizing" | "done" | "error" | "finalizeError" | "waiting"
  // The bank cannot measure this learner's grade band (503 bank_insufficient)
  // or no qualified adult instrument exists (409). Deterministic content gap,
  // NOT transient — no retry button (it can never succeed); the parent
  // continues onboarding and the discovery unlocks when reviewed content for
  // the grade ships. Mirrors the web runner's "unsupported" state.
  | "unsupported";

/**
 * Server-authoritative adaptive baseline ("discovery") — mobile parity with web's
 * /onboarding/baseline-adaptive. Uses the SAME shared client
 * (@/lib/api/baseline-new → assessment-svc via the BFF): the client only ever
 * sends a raw choice; the server owns the item bank, adapts each next item, and
 * finalizes θ placement (which feeds the learner's brain). One friendly item at a
 * time, no pass/fail. If the service is unavailable it never blocks onboarding —
 * the parent can continue and the learner runs baseline later.
 */
export function Baseline({
  learnerId,
  name,
  onComplete,
}: {
  learnerId: string;
  name: string;
  onComplete: () => void;
}) {
  const t = useTranslations("mobile.pages.baseline");
  const [phase, setPhase] = React.useState<Phase>("intro");
  const [item, setItem] = React.useState<RenderItem | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [answered, setAnswered] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const shownAt = React.useRef(0);
  // Server flips the run into supported_retest — answers to items served in
  // that phase must carry supported:true or the server 409s them.
  const inRetest = React.useRef(false);

  // AIVO Focus (Phase 14): the adaptive baseline is a protectable session
  // type. Engages while items are being served (policy + entitlement
  // gated); the confirmed durable finalize is the verified completion, and
  // an error/abandon path releases before the flow moves on.
  const focus = useProtectedSession({
    sessionType: "baseline_assessment",
    learnerId,
    sessionRef: sessionId,
    active: phase === "item" || phase === "finalizing" || phase === "finalizeError",
  });
  React.useEffect(() => {
    if (phase === "done") void focus.complete();
    else if (phase === "error" || phase === "unsupported") void focus.exit();
  }, [phase, focus]);

  /**
   * Finalize the run and advance ONLY on a confirmed durable write.
   *
   * This used to discard the Result: it awaited finalizeAdaptiveBaseline, then
   * unconditionally setPhase("done") and called onComplete(). A finalize that
   * 4xx'd, 5xx'd or never reached assessment-svc still moved the parent on to
   * brain review, so onboarding proceeded — and a Brain Clone was reviewed and
   * approved — on top of a baseline that was never finalized and no learning
   * profile. Mirrors the web runner's `finalizeError` phase.
   *
   * The answers themselves are already persisted server-side item-by-item, so
   * the recovery is a plain retry of finalize (which is idempotent), not a
   * re-run of the whole discovery.
   */
  const finish = React.useCallback(
    async (sid: string) => {
      setPhase("finalizing");
      const r = await finalizeAdaptiveBaseline(learnerId, sid);
      if (r.status !== "success") {
        setPhase("finalizeError");
        return;
      }
      setPhase("done");
      onComplete();
    },
    [learnerId, onComplete],
  );

  const start = React.useCallback(async () => {
    if (!learnerId) {
      setPhase("error");
      return;
    }
    setPhase("loading");
    const r = await startAdaptiveBaseline(learnerId);
    if (r.status === "success" && r.data) {
      setSessionId(r.data.sessionId);
      if (r.data.done || !r.data.item) {
        await finish(r.data.sessionId);
      } else {
        setItem(r.data.item);
        shownAt.current = Date.now();
        setPhase("item");
      }
    } else if (r.status === "error" && isBaselinePrereqIncomplete(r.error)) {
      // 409 baseline_prerequisites_incomplete (ADR 0014): the required adult
      // inputs aren't confirmed yet, and the server created NO session. This
      // is a normal waiting state for the child — a neutral, child-safe
      // screen with a refresh, never an error and never anyone's fault.
      setPhase("waiting");
    } else if (
      r.status === "error" &&
      (r.error?.code === BASELINE_BANK_INSUFFICIENT || r.error?.code === ADULT_BASELINE_UNSUPPORTED)
    ) {
      // Content-capability refusal: no reviewed bank can measure this grade
      // band yet. Retrying can never clear it, so the honest card says so
      // instead of offering "Try again" theater.
      setPhase("unsupported");
    } else {
      setPhase("error");
    }
  }, [learnerId, finish]);

  const pick = async (choiceId: string) => {
    if (busy || !item || !sessionId) return;
    setBusy(true);
    const r = await respondAdaptiveBaseline(
      learnerId,
      sessionId,
      item.servedActivityId,
      choiceId,
      Math.max(0, Date.now() - shownAt.current),
      inRetest.current,
      item.servedItemId,
    );
    setBusy(false);
    if (r.status !== "success" || !r.data) {
      setPhase("error");
      return;
    }
    // Phase AFTER this answer governs how the NEXT item must be answered.
    inRetest.current = r.data.phase === "supported_retest";
    setAnswered(r.data.itemsAnswered);
    if (r.data.done || !r.data.item) {
      await finish(sessionId);
    } else {
      setItem(r.data.item);
      shownAt.current = Date.now();
    }
  };

  if (phase === "intro") {
    return (
      <View style={s.center}>
        <Card style={s.card}>
          <Text style={s.eyebrow}>{t("eyebrow")}</Text>
          <Text style={s.title}>{t("introTitle", { name })}</Text>
          <Text style={s.sub}>{t("introSub")}</Text>
          <View style={{ marginTop: 18 }}>
            <GradientButton label={t("startCta", { name })} onPress={start} />
          </View>
          <Pressable onPress={onComplete} accessibilityRole="button" style={s.skip}>
            <Text style={s.skipText}>{t("saveLater")}</Text>
          </Pressable>
        </Card>
      </View>
    );
  }

  if (phase === "loading" || phase === "finalizing") {
    return (
      <View style={s.center}>
        <ActivityIndicator color={C.primary} />
        <Text style={s.loadingText}>{phase === "finalizing" ? t("building") : t("gettingReady")}</Text>
      </View>
    );
  }

  // Finalization failed AFTER the learner finished. Deliberately offers only
  // "try again": there is no "continue for now" here, because continuing would
  // advance onboarding into brain review on a baseline that was never
  // finalized. The onboarding Header's Cancel remains the way out, and it
  // leaves the flow un-advanced.
  if (phase === "finalizeError") {
    return (
      <View style={s.center}>
        <Card style={s.card}>
          <Text style={s.title}>{t("finalizeErrorTitle")}</Text>
          <Text style={s.sub}>{t("finalizeErrorSub", { name })}</Text>
          <View style={{ marginTop: 16 }}>
            <GradientButton
              label={t("tryAgain")}
              onPress={() => {
                if (sessionId) void finish(sessionId);
              }}
            />
          </View>
        </Card>
      </View>
    );
  }

  // Neutral child-safe waiting screen (design board 1e): the grown-ups'
  // required inputs aren't confirmed yet. No blame, no adult names, no scored
  // items — just a gentle explanation and a refresh that re-checks the gate.
  if (phase === "waiting") {
    return (
      <View style={s.center}>
        <Card style={s.card}>
          <Text style={s.waitingEmoji} accessibilityElementsHidden importantForAccessibility="no">🌱</Text>
          <Text style={[s.title, { textAlign: "center" }]}>{t("waitingTitle")}</Text>
          <Text style={[s.sub, { textAlign: "center" }]}>{t("waitingBody")}</Text>
          <View style={{ marginTop: 18 }}>
            <GradientButton label={t("waitingRefresh")} onPress={start} />
          </View>
        </Card>
      </View>
    );
  }

  if (phase === "error") {
    return (
      <View style={s.center}>
        <Card style={s.card}>
          <Text style={s.title}>{t("errorTitle")}</Text>
          <Text style={s.sub}>{t("errorSub", { name })}</Text>
          <View style={{ marginTop: 16 }}>
            <GradientButton label={t("tryAgain")} onPress={start} />
          </View>
          <Pressable onPress={onComplete} accessibilityRole="button" style={s.skip}>
            <Text style={s.skipText}>{t("continueForNow")}</Text>
          </Pressable>
        </Card>
      </View>
    );
  }

  // Honest content-capability refusal: the reviewed bank cannot measure this
  // grade band yet, and retrying can never change that — so unlike the error
  // card there is NO "Try again", only the truth and the way forward.
  if (phase === "unsupported") {
    return (
      <View style={s.center}>
        <Card style={s.card}>
          <Text style={s.title}>{t("unsupportedTitle", { name })}</Text>
          <Text style={s.sub}>{t("unsupportedSub", { name })}</Text>
          <View style={{ marginTop: 16 }}>
            <GradientButton label={t("continueForNow")} onPress={onComplete} />
          </View>
        </Card>
      </View>
    );
  }

  // phase === "item"
  return (
    <View style={s.itemWrap}>
      {answered > 0 ? <Text style={s.progress}>{t("answeredDone", { answered })}</Text> : null}
      <Card style={s.card}>
        <Text style={s.prompt}>{item?.prompt}</Text>
        <View style={{ gap: 10, marginTop: 16 }}>
          {(item?.choices ?? []).map((c) => (
            <Pressable
              key={c.id}
              onPress={() => pick(c.id)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={c.label}
              style={[s.choice, busy && { opacity: 0.6 }]}
            >
              <Text style={s.choiceText}>{c.label}</Text>
            </Pressable>
          ))}
        </View>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  itemWrap: { flex: 1, justifyContent: "center", padding: 20 },
  card: { width: "100%", maxWidth: 520, alignSelf: "center", padding: 22 },
  eyebrow: { fontSize: 11.5, fontWeight: "800", color: C.teal, letterSpacing: 1.2 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.ink, marginTop: 6 },
  sub: { fontSize: 14.5, color: C.muted, marginTop: 8, lineHeight: 21 },
  loadingText: { marginTop: 12, fontSize: 14, color: C.muted, fontWeight: "700" },
  prompt: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, color: C.ink, lineHeight: 27 },
  choice: { borderWidth: 1.5, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 16, paddingVertical: 16 },
  choiceText: { fontSize: 16, fontWeight: "700", color: C.ink },
  progress: { textAlign: "center", fontSize: 12.5, fontWeight: "800", color: C.muted, marginBottom: 10 },
  waitingEmoji: { fontSize: 44, textAlign: "center", marginBottom: 4 },
  skip: { alignItems: "center", paddingVertical: 14 },
  skipText: { fontWeight: "800", fontSize: 13.5, color: C.muted },
});
