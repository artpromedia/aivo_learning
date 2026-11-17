import * as React from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import type { TodayTask } from "@aivo/tutor-surface-protocol";
import type { TodayTasksProps } from "@/lib/today-task-props";
import { useLocale, useTranslations } from "@mobile/i18n";
import { RADIUS, FONT } from "@mobile/theme";
import { StageAudioButtonNative } from "./StageAudioControlsNative";
import { sharedNativeStageAudio } from "./nativeMediaPort";
import { TutorTileBox } from "@mobile/components/TutorTile";
import { Icon } from "@mobile/icons";
import { StageAction } from "./StageAction.native";

const TODAY_AUDIO_STAGE = { sessionId: "today", problemId: "primary", revision: 0 };
export function TodayTasks({ vm, onActivate, onTaskFocus, onRefresh, onChoose, choices, choiceBusy, pending, loading, failure, workAttention, syncPending, onRetrySync, minimumTarget = 56, pictureFirst, theme = "light", secondary, onNavigate }: Omit<TodayTasksProps, "secondary"> & { secondary?: React.ReactNode; onNavigate: (path: string) => void }) {
  const t = useTranslations("todayTasks");
  const { locale } = useLocale();
  const [more, setMore] = React.useState(false);
  const [retryShown, setRetryShown] = React.useState(false);
  const { width } = useWindowDimensions();
  const insets = React.useContext(SafeAreaInsetsContext);
  const palette = T.themes[theme];
  const primary = vm?.primary;
  const preferences = { theme, band: "middle" as const, reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: locale === "ar" ? "rtl" as const : "ltr" as const };
  const label = (task: TodayTask) => task.target.kind === "resume" ? t("resume") : task.target.kind === "choice" ? t("choose") : t("start");
  const canStart = (task: TodayTask) => (task.state === "ready" || task.state === "in-progress") && vm?.availability !== "cached" && vm?.availability !== "unavailable";
  const button = ({ testID }: { testID: string }, title: string, onPress: () => void | Promise<void>, main = false, disabled = false, expanded?: boolean) => <StageAction actionId={testID} label={title} primary={main} minimumTarget={Math.max(minimumTarget, main ? 64 : 56)} disabled={disabled} expanded={expanded} preferences={preferences} onPress={onPress}>{title}</StageAction>;
  const action = (task: TodayTask, main = false) => task.target.kind === "choice" ? <View style={{ gap: T.geometry.gap }} accessibilityState={{ busy: !!choiceBusy }}>
    {(choices[task.id] ?? []).map((choice) => <React.Fragment key={choice.id}>{button({ testID: `today-choice-${choice.id}` }, choice.title, () => onChoose(task, choice.id), main, choiceBusy || !canStart(task))}</React.Fragment>)}
    {!(choices[task.id]?.length) && button({ testID: `today-choice-retry-${task.id}` }, t("retry"), onRefresh)}
  </View> : <StageAction actionId={`today-start-${task.id}`} label={`${label(task)}: ${task.title}`} primary={main} minimumTarget={Math.max(minimumTarget, main ? 64 : 56)} disabled={!canStart(task)} preferences={preferences} onFocus={() => onTaskFocus?.(task.id)} onPress={() => onActivate(task)}>{label(task)}</StageAction>;
  const text = { color: palette.ink, fontFamily: FONT.body, fontSize: T.type.control, lineHeight: T.type.controlLine };
  const panel = { backgroundColor: palette.card, borderColor: palette.border, borderWidth: 1, borderRadius: RADIUS.card, padding: width >= 768 ? T.geometry.inset : T.geometry.compactInset, gap: T.geometry.gap };
  const nav = <View style={{ gap: T.geometry.gap, flexDirection: width >= 768 ? "row" : "column" }}>{button({ testID: "today-work" }, t("work"), () => onNavigate("/learner/work"))}{button({ testID: "today-calm" }, t("calm"), () => onNavigate("/learner/calm"))}</View>;
  return <ScrollView testID="today-tasks" accessibilityLabel={t("title")} contentContainerStyle={{ width: "100%", maxWidth: 960, alignSelf: "center", gap: T.geometry.gap,
    padding: width >= 768 ? T.geometry.inset : T.geometry.compactInset, paddingBottom: Math.max(T.geometry.compactInset, insets?.bottom ?? 0) }} keyboardShouldPersistTaps="handled">
    <View style={{ minHeight: 64, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: T.geometry.gap }}>
      <Text accessibilityRole="header" style={{ ...text, flex: 1, fontSize: width >= 768 ? T.type.todayTitle : T.type.prompt, lineHeight: width >= 768 ? T.type.todayTitleLine : T.type.todayCompactTitleLine }}>{t("title")}</Text>
      <StageAudioButtonNative audio={sharedNativeStageAudio()} stage={TODAY_AUDIO_STAGE} preferences={preferences} minimumTarget={Math.max(56, minimumTarget)} guidance={{ cueId: "today-primary", segment: { id: "today-primary", locale: /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(locale) ? locale : "en", text: (primary?.title ?? t("title")).slice(0, 600), captionText: (primary?.title ?? t("title")).slice(0, 600), source: "tts" }, availability: "manual", a11yLabel: t("replay") }} />
    </View>
    {(failure || pending || workAttention || vm?.availability === "partial" || vm?.availability === "cached") && <Text style={text} accessibilityLiveRegion="polite">{failure ? t("unavailable") : vm?.availability === "cached" ? t("cached", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(vm.asOf)) }) : vm?.availability === "partial" ? t("partial") : ""}{pending && !failure ? ` ${t("pending")}` : ""}{workAttention ? ` ${t("workStatus")}` : ""}</Text>}
    {primary ? <View testID="today-primary" style={{ ...panel, minHeight: 200, ...(width >= 768 ? { maxHeight: 264 } : {}) }}>
      <ScrollView style={{ flexShrink: 1 }}><View style={{ flexDirection: "row", alignItems: "center", gap: T.geometry.gap }}>
        {"tutorId" in primary.target ? <TutorTileBox tutorKey={primary.target.tutorId} size={80} /> : <Icon name="book" size={64} color={palette.ink} />}
        {!pictureFirst && <Text accessibilityRole="header" style={{ ...text, flex: 1, fontSize: T.type.prompt, lineHeight: T.type.promptLine }}>{primary.title}</Text>}
      </View></ScrollView>
      {action(primary, true)}
    </View> : <View style={{ ...panel, minHeight: 200 }}><Text style={text}>{failure || vm?.availability === "unavailable" || vm?.availability === "partial" || vm?.availability === "cached" ? t("unavailable") : pending ? t("pending") : loading ? null : t("empty")}</Text>{(retryShown || !loading || pending) && button({ testID: "today-refresh" }, t("retry"), () => { setRetryShown(true); onRefresh(); }, true)}</View>}
    {failure && primary ? button({ testID: "today-recover" }, t("retry"), onRefresh) : null}
    {syncPending && <View style={{ gap: T.geometry.gap }}><Text style={text} accessibilityLiveRegion="polite">{t("sync")}</Text>{button({ testID: "today-sync" }, t("retry"), onRetrySync)}</View>}
    {width >= 768 && !pictureFirst ? nav : null}
    {button({ testID: "today-more" }, t("more"), () => setMore((value) => !value), false, false, more)}
    {more && <View accessibilityLabel={t("more")} style={{ gap: T.geometry.gap }}>
      {pictureFirst && primary && <Text style={text}>{primary.title}</Text>}
      {width < 768 || pictureFirst ? nav : null}
      {(vm?.additional ?? []).map((task) => <View key={task.id} style={panel}><Text style={text}>{task.title}</Text>{action(task)}</View>)}
      {button({ testID: "today-browse" }, t("browse"), () => onNavigate("/learner/stages"))}
      {secondary}
    </View>}
  </ScrollView>;
}
