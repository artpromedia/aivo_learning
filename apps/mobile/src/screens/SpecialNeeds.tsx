import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { DataState } from "@mobile/components/StateKit";
import { BackToHome } from "@mobile/components/LearnerBits";
import { Card, Tag } from "@mobile/components/ui";
import type { SelEmotionCode, SlpDetail, SpecialNeedsData } from "@/lib/contracts/types";
import { speak } from "@mobile/speak";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useLearnerProfile } from "@mobile/learnerProfile";

type Mode = "dyslexia" | "slp" | "ef" | "sel";

const MODES: Mode[] = ["dyslexia", "slp", "ef", "sel"];
/** RT-04: feelings that get a calm-break offer and a "tell a grown-up" prompt. */
const CALMING: ReadonlySet<SelEmotionCode> = new Set(["worried", "sad", "frustrated", "tired"]);

function useHit(): number {
  const { a11y } = useLearnerProfile();
  return Math.max(TARGET.min, a11y.hitTarget);
}

function Btn({ label, onPress, primary, testID, style }: { label: string; onPress: () => void; primary?: boolean; testID?: string; style?: object }) {
  const hit = useHit();
  return (
    <ScanTarget asChild onActivate={onPress} label={label}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={[s.action, { minHeight: hit }, primary && s.primary, style]}>
        <Text style={primary ? s.primaryText : s.actionText}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );
}

export function SpecialNeeds({ tablet }: { tablet?: boolean }) {
  const { navigate } = useApp();
  const t = useTranslations("mobile.pages.specialNeeds");
  const errorText = useErrorText();
  const learnerId = useSessionUserId();
  const hit = useHit();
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
    <View testID="special-needs-root">
      <BackToHome />
      <Text style={[s.title, tablet && { fontSize: 28 }]}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}
      <View style={s.tabs} accessibilityRole="tablist">
        {MODES.map((m) => {
          const on = mode === m;
          return (
            <ScanTarget key={m} asChild onActivate={() => setMode(m)} label={t(m)}>
              <Pressable onPress={() => setMode(m)} accessibilityRole="tab" accessibilityState={{ selected: on }} testID={`special-needs-tab-${m}`} style={[s.tab, { minHeight: hit }, on && s.tabOn]}>
                <Text style={[s.tabText, on && s.tabTextOn]}>{t(m)}</Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
      <DataState<SpecialNeedsData | null> r={{ ...result, data }} isEmpty={(d) => !d}>
        {(d) => (
          <View style={tablet ? s.twoCol : undefined}>
            {mode === "dyslexia" ? <Dyslexia data={d!.dyslexia} onRecord={(correct) => void record({ mode: "dyslexia", correct }, correct ? t("readingAttemptSaved") : t("practiceAttemptSaved"))} /> : null}
            {mode === "slp" ? <Slp learnerId={learnerId} data={d!.slp} onRecord={() => void record({ mode: "slp" }, (next) => (next.slp?.scoringAvailable ? t("speechTrialSaved") : t("speechUnavailable")))} /> : null}
            {mode === "ef" ? <Ef data={d!.ef} onRecord={(step) => void record({ mode: "ef", step }, t("focusStepUpdated"))} /> : null}
            {mode === "sel" ? <Sel data={d!.sel} onCalm={() => navigate("calm")} onRecord={(code) => void record({ mode: "sel", emotion: code }, t("emotionCheckInSaved", { emotion: t(`feeling.${code}`) }))} /> : null}
          </View>
        )}
      </DataState>
    </View>
  );
}

function Dyslexia({ data, onRecord }: { data: SpecialNeedsData["dyslexia"]; onRecord: (correct: boolean) => void }) {
  const t = useTranslations("mobile.pages.specialNeeds");
  const hit = useHit();
  const box = Math.max(54, hit);
  return (
    <Card>
      <Tag label={t("skillLevel", { level: data.level })} />
      <Text style={s.cardTitle}>{t("blend", { sound: data.sound })}</Text>
      <View style={s.soundRow}>
        {data.letters.map((letter, index) => (
          <ScanTarget key={`${letter}-${index}`} asChild onActivate={() => speak(letter)} label={letter}>
            <Pressable onPress={() => speak(letter)} accessibilityRole="button" accessibilityLabel={`${t("hearIt")}: ${letter}`} testID={`special-needs-sound-${index}`} style={[s.soundBox, { width: box, height: box }]}>
              <Text style={s.soundText}>{letter}</Text>
            </Pressable>
          </ScanTarget>
        ))}
      </View>
      <ScanTarget asChild onActivate={() => speak(data.word)} label={data.word}>
        <Pressable onPress={() => speak(data.word)} accessibilityRole="button" accessibilityLabel={`${t("hearIt")}: ${data.word}`} testID="special-needs-word" style={{ minHeight: hit, justifyContent: "center", alignSelf: "flex-start" }}>
          <Text style={s.word}>{data.word}</Text>
        </Pressable>
      </ScanTarget>
      <View style={s.actions}>
        <Btn label={t("hearIt")} onPress={() => speak(data.word)} testID="special-needs-hear-it" />
      </View>
      <View style={s.actions}>
        <Btn primary label={t("gotIt")} onPress={() => onRecord(true)} testID="special-needs-got-it" />
        <Btn label={t("practiceAgain")} onPress={() => onRecord(false)} testID="special-needs-practice-again" />
      </View>
    </Card>
  );
}

function Slp({ learnerId, data, onRecord }: { learnerId: string; data: SpecialNeedsData["slp"]; onRecord: () => void }) {
  const t = useTranslations("mobile.pages.specialNeeds");
  const tw = useTranslations("learner.specialNeeds");
  const { locale } = useLocale();
  // Same api.getSlpDetail read as the web panel. The placement cue is server English (phonemes.ts),
  // so it shows only in English; the progress line is catalog copy.
  const detail = useData<SlpDetail | null>(() => api.getSlpDetail(learnerId), [learnerId, data.target], null);
  // RT-04: web parity (SpecialNeedsExperience SlpPanel). Without real scoring this is a practice
  // card: the target word and a spoken model, no Record button and no "saved" message.
  return (
    <Card>
      <Tag label={t("target", { target: data.target })} tone="warn" />
      <Text style={s.cardTitle}>{data.word}</Text>
      {data.scoringAvailable ? (
        <>
          <Text style={s.meta}>{t("trialsRecorded", { trials: data.trials })}</Text>
          {data.feedback ? <Text style={s.feedback}>{data.feedback}</Text> : null}
        </>
      ) : (
        <>
          <Text style={s.meta}>{t("speechPractice")}</Text>
          <Text style={s.meta} testID="slp-unavailable">{t("speechUnavailable")}</Text>
        </>
      )}
      {detail.status === "success" && detail.data ? (
        <View style={s.slpDetail}>
          {locale.startsWith("en") ? (
            <>
              <Text style={s.slpDetailTitle}>{tw("slp.howToTitle")}</Text>
              <Text style={s.slpDetailCue}>{detail.data.placementCue}</Text>
            </>
          ) : null}
          <Text style={s.slpDetailProgress}>{tw("slp.progress", { mastered: detail.data.masteredCount, total: detail.data.inventorySize })}</Text>
        </View>
      ) : null}
      <View style={s.actions}>
        <Btn label={t("hearIt")} onPress={() => speak(data.word)} testID="slp-hear-it" />
        {data.scoringAvailable ? <Btn primary label={t("recordTrial")} onPress={onRecord} testID="slp-record" /> : null}
      </View>
    </Card>
  );
}

function Ef({ data, onRecord }: { data: SpecialNeedsData["ef"]; onRecord: (step: number) => void }) {
  const t = useTranslations("mobile.pages.specialNeeds");
  const hit = useHit();
  if (!data) {
    return <Card><Text style={s.feedback} testID="focus-empty">{t("focusEmpty")}</Text></Card>;
  }
  return (
    <Card>
      <Text style={s.cardTitle}>{data.title}</Text>
      <Text style={s.meta}>{data.dueLabel}</Text>
      {data.steps.map((step) => (
        <ScanTarget key={step.n} asChild onActivate={() => onRecord(step.n)} label={step.title}>
          <Pressable onPress={() => onRecord(step.n)} style={[s.stepRow, { minHeight: hit }]} accessibilityRole="checkbox" accessibilityState={{ checked: step.done }}>
            <View style={[s.check, step.done && s.checkOn]}><Text style={s.checkText}>{step.done ? t("ok") : step.n}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.stepTitle}>{step.title}</Text>
              <Text style={s.meta}>{step.time} - {step.energy}</Text>
            </View>
          </Pressable>
        </ScanTarget>
      ))}
    </Card>
  );
}

function Sel({ data, onRecord, onCalm }: { data: SpecialNeedsData["sel"]; onRecord: (code: SelEmotionCode) => void; onCalm: () => void }) {
  const t = useTranslations("mobile.pages.specialNeeds");
  const hit = useHit();
  const [askGrownUp, setAskGrownUp] = React.useState(false);
  const picked = data.picked;
  const calming = picked ? CALMING.has(picked) : false;
  return (
    <Card>
      <Text style={s.cardTitle}>{t("howAreYouFeeling")}</Text>
      <View style={s.feelings}>
        {data.options.map((o) => {
          const label = t(`feeling.${o.code}`);
          const on = picked === o.code;
          const pick = () => { setAskGrownUp(false); onRecord(o.code); };
          return (
            <ScanTarget key={o.code} asChild onActivate={pick} label={label}>
              <Pressable onPress={pick} style={[s.feeling, { minHeight: hit }, on && s.feelingOn]} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} testID={`feeling-${o.code}`}>
                <Text style={s.feelingEmoji}>{o.emoji}</Text>
                <Text style={s.feelingText}>{label}</Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
      {picked ? <Text style={s.feedback}>{t(calming ? "messageCalming" : "messagePositive")}</Text> : null}
      {calming ? (
        <View style={s.actions}>
          <Btn primary label={t("calmBreak")} onPress={onCalm} testID="feelings-calm-break" />
          <Btn label={t("tellGrownUp")} onPress={() => setAskGrownUp(true)} testID="feelings-tell-grown-up" />
        </View>
      ) : null}
      {calming && askGrownUp ? <Text style={s.feedback} testID="feelings-tell-grown-up-body">{t("tellGrownUpBody")}</Text> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 24, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 3, marginBottom: 14, lineHeight: 19 },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  tab: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: C.card, justifyContent: "center" },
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
  action: { flex: 1, justifyContent: "center", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 13, alignItems: "center", backgroundColor: C.card },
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
