import * as React from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Card, GradientButton } from "@mobile/components/ui";
import {
  startAdaptiveBaseline,
  respondAdaptiveBaseline,
  finalizeAdaptiveBaseline,
  type RenderItem,
} from "@/lib/api/baseline-new";

type Phase = "intro" | "loading" | "item" | "finalizing" | "done" | "error";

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
  const [phase, setPhase] = React.useState<Phase>("intro");
  const [item, setItem] = React.useState<RenderItem | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [answered, setAnswered] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const shownAt = React.useRef(0);
  // Server flips the run into supported_retest — answers to items served in
  // that phase must carry supported:true or the server 409s them.
  const inRetest = React.useRef(false);

  const finish = React.useCallback(
    async (sid: string) => {
      setPhase("finalizing");
      await finalizeAdaptiveBaseline(learnerId, sid);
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
          <Text style={s.eyebrow}>PARENT PART COMPLETE</Text>
          <Text style={s.title}>Now it&apos;s {name}&apos;s turn</Text>
          <Text style={s.sub}>
            A gentle discovery — one friendly activity at a time. AIVO adapts each next question; there&apos;s no worksheet and no pass/fail.
          </Text>
          <View style={{ marginTop: 18 }}>
            <GradientButton label={`Start ${name}'s discovery`} onPress={start} />
          </View>
          <Pressable onPress={onComplete} accessibilityRole="button" style={s.skip}>
            <Text style={s.skipText}>Save and come back later</Text>
          </Pressable>
        </Card>
      </View>
    );
  }

  if (phase === "loading" || phase === "finalizing") {
    return (
      <View style={s.center}>
        <ActivityIndicator color={C.primary} />
        <Text style={s.loadingText}>{phase === "finalizing" ? "Building the picture…" : "Getting ready…"}</Text>
      </View>
    );
  }

  if (phase === "error") {
    return (
      <View style={s.center}>
        <Card style={s.card}>
          <Text style={s.title}>We couldn&apos;t start the discovery</Text>
          <Text style={s.sub}>You can try again, or continue and {name} can do this later.</Text>
          <View style={{ marginTop: 16 }}>
            <GradientButton label="Try again" onPress={start} />
          </View>
          <Pressable onPress={onComplete} accessibilityRole="button" style={s.skip}>
            <Text style={s.skipText}>Continue for now</Text>
          </Pressable>
        </Card>
      </View>
    );
  }

  // phase === "item"
  return (
    <View style={s.itemWrap}>
      {answered > 0 ? <Text style={s.progress}>{answered} done</Text> : null}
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
  skip: { alignItems: "center", paddingVertical: 14 },
  skipText: { fontWeight: "800", fontSize: 13.5, color: C.muted },
});
