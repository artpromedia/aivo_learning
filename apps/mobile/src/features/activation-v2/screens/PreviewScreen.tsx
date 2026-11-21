/**
 * Phase D — starter learning profile (A2: D1–D4). Honest pipeline stepper,
 * provisional labeling, delayed + failed paths with curated defaults.
 * Never the words "diagnosis" or "Virtual Brain" on these surfaces.
 */
import * as React from "react";
import { Image, View } from "react-native";
import { Text } from "../../../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { GradientButton, Pill } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import type { ActivationApiClient, StarterPreview } from "../api/activationApi";
import { pollStarterPreview } from "../api/activationApi";
import { announce, useReducedMotion } from "../accessibility/a11y";
import { emitActivationEvent } from "../analytics/events";
import { ActivationScaffold, StepHeading } from "../components/ActivationScaffold";

type Phase =
  | { kind: "generating"; stage: number }
  | { kind: "ready"; preview: StarterPreview }
  | { kind: "delayed" }
  | { kind: "failed" };

export function PreviewScreen(p: {
  api: Pick<ActivationApiClient, "requestStarterPreview" | "getStarterPreview">;
  learnerId: string;
  learnerName: string;
  answersCount: number;
  calmMotion: boolean;
  onContinue: (preview: StarterPreview | null) => void; // null = defaults path
  onStartWarmupNow: () => void; // delayed path keeps the <5 min budget
}) {
  const t = useTranslations("activation.preview");
  const reduced = useReducedMotion(p.calmMotion);
  const [phase, setPhase] = React.useState<Phase>({ kind: "generating", stage: 0 });
  const startedAt = React.useRef(Date.now());

  React.useEffect(() => {
    let live = true;
    const stageTimer = setInterval(
      () => live && setPhase((cur) => (cur.kind === "generating" ? { kind: "generating", stage: Math.min(cur.stage + 1, 3) } : cur)),
      5000,
    );
    (async () => {
      try {
        await p.api.requestStarterPreview(p.learnerId);
        const result = await pollStarterPreview(p.api, p.learnerId);
        if (!live) return;
        const waitedMs = Date.now() - startedAt.current;
        emitActivationEvent("activation_preview_result", { status: result, waitedMs });
        if (result === "ready") {
          const res = await p.api.getStarterPreview(p.learnerId);
          if (live && res.status === "ready") {
            setPhase({ kind: "ready", preview: res.preview });
            announce(t("title", { name: p.learnerName }));
          }
        } else {
          setPhase({ kind: result });
        }
      } catch {
        if (live) {
          emitActivationEvent("activation_preview_result", { status: "failed", waitedMs: Date.now() - startedAt.current });
          setPhase({ kind: "failed" });
        }
      }
    })();
    return () => {
      live = false;
      clearInterval(stageTimer);
    };
  }, [p.api, p.learnerId]);

  if (phase.kind === "generating") {
    const steps = [t("stepAnswers"), t("stepLevels"), t("stepTutors"), t("stepActivity")];
    return (
      <ActivationScaffold testID="act-preview-generating">
        <View style={{ alignItems: "center", marginTop: 30 }}>
          <Image source={require("../../../../assets/cloud-coach.png")} accessible={false} style={{ height: 110, width: 140, resizeMode: "contain" }} />
          <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 22, color: C.ink, marginTop: 20 }}>
            {t("generatingTitle", { name: p.learnerName })}
          </Text>
          <Text style={{ fontSize: 13, color: C.muted, fontWeight: "600", marginTop: 6 }}>{t("generatingSub")}</Text>
        </View>
        <View style={{ gap: 10, marginTop: 24 }} accessibilityLiveRegion="polite">
          {steps.map((label, i) => {
            const done = i < phase.stage;
            const active = i === phase.stage;
            return (
              <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: done ? C.green : "transparent",
                    borderWidth: done ? 0 : active ? 3 : 2,
                    borderColor: active ? C.primaryLight : C.border,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {done ? <Text style={{ color: C.white, fontSize: 12, fontWeight: "800" }}>✓</Text> : null}
                </View>
                <Text style={{ fontSize: 13, fontWeight: "700", color: done ? C.ink : active ? C.ink2 : C.slateMutedLight }}>
                  {label}
                  {active && reduced ? " …" : ""}
                </Text>
              </View>
            );
          })}
        </View>
      </ActivationScaffold>
    );
  }

  if (phase.kind === "delayed")
    return (
      <ActivationScaffold
        testID="act-preview-delayed"
        cta={{ label: t("delayedStart"), onPress: p.onStartWarmupNow, testID: "act-preview-delayed-start" }}
        secondary={{ label: t("delayedWait"), onPress: () => {}, testID: "act-preview-delayed-wait" }}
      >
        <StepHeading title={t("delayedTitle")} sub={t("delayedBody", { name: p.learnerName })} />
      </ActivationScaffold>
    );

  if (phase.kind === "failed")
    return (
      <ActivationScaffold
        testID="act-preview-failed"
        cta={{ label: t("failedRetry"), onPress: () => setPhase({ kind: "generating", stage: 0 }), testID: "act-preview-retry" }}
        secondary={{ label: t("failedDefaults"), onPress: () => p.onContinue(null), testID: "act-preview-defaults" }}
      >
        <StepHeading title={t("failedTitle")} sub={t("failedBody")} />
      </ActivationScaffold>
    );

  const pv = phase.preview;
  return (
    <ActivationScaffold testID="act-preview-ready">
      <View style={{ backgroundColor: C.slateInkDeep, borderRadius: RADIUS.xl, padding: 18, marginTop: 14 }}>
        <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.onDarkWash, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.infoAccent }} />
          <Text style={{ fontSize: 10.5, fontWeight: "800", color: C.onDarkText, letterSpacing: 0.5 }}>{t("chip", { name: p.learnerName }).toUpperCase()}</Text>
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 24, color: C.white, marginTop: 10 }}>
          {t("title", { name: p.learnerName })}
        </Text>
        <Text style={{ fontSize: 12.5, color: C.onDarkTextSoft, fontWeight: "600", lineHeight: 19, marginTop: 6 }}>
          {t("sub", { count: p.answersCount })}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 9, marginTop: 14 }}>
        {pv.strengths.slice(0, 2).map((s2) => (
          <View key={s2} style={{ flex: 1, backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: C.primaryBorderSoft, borderRadius: RADIUS.lg, padding: 12 }}>
            <Text style={{ fontSize: 10.5, fontWeight: "800", color: C.primary, letterSpacing: 0.8 }}>{t("strength").toUpperCase()}</Text>
            <Text style={{ fontSize: 13, fontWeight: "800", color: C.ink, marginTop: 4, lineHeight: 18 }}>{s2}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 12.5, fontWeight: "800", color: C.ink2, marginTop: 16 }}>{t("supportsTitle")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 8 }}>
        {pv.supports.map((s3) => (
          <Pill key={s3} label={s3} color={C.ink2} bg={C.slateSurface} />
        ))}
      </View>
      <View style={{ borderWidth: 1.5, borderColor: C.primaryBorderSoft, backgroundColor: C.primaryWash, borderRadius: RADIUS.xl, padding: 14, marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12 }} testID="act-preview-first-activity">
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 10.5, fontWeight: "800", color: C.primary, letterSpacing: 0.6 }}>
            {t("firstActivity", { tutor: pv.firstActivity.tutorKey }).toUpperCase()}
          </Text>
          <Text style={{ fontSize: 13.5, fontWeight: "800", color: C.ink, marginTop: 2, lineHeight: 18 }}>{t("warmupTitle", { minutes: pv.firstActivity.estMinutes })}</Text>
        </View>
      </View>
      <View style={{ marginTop: 16 }}>
        <GradientButton label={t("continue")} onPress={() => p.onContinue(pv)} testID="act-preview-continue" />
        <Text style={{ textAlign: "center", fontSize: 12, fontWeight: "700", color: C.slateMutedLight, marginTop: 10 }}>
          {t("nextNote", { name: p.learnerName })}
        </Text>
      </View>
    </ActivationScaffold>
  );
}
