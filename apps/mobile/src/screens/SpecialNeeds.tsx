import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { DataState } from "@mobile/components/StateKit";
import { BackToHome } from "@mobile/components/LearnerBits";
import { Card, Tag } from "@mobile/components/ui";
import type { SlpDetail, SpecialNeedsData } from "@/lib/contracts/types";

type Mode = "dyslexia" | "slp" | "ef" | "sel";

const MODES: { id: Mode; label: string }[] = [
  { id: "dyslexia", label: "Reading" },
  { id: "slp", label: "Speech" },
  { id: "ef", label: "Focus" },
  { id: "sel", label: "Feelings" },
];

export function SpecialNeeds({ tablet }: { tablet?: boolean }) {
  const {  } = useApp();
  const t = useTranslations("mobile.pages.specialNeeds");
  const errorText = useErrorText();
  const learnerId = useSessionUserId();
  const result = useData<SpecialNeedsData | null>(() => api.getSpecialNeeds(learnerId), [learnerId], null);
  const [data, setData] = React.useState<SpecialNeedsData | null>(null);
  const [mode, setMode] = React.useState<Mode>("dyslexia");
  const [banner, setBanner] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (result.status === "success" && result.data) setData(result.data);
  }, [result.status, result.data]);

  const record = async (payload: Parameters<typeof api.recordSpecialNeeds>[1], message: string | ((next: Partial<SpecialNeedsData>) => string)) => {
    const res = await api.recordSpecialNeeds(learnerId, payload);
    if (res.status === "success" && res.data) {
      const next = res.data as Partial<SpecialNeedsData>;
      setData((prev) => (prev ? { ...prev, ...next } : prev));
      setBanner(typeof message === "function" ? message(next) : message);
    } else {
      setBanner(errorText(res.error, t("saveError")));
    }
  };

  return (
    <View>
      <BackToHome />
      <Text style={[s.title, tablet && { fontSize: 28 }]}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}
      <View style={s.tabs}>
        {MODES.map((m) => (
          <Pressable key={m.id} onPress={() => setMode(m.id)} accessibilityRole="button" style={[s.tab, mode === m.id && s.tabOn]}>
            <Text style={[s.tabText, mode === m.id && s.tabTextOn]}>{t(m.id)}</Text>
          </Pressable>
        ))}
      </View>
      <DataState<SpecialNeedsData | null> r={{ ...result, data }} isEmpty={(d) => !d}>
        {(d) => (
          <View style={tablet ? s.twoCol : undefined}>
            {mode === "dyslexia" ? <Dyslexia data={d!.dyslexia} onRecord={(correct) => void record({ mode: "dyslexia", correct }, correct ? t("readingAttemptSaved") : t("practiceAttemptSaved"))} /> : null}
            {mode === "slp" ? <Slp learnerId={learnerId} data={d!.slp} onRecord={() => void record({ mode: "slp" }, (next) => (next.slp?.scoringAvailable ? t("speechTrialSaved") : t("speechUnavailable")))} /> : null}
            {mode === "ef" ? <Ef data={d!.ef} onRecord={(step) => void record({ mode: "ef", step }, t("focusStepUpdated"))} /> : null}
            {mode === "sel" ? <Sel data={d!.sel} onRecord={(emotion) => void record({ mode: "sel", emotion }, t("emotionCheckInSaved", { emotion }))} /> : null}
          </View>
        )}
      </DataState>
    </View>
  );
}

function Dyslexia({ data, onRecord }: { data: SpecialNeedsData["dyslexia"]; onRecord: (correct: boolean) => void }) {
  const t = useTranslations("mobile.pages.specialNeeds");
  return (
    <Card>
      <Text style={s.cardTitle}>{t("blend", { sound: data.sound })}</Text>
      <View style={s.soundRow}>
        {data.letters.map((letter, index) => <View key={`${letter}-${index}`} style={s.soundBox}><Text style={s.soundText}>{letter}</Text></View>)}
      </View>
      <Text style={s.word}>{data.word}</Text>
      <View style={s.actions}>
        <Pressable onPress={() => onRecord(true)} style={[s.action, s.primary]}><Text style={s.primaryText}>{t("gotIt")}</Text></Pressable>
        <Pressable onPress={() => onRecord(false)} style={s.action}><Text style={s.actionText}>{t("practiceAgain")}</Text></Pressable>
      </View>
    </Card>
  );
}

function Slp({ learnerId, data, onRecord }: { learnerId: string; data: SpecialNeedsData["slp"]; onRecord: () => void }) {
  const t = useTranslations("mobile.pages.specialNeeds");
  // Web parity (learner/special-needs SlpPanel): the richer ASHA articulation
  // detail — placement cue + inventory progress for the current target — via
  // the same api.getSlpDetail read. Best-effort exactly like the web: the core
  // practice card renders even while the detail is loading or unavailable.
  // Copy comes from the SAME catalog keys the web panel uses
  // (learner.specialNeeds.slp.*), so the two platforms can never drift apart.
  const tw = useTranslations("learner.specialNeeds");
  const detail = useData<SlpDetail | null>(() => api.getSlpDetail(learnerId), [learnerId, data.target], null);
  return (
    <Card>
      <Tag label={t("target", { target: data.target })} tone="warn" />
      <Text style={s.cardTitle}>{data.word}</Text>
      <Text style={s.meta}>{t("trialsRecorded", { trials: data.trials })}</Text>
      {data.feedback ? <Text style={s.feedback}>{data.feedback}</Text> : null}
      {detail.status === "success" && detail.data ? (
        <View style={s.slpDetail}>
          <Text style={s.slpDetailTitle}>{tw("slp.howToTitle")}</Text>
          <Text style={s.slpDetailCue}>{detail.data.placementCue}</Text>
          <Text style={s.slpDetailProgress}>
            {tw("slp.progress", { mastered: detail.data.masteredCount, total: detail.data.inventorySize })}
          </Text>
        </View>
      ) : null}
      {data.scoringAvailable ? (
        <Pressable onPress={onRecord} accessibilityRole="button" style={[s.action, s.primary, { marginTop: 14 }]}><Text style={s.primaryText}>{t("recordTrial")}</Text></Pressable>
      ) : (
        <Text style={s.meta} testID="slp-unavailable">{t("speechUnavailable")}</Text>
      )}
    </Card>
  );
}

function Ef({ data, onRecord }: { data: SpecialNeedsData["ef"]; onRecord: (step: number) => void }) {
  const t = useTranslations("mobile.pages.specialNeeds");
  return (
    <Card>
      <Text style={s.cardTitle}>{data.title}</Text>
      <Text style={s.meta}>{data.dueLabel}</Text>
      {data.steps.map((step) => (
        <Pressable key={step.n} onPress={() => onRecord(step.n)} style={s.stepRow} accessibilityRole="button">
          <View style={[s.check, step.done && s.checkOn]}><Text style={s.checkText}>{step.done ? t("ok") : step.n}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.stepTitle}>{step.title}</Text>
            <Text style={s.meta}>{step.time} - {step.energy}</Text>
          </View>
        </Pressable>
      ))}
    </Card>
  );
}

function Sel({ data, onRecord }: { data: SpecialNeedsData["sel"]; onRecord: (emotion: string) => void }) {
  const t = useTranslations("mobile.pages.specialNeeds");
  return (
    <Card>
      <Text style={s.cardTitle}>{t("howAreYouFeeling")}</Text>
      <View style={s.feelings}>
        {data.options.map((o) => (
          <Pressable key={o.label} onPress={() => onRecord(o.label)} style={[s.feeling, data.picked === o.label && s.feelingOn]} accessibilityRole="button">
            <Text style={s.feelingEmoji}>{o.emoji}</Text>
            <Text style={s.feelingText}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
      {data.message ? <Text style={s.feedback}>{data.message}</Text> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 24, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 3, marginBottom: 14, lineHeight: 19 },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  tab: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: C.card },
  tabOn: { backgroundColor: C.primary, borderColor: C.primary },
  tabText: { color: C.muted, fontWeight: "800", fontSize: 13 },
  tabTextOn: { color: C.white },
  twoCol: { maxWidth: 760 },
  cardTitle: { fontFamily: FONT.headingMd, fontSize: 21, color: C.ink, marginTop: 12 },
  meta: { fontSize: 12.5, color: C.muted, fontWeight: "600", marginTop: 3 },
  soundRow: { flexDirection: "row", gap: 10, marginTop: 16 },
  soundBox: { width: 54, height: 54, borderRadius: RADIUS.md, borderWidth: 2, borderColor: C.primary, alignItems: "center", justifyContent: "center" },
  soundText: { fontFamily: FONT.heading, fontSize: 22, color: C.primary },
  word: { fontFamily: FONT.heading, fontSize: 32, color: C.ink, letterSpacing: 2, marginTop: 14 },
  actions: { flexDirection: "row", gap: 10, marginTop: 16 },
  action: { flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 13, alignItems: "center", backgroundColor: C.card },
  primary: { backgroundColor: C.primary, borderColor: C.primary },
  actionText: { color: C.ink, fontWeight: "800" },
  primaryText: { color: C.white, fontWeight: "800" },
  feedback: { marginTop: 12, color: C.teal, fontWeight: "700", lineHeight: 19 },
  // SLP articulation detail (web SlpPanel parity: placement cue + progress)
  slpDetail: { marginTop: 12, backgroundColor: C.dangerWashPink, borderWidth: 1, borderColor: C.dangerBorderPink, borderRadius: RADIUS.md, padding: 12 },
  slpDetailTitle: { fontSize: 11, fontWeight: "800", color: C.dangerInkPink, textTransform: "uppercase", letterSpacing: 0.6 },
  slpDetailCue: { marginTop: 4, fontSize: 13.5, color: C.ink, fontWeight: "600", lineHeight: 19 },
  slpDetailProgress: { marginTop: 6, fontSize: 12, color: C.muted, fontWeight: "700" },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.divider },
  check: { width: 28, height: 28, borderRadius: 9, borderWidth: 1.5, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: C.teal, borderColor: C.teal },
  checkText: { color: C.ink, fontWeight: "800" },
  stepTitle: { color: C.ink, fontWeight: "800", fontSize: 14 },
  feelings: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 },
  feeling: { flexGrow: 1, flexBasis: "30%", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, alignItems: "center", padding: 14 },
  feelingOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  feelingEmoji: { fontSize: 28 },
  feelingText: { marginTop: 5, color: C.ink, fontWeight: "800" },
});
