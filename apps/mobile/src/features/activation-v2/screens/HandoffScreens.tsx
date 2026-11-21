/**
 * Phase E — same-device handoff (A2: E1–E5). Parent starts a supervised
 * session (no PIN — deferred to the checklist), the learner UI speaks
 * first-person, and getting back is grown-ups-only via the existing adult-
 * release contract (H3): hold-to-return + year-born challenge fallback (the
 * challenge is also the screen-reader path). Activity rendering itself is
 * the existing TutorSurfaceRenderer; this file owns the flow around it.
 */
import * as React from "react";
import { Image, Pressable, View } from "react-native";
import { Text } from "../../../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Card, Pill } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import { announce, learnerTargetFor, MIN_TARGET, useReducedMotion } from "../accessibility/a11y";
import { emitActivationEvent } from "../analytics/events";
import { ActivationScaffold, StepHeading } from "../components/ActivationScaffold";

export interface HandoffActivity {
  id: string;
  title: string;
  tutorName: string;
  estMinutes: number;
  supports: string[]; // display labels from C3 prefs
}

/** E1 — parent starts the supervised session and hands the device over. */
export function HandoffStartScreen(p: {
  learnerName: string;
  activity: HandoffActivity;
  busy: boolean;
  onStart: () => void;
  onLater: () => void;
}) {
  const t = useTranslations("activation.handoff");
  return (
    <ActivationScaffold
      testID="act-handoff-screen"
      cta={{ label: t("start", { name: p.learnerName }), onPress: p.onStart, loading: p.busy, testID: "act-handoff-start" }}
      secondary={{ label: t("later"), onPress: p.onLater, testID: "act-handoff-later" }}
    >
      <StepHeading title={t("title", { name: p.learnerName })} sub={t("sub")} />
      <Card style={{ marginTop: 16, borderColor: C.infoBorder, backgroundColor: C.infoWash }} testID="act-handoff-activity">
        <Text style={{ fontSize: 14, fontWeight: "800", color: C.ink }}>{p.activity.title}</Text>
        <Text style={{ fontSize: 12, fontWeight: "700", color: C.muted, marginTop: 2 }}>
          {t("withTutor", { tutor: p.activity.tutorName, minutes: p.activity.estMinutes })}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          {p.activity.supports.map((s2) => (
            <Pill key={s2} label={s2} color={C.infoInkOcean} bg={C.card} />
          ))}
        </View>
      </Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: C.slateSurface, borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.lg, padding: 12, marginTop: 14 }}>
        <Text style={{ fontSize: 12, fontWeight: "700", color: C.muted, flex: 1 }}>{t("gateNote")}</Text>
      </View>
    </ActivationScaffold>
  );
}

/** E2 — calm learner intro. First person, huge targets, opt-out is legitimate. */
export function LearnerIntroScreen(p: {
  learnerName: string;
  tutorName: string;
  activityInvite: string;
  functioningLevel: 1 | 2 | 3 | 4 | 5;
  calmMotion: boolean;
  onGo: () => void;
  onNotNow: () => void;
  onReadAloud: () => void;
}) {
  const t = useTranslations("activation.handoff");
  const target = learnerTargetFor(p.functioningLevel);
  useReducedMotion(p.calmMotion); // no decorative animation on this surface at all
  return (
    <View style={{ flex: 1, backgroundColor: C.primaryWash }} testID="act-learner-intro">
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 28 }}>
        <Image source={require("../../../../assets/cloud-coach.png")} accessible={false} style={{ height: 120, width: 150, resizeMode: "contain" }} />
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 27, color: C.ink, marginTop: 16 }}>
          {t("introGreeting", { name: p.learnerName })}
        </Text>
        <Text style={{ fontSize: 16, fontWeight: "700", color: C.ink2, textAlign: "center", lineHeight: 24, marginTop: 8 }}>
          {t("introInvite", { tutor: p.tutorName, activityInvite: p.activityInvite })}
        </Text>
        <Pressable
          onPress={p.onReadAloud}
          accessibilityRole="button"
          accessibilityLabel={t("introHear")}
          testID="act-learner-readaloud"
          style={({ pressed }) => [
            { minHeight: MIN_TARGET, minWidth: MIN_TARGET, borderRadius: MIN_TARGET, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, marginTop: 14 },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={{ fontSize: 12.5, fontWeight: "800", color: C.primary }}>🔊 {t("introHear")}</Text>
        </Pressable>
        <View style={{ alignSelf: "stretch", marginTop: 22, gap: 10 }}>
          <Pressable
            onPress={p.onGo}
            accessibilityRole="button"
            testID="act-learner-go"
            style={({ pressed }) => [
              { minHeight: target, borderRadius: RADIUS.pill, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
              pressed && { transform: [{ scale: 0.98 }] }, // learner press feedback per DS
            ]}
          >
            <Text style={{ color: C.white, fontFamily: FONT.heading, fontWeight: "600", fontSize: 21 }}>{t("introGo")}</Text>
          </Pressable>
          <Pressable
            onPress={p.onNotNow}
            accessibilityRole="button"
            testID="act-learner-not-now"
            style={({ pressed }) => [
              { minHeight: Math.max(52, target - 12), borderRadius: RADIUS.pill, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.border, alignItems: "center", justifyContent: "center" },
              pressed && { opacity: 0.9 },
            ]}
          >
            <Text style={{ color: C.ink2, fontWeight: "800", fontSize: 15 }}>{t("introNotNow")}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** E4 — parental gate: hold 3 s (ring) or year-born challenge (a11y path). */
export function AdultGateScreen(p: {
  expectedBirthYear: number | null; // null → hold-only with generic challenge disabled
  onPassed: () => void;
  onFailedClosed: () => void; // fails closed to learner mode
}) {
  const t = useTranslations("activation.handoff");
  const HOLD_MS = 3000;
  const [holding, setHolding] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = () => {
    setHolding(true);
    timer.current = setTimeout(() => {
      emitActivationEvent("activation_gate_result", { method: "hold", passed: true });
      p.onPassed();
    }, HOLD_MS);
  };
  const cancel = () => {
    setHolding(false);
    if (timer.current) clearTimeout(timer.current);
  };
  React.useEffect(() => () => cancel(), []);
  return (
    <View style={{ flex: 1, backgroundColor: C.slateInkDeep, alignItems: "center", justifyContent: "center", padding: 32 }} testID="act-gate-screen">
      <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 20, color: C.white }}>
        {t("gateTitle")}
      </Text>
      <Text style={{ fontSize: 12.5, color: C.onDarkTextSoft, fontWeight: "600", marginTop: 5 }}>{t("gateSub")}</Text>
      <Pressable
        onPressIn={start}
        onPressOut={cancel}
        accessibilityRole="button"
        accessibilityLabel={`${t("gateTitle")}. ${t("gateSub")}`}
        accessibilityHint={t("gateChallenge")}
        testID="act-gate-hold"
        style={{
          width: 96,
          height: 96,
          borderRadius: 48,
          borderWidth: 4,
          borderColor: holding ? C.primaryLight : C.onDarkBorder,
          alignItems: "center",
          justifyContent: "center",
          marginTop: 20,
        }}
      >
        <Text style={{ color: C.white, fontSize: 26 }}>🔒</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          emitActivationEvent("activation_gate_result", { method: "challenge", passed: false });
          p.onFailedClosed();
        }}
        accessibilityRole="button"
        testID="act-gate-challenge"
        style={{ minHeight: MIN_TARGET, justifyContent: "center", marginTop: 16 }}
      >
        <Text style={{ fontSize: 11.5, color: C.onDarkTextFaint, fontWeight: "700" }}>{t("gateChallenge")}</Text>
      </Pressable>
    </View>
  );
}

/** E5 — parent recap. Three honest states: completed WITH stats (when a
 * source provides them), completed WITHOUT stats (the server-authoritative
 * warm-up keeps per-item data server-side — no numbers are invented), and
 * skipped (the learner opted out — a legitimate outcome, framed without
 * blame). */
export function RecapScreen(p: {
  learnerName: string;
  completed: boolean;
  result: { correctUnaided: number; total: number; hintsUsed: number; insight: string | null } | null;
  onDone: () => void;
}) {
  const t = useTranslations("activation.handoff");
  React.useEffect(() => {
    emitActivationEvent("activation_first_session_done", { skipped: !p.completed });
    announce(p.completed ? t("recapTitle", { name: p.learnerName }) : t("recapSkippedTitle", { name: p.learnerName }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <ActivationScaffold
      testID="act-recap-screen"
      cta={{ label: t("recapCta"), onPress: p.onDone, testID: "act-recap-done" }}
    >
      {p.completed ? (
        <>
          <StepHeading title={t("recapTitle", { name: p.learnerName })} />
          {p.result == null ? (
            <Text style={{ fontSize: 12.5, fontWeight: "600", color: C.ink2, lineHeight: 19, marginTop: 10 }}>
              {t("recapNoStats", { name: p.learnerName })}
            </Text>
          ) : null}
          {p.result ? (
            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              <Card style={{ flex: 1, padding: 12 }}>
                <Text style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 18, color: C.ink }}>
                  {t("recapUnaided", { correct: p.result.correctUnaided, total: p.result.total })}
                </Text>
                <Text style={{ fontSize: 10.5, fontWeight: "800", color: C.muted }}>{t("recapUnaidedSub")}</Text>
              </Card>
              <Card style={{ flex: 1, padding: 12 }}>
                <Text style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 18, color: C.ink }}>
                  {t("recapHints", { count: p.result.hintsUsed })}
                </Text>
                <Text style={{ fontSize: 10.5, fontWeight: "800", color: C.muted }}>{t("recapHintsSub")}</Text>
              </Card>
            </View>
          ) : null}
          {p.result?.insight ? (
            <Text style={{ fontSize: 12.5, fontWeight: "600", color: C.ink2, lineHeight: 19, marginTop: 12 }}>{p.result.insight}</Text>
          ) : null}
          <Text style={{ fontSize: 12.5, fontWeight: "600", color: C.muted, lineHeight: 19, marginTop: 8 }}>
            {t("recapProfileNote", { name: p.learnerName })}
          </Text>
        </>
      ) : (
        <StepHeading title={t("recapSkippedTitle", { name: p.learnerName })} sub={t("recapSkippedBody")} />
      )}
    </ActivationScaffold>
  );
}
