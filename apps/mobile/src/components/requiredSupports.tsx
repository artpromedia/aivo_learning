import * as React from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import type { LessonSupportsWire } from "@aivo/lesson-shell/client";
import type { ExpandedExplainerDescriptor } from "@aivo/lesson-media";
import type { LessonSessionView, SupportsReconcileNotice } from "@/lib/lesson-shell/useLessonSession";
import { requestExpandedExplanation, type ExplanationPurpose } from "@/lib/api/profile-visibility";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

/**
 * Native parity for the web RequiredSupportsStrip / AccessBarrierNotice /
 * ExpandedExplanation. Only the server's plan and descriptor are rendered;
 * required supports never fade, an unavailable one is an access fact with a
 * retry, and the longer explanation is optional and never a gate.
 */

const NOTICE_KEY: Record<SupportsReconcileNotice, string> = {
  authority_withdrawn: "reconcile.authorityWithdrawn",
  temporarily_unavailable: "reconcile.temporarilyUnavailable",
  failed: "reconcile.failed",
};

export function RequiredSupportsStripNative({
  supports,
  stepId,
  onReport,
  onRetry,
  notice,
}: {
  supports: LessonSupportsWire | null;
  stepId: string | null;
  onReport: LessonSessionView["reportSupport"];
  onRetry: () => void | Promise<void>;
  notice?: SupportsReconcileNotice | null;
}) {
  const t = useTranslations("learner.lesson.requiredSupports");
  const [retrying, setRetrying] = React.useState(false);
  const shown = React.useMemo(
    () => (supports?.supports ?? []).filter((s) => s.level === "required" && s.taskValidity !== "not_applicable"),
    [supports],
  );
  React.useEffect(() => {
    if (!stepId) return;
    for (const s of shown) if (s.state === "available") onReport(s.key, "presented");
  }, [shown, stepId, onReport]);

  const noticeEl = notice ? (
    <View testID="supports-reconcile-notice" accessibilityRole="text" accessibilityLiveRegion="polite" style={st.notice}>
      <Text style={st.body}>{t(NOTICE_KEY[notice])}</Text>
    </View>
  ) : null;
  if (!supports || shown.length === 0) return noticeEl;
  const anyUnavailable = shown.some((s) => s.state === "unavailable");
  return (
    <View testID="required-supports" accessibilityLabel={t("label")} style={st.strip}>
      <Text style={st.title}>{t("title")}</Text>
      <View style={st.row}>
        {shown.map((s) => {
          const status =
            s.state === "unavailable" ? "unavailable" : s.route === "equivalent" || s.route === "adult_provided" ? "equivalent" : s.state === "available" ? "on" : "checking";
          return (
            <View key={s.key} testID={`required-support-${s.key}`} style={[st.chip, status === "unavailable" ? st.chipWarn : null]}>
              <Text style={st.chipText}>
                {status === "unavailable" ? "! " : "✓ "}
                {s.label} · {status === "equivalent" && s.equivalent ? s.equivalent : t(`status.${status}`)}
              </Text>
            </View>
          );
        })}
      </View>
      {noticeEl}
      {anyUnavailable && notice !== "authority_withdrawn" ? (
        <View style={{ gap: 4 }}>
          <Text style={st.body}>{t("unavailableHelp")}</Text>
          <Pressable
            testID="required-supports-retry"
            accessibilityRole="button"
            disabled={retrying}
            onPress={async () => {
              setRetrying(true);
              try {
                await onRetry();
              } finally {
                setRetrying(false);
              }
            }}
            style={st.link}
          >
            <Text style={st.linkText}>{retrying ? t("retrying") : t("retry")}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export function AccessBarrierNoticeNative({ supportKeys, supports }: { supportKeys: string[]; supports: LessonSupportsWire | null }) {
  const t = useTranslations("learner.lesson.requiredSupports");
  if (supportKeys.length === 0) return null;
  const labels = supportKeys.map((k) => supports?.supports.find((s) => s.key === k)?.label).filter((l): l is string => Boolean(l));
  return (
    <View testID="access-barrier-notice" accessibilityLiveRegion="polite" style={st.notice}>
      <Text style={st.body}>{labels.length > 0 ? t("barrierNamed", { supports: labels.join(", ") }) : t("barrier")}</Text>
    </View>
  );
}

/**
 * Optional longer explanation, text-first on native: this app has no in-app
 * video player, so a ready render is still read as sections and transcript.
 */
export function ExpandedExplanationNative({ sessionId, purpose, focusStepId }: { sessionId: string; purpose: ExplanationPurpose; focusStepId?: string }) {
  const t = useTranslations("learner.lesson.expanded");
  const [phase, setPhase] = React.useState<"offer" | "loading" | "open" | "error">("offer");
  const [desc, setDesc] = React.useState<ExpandedExplainerDescriptor | null>(null);
  const [sectionIdx, setSectionIdx] = React.useState(0);
  const [showTranscript, setShowTranscript] = React.useState(false);

  const open = async () => {
    setPhase("loading");
    const res = await requestExpandedExplanation(sessionId, { purpose, ...(focusStepId ? { focusStepId } : {}) });
    if (res.status === "success" && res.data) {
      setDesc(res.data);
      setPhase("open");
    } else setPhase("error");
  };

  if (phase === "offer" || phase === "loading") {
    return (
      <View testID="expanded-offer" style={{ marginTop: 10, gap: 4 }}>
        <Pressable accessibilityRole="button" onPress={open} disabled={phase === "loading"} style={st.offerBtn}>
          {phase === "loading" ? <ActivityIndicator color={C.primary} accessibilityLabel={t("loading")} /> : <Text style={st.linkText}>{t(`offer.${purpose}`)}</Text>}
        </Pressable>
        <Text style={st.meta}>{t("optional")}</Text>
      </View>
    );
  }
  if (phase === "error" || !desc) {
    return (
      <View testID="expanded-error" style={{ marginTop: 10, gap: 4 }}>
        <Text style={st.body}>{t("error")}</Text>
        <Pressable accessibilityRole="button" onPress={open} style={st.link}>
          <Text style={st.linkText}>{t("retry")}</Text>
        </Pressable>
      </View>
    );
  }
  if (desc.status !== "ready") {
    return (
      <Text testID="expanded-not-ready" style={[st.body, { marginTop: 10 }]}>
        {desc.status === "not_applicable" ? t("notApplicable") : t("unavailable")}
      </Text>
    );
  }
  const sections = desc.sections ?? [];
  const transcript = desc.transcript ?? [];
  const section = sections[sectionIdx] ?? null;
  const sectionText = section ? transcript.find((b) => b.startMs >= section.startMs && b.startMs < section.startMs + section.durationMs) : null;
  const render = desc.render;
  return (
    <View testID="expanded-explanation" style={st.panel}>
      <Text accessibilityRole="header" style={st.title}>{t(`title.${desc.purpose}`)}</Text>
      <Text style={st.meta}>
        {desc.durationSec ? t("duration", { minutes: Math.max(1, Math.round(desc.durationSec / 60)) }) : ""}
        {desc.durationSec && desc.language ? " · " : ""}
        {desc.language ? t("language", { language: desc.language.toUpperCase() }) : ""}
      </Text>
      <Text testID="expanded-render-state" style={st.meta}>
        {render?.pending
          ? t("render.pending")
          : render?.status === "failed" || render?.status === "unavailable" || render?.status === "cancelled" || render?.status === "retired"
            ? t("render.failed")
            : t("render.textOnly")}
      </Text>
      {sections.length > 0 ? (
        <View accessibilityLabel={t("sections")} style={st.row}>
          {sections.map((s, i) => (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityState={{ selected: i === sectionIdx }}
              onPress={() => setSectionIdx(i)}
              style={[st.chip, i === sectionIdx ? st.chipOn : null, { minHeight: 44, justifyContent: "center" }]}
            >
              <Text style={st.chipText}>{s.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {sectionText ? (
        <View testID="expanded-section-text" style={{ gap: 2 }}>
          <Text style={st.body}>{sectionText.text}</Text>
          {sectionText.description ? <Text style={st.meta}>{sectionText.description}</Text> : null}
        </View>
      ) : null}
      {(desc.keyIdeas ?? []).map((k) => (
        <Text key={k} style={st.body}>• {k}</Text>
      ))}
      {transcript.length > 0 ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showTranscript }} onPress={() => setShowTranscript((v) => !v)} style={st.link}>
            <Text style={st.linkText}>{showTranscript ? t("hideTranscript") : t("showTranscript")}</Text>
          </Pressable>
          {showTranscript ? (
            <View testID="expanded-transcript" style={{ gap: 6 }}>
              {transcript.map((b) => (
                <Text key={b.sceneId} style={st.body}>
                  <Text style={{ fontWeight: "700" }}>{b.label}: </Text>
                  {b.text}
                </Text>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  strip: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.card, padding: 12, marginBottom: 10, gap: 6 },
  panel: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.card, padding: 12, marginTop: 10, gap: 8 },
  title: { fontFamily: FONT.headingMd, fontSize: 14, color: C.ink },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: C.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipWarn: { borderColor: C.stateRecoveryFg, backgroundColor: C.stateRecoveryBg },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  chipText: { fontFamily: FONT.body, fontSize: 13, color: C.ink },
  body: { fontFamily: FONT.body, fontSize: 14, color: C.ink2 },
  meta: { fontFamily: FONT.body, fontSize: 12, color: C.muted },
  notice: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, marginBottom: 10 },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  linkText: { fontFamily: FONT.body, fontWeight: "700", color: C.primary },
  offerBtn: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 14 },
});
