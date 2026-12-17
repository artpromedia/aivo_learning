import * as React from "react";
import { Alert, Linking, ScrollView, View, useWindowDimensions } from "react-native";
import { Text } from "../ApprovedType";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import type { TodayTask } from "@aivo/tutor-surface-protocol";
import type { StageBand } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { todayCompletedTasks, todayDayDisposition } from "@aivo/stage-runtime/learner/today";
import type { TodayTasksProps } from "@/lib/today-task-props";
import { HELP_HREF } from "@/lib/help";
import { useLocale, useTranslations } from "@mobile/i18n";
import { RADIUS, FONT } from "@mobile/theme";
import { StageAudioButtonNative } from "./StageAudioControlsNative";
import { sharedNativeStageAudio } from "./nativeMediaPort";
import { Icon } from "@mobile/icons";
import { StageAction } from "./StageAction.native";
import { useParentalGate } from "@mobile/components/ParentalGate";

const TUTOR_SUBJECT_ICON: Record<string, string> = {
  nova: "hash",
  sage: "resources",
  spark: "brain",
  chrono: "syllabus",
  pixel: "code",
  echo: "mic",
  harmony: "heart",
  atlas: "globe",
  cadence: "music",
  vigor: "activity",
  lingua: "globe",
  forge: "wrench",
  compass: "compass",
  muse: "palette",
};

const TODAY_AUDIO_STAGE = { sessionId: "today", problemId: "primary", revision: 0 };
export function TodayTasks({ vm, onActivate, onTaskFocus, onRefresh, onChoose, choices, choiceBusy, pending, loading, failure, workAttention, syncPending, onRetrySync, minimumTarget = 56, pictureFirst, theme = "light", band = "middle", reducedMotion = true, secondary, onNavigate, offlineReserve, role }: Omit<TodayTasksProps, "secondary"> & {
  secondary?: React.ReactNode;
  onNavigate: (path: string) => void;
  band?: StageBand;
  reducedMotion?: boolean;
  offlineReserve?: { title: string; href: string; remainingCount: number } | null;
  /** Caller role: adult roles bypass the parental gate; learner (or omitted) is gated. */
  role?: string;
}) {
  const t = useTranslations("todayTasks");
  const stageT = useTranslations("learnerStage");
  const statesT = useTranslations("common.states");
  const missionT = useTranslations("learner.home.mission");
  const { locale } = useLocale();
  const [more, setMore] = React.useState(false);
  const [retryShown, setRetryShown] = React.useState(false);
  const { width, height } = useWindowDimensions();
  const compact = width >= 768 && height <= 820;
  const insets = React.useContext(SafeAreaInsetsContext);
  const palette = T.themes[theme];
  const primary = vm?.primary;
  const disposition = todayDayDisposition(vm, failure);
  const useReserve = offlineReserve && failure !== "permission" && failure !== "stale" && primary?.target.kind !== "discovery"
    && (vm?.availability === "cached" || vm?.availability === "unavailable"
      || failure === "offline" || failure === "unavailable" || failure === "timeout");
  const completed = todayCompletedTasks(vm);
  const nonWork = !primary || primary.target.kind === "calm" || primary.target.kind === "browse";
  const stopping = (disposition === "finished" || disposition === "deferred") && nonWork;
  const blocked = disposition === "unavailable" && nonWork;
  const visibleAdditional = (vm?.additional ?? []).filter((task) => !stopping || task.state !== "completed");
  const spoken = useReserve ? offlineReserve.title : disposition === "finished" ? t("finished") : disposition === "deferred" ? t("deferred") : primary?.title ?? t("title");
  const date = vm?.civilDay ? new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${vm.civilDay}T12:00:00Z`)) : null;
  const artwork = (task: TodayTask, size: number) => {
    const iconName = "tutorId" in task.target
      ? (TUTOR_SUBJECT_ICON[task.target.tutorId] ?? "resources")
      : task.target.kind === "discovery"
        ? "compass"
        : task.target.kind === "calm"
          ? "calm"
          : "resources";
    return <Icon name={iconName} size={Math.min(size, 48)} color={palette.ink} />;
  };
  const preferences = { theme, band, reducedMotion, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: locale === "ar" ? "rtl" as const : "ltr" as const };
  const label = (task: TodayTask) => task.target.kind === "resume" ? t("resume") : task.target.kind === "choice" ? t("choose") : t("start");
  const canStart = (task: TodayTask) => (task.state === "ready" || task.state === "in-progress") && vm?.availability !== "cached" && vm?.availability !== "unavailable";
  const button = ({ testID }: { testID: string }, title: string, onPress: () => void | Promise<void>, main = false, disabled = false, expanded?: boolean) => <StageAction actionId={testID} label={title} primary={main} minimumTarget={Math.max(minimumTarget, main ? 64 : 56)} disabled={disabled} expanded={expanded} preferences={preferences} onPress={onPress}>{title}</StageAction>;
  const action = (task: TodayTask, main = false) => task.target.kind === "choice" ? <View style={{ gap: T.geometry.gap }} accessibilityState={{ busy: !!choiceBusy }}>
    {(choices[task.id] ?? []).map((choice) => <React.Fragment key={choice.id}>{button({ testID: `today-choice-${choice.id}` }, choice.title, () => onChoose(task, choice.id), main, choiceBusy || !canStart(task))}</React.Fragment>)}
    {!(choices[task.id]?.length) && button({ testID: `today-choice-retry-${task.id}` }, t("retry"), onRefresh)}
  </View> : <StageAction actionId={`today-start-${task.id}`} label={`${label(task)}: ${task.title}`} primary={main} minimumTarget={Math.max(minimumTarget, main ? 64 : 56)} disabled={!canStart(task)} preferences={preferences} onFocus={() => onTaskFocus?.(task.id)} onPress={() => onActivate(task)}>{label(task)}</StageAction>;
  const text = { color: palette.ink, fontFamily: FONT.body, fontSize: T.type.control, lineHeight: T.type.controlLine };
  const panel = { backgroundColor: palette.card, borderColor: theme === "high-contrast" ? palette.ink : `${palette.ink}2e`, borderWidth: 1, borderRadius: RADIUS.card, padding: width >= 768 && !compact ? T.geometry.inset : T.geometry.compactInset, gap: T.geometry.gap };
  const work = button({ testID: "today-work" }, t("work"), () => onNavigate("/learner/work"));
  const nav = <View style={{ gap: T.geometry.gap, flexDirection: width >= 768 ? "row" : "column" }}>{work}{button({ testID: "today-calm" }, t("calm"), () => onNavigate("/learner/calm"))}</View>;
  const { runGated, gateElement } = useParentalGate(!role || role === "learner");
  const openHelp = () => {
    runGated(() => {
      void Linking.openURL(HELP_HREF).catch(() => {
        Alert.alert(stageT("help"), statesT("errorTitle"));
      });
    });
  };
  return <ScrollView testID="today-tasks" accessibilityLabel={t("title")} contentContainerStyle={{ width: "100%", maxWidth: 960, alignSelf: "center", gap: T.geometry.gap,
    padding: width >= 768 ? T.geometry.inset : T.geometry.compactInset, paddingBottom: Math.max(T.geometry.compactInset, insets?.bottom ?? 0) }} keyboardShouldPersistTaps="handled">
    {gateElement}
    <View style={{ minHeight: 64, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: T.geometry.gap }}>
      <View style={{ flex: 1 }}><Text style={text}>{t("greeting")}</Text><Text accessibilityRole="header" style={{ ...text, fontSize: width >= 768 ? T.type.todayTitle : T.type.prompt, lineHeight: width >= 768 ? T.type.todayTitleLine : T.type.todayCompactTitleLine }}>{t("title")}</Text>{date && <Text style={text}>{date}</Text>}
        {offlineReserve && <Text testID={`today-offline-reserve-depth-${offlineReserve.remainingCount}`} style={text}>{missionT("readyOffline")}</Text>}
      </View>
      <StageAudioButtonNative actionId="today-replay" audio={sharedNativeStageAudio()} stage={TODAY_AUDIO_STAGE} preferences={preferences} minimumTarget={Math.max(56, minimumTarget)} guidance={{ cueId: "today-primary", segment: { id: "today-primary", locale: /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(locale) ? locale : "en", text: spoken.slice(0, 600), captionText: spoken.slice(0, 600), source: "tts" }, availability: "manual", a11yLabel: t("replay") }} />

    </View>
    {useReserve ? <View testID="today-offline-reserve" style={panel}>
      <Text accessibilityRole="header" style={{ ...text, fontSize: T.type.prompt, lineHeight: T.type.promptLine }}>{offlineReserve.title}</Text>
      {button({ testID: "today-start-offline-reserve" }, t("start"), () => onNavigate(offlineReserve.href), true)}
    </View> : primary && !stopping && !blocked ? <View testID="today-primary" style={{ ...panel, flexDirection: compact ? "row" : "column", alignItems: compact ? "center" : "stretch" }}>
      <View style={{ flex: compact ? 1 : undefined, flexDirection: "row", alignItems: "center", gap: T.geometry.gap }}>
        <View style={{ backgroundColor: palette.background, borderRadius: RADIUS.card }}>{artwork(primary, pictureFirst || compact ? 96 : width >= 768 ? 128 : 112)}</View>
        {!pictureFirst && <View style={{ flex: 1, gap: T.geometry.gap }}><Text accessibilityRole="header" style={{ ...text, fontSize: T.type.prompt, lineHeight: T.type.promptLine }}>{primary.title}</Text></View>}
      </View>
      <View style={compact ? { width: "28%" } : undefined}>{action(primary, true)}</View>
    </View> : stopping ? <View testID={disposition === "finished" ? "today-finished" : "today-deferred"} style={panel}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: T.geometry.gap }}>
        <Icon name={disposition === "finished" ? "check" : "calm"} size={pictureFirst ? 96 : 64} color={palette.ink} />
        <View style={{ flex: 1, gap: T.geometry.gap }}>
          <Text accessibilityRole="header" style={{ ...text, fontSize: T.type.prompt, lineHeight: T.type.promptLine }}>{disposition === "finished" ? t("finished") : t("deferred")}</Text>
          {disposition === "finished" && <Text style={text}>{t("finishedDetail")}</Text>}
        </View>
      </View>
      {completed.length > 0 && <View accessibilityLabel={t("finishedCount", { count: completed.length })} style={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap }}>
        {completed.map((task) => <View key={task.id} testID={`today-done-${task.id}`} accessible accessibilityLabel={task.title} style={{ flexDirection: "row", alignItems: "center", gap: T.geometry.gap, minHeight: Math.max(56, minimumTarget), padding: T.geometry.gap, borderWidth: 1, borderColor: `${palette.ink}2e`, borderRadius: RADIUS.card }}>
          {artwork(task, 40)}{!pictureFirst && <Text style={text}>{task.title}</Text>}<Icon name="check" size={24} color={palette.ink} />
        </View>)}
      </View>}
    </View> : <View style={{ ...panel, minHeight: 200 }}><Text style={text}>{failure || vm?.availability === "unavailable" || vm?.availability === "partial" || vm?.availability === "cached" ? t("unavailable") : pending ? t("pending") : loading ? null : t("empty")}</Text><View style={compact ? { width: "28%" } : undefined}>{(retryShown || !loading || pending) && button({ testID: "today-refresh" }, t("retry"), () => { setRetryShown(true); onRefresh(); }, true)}</View></View>}
    {!pictureFirst && !!visibleAdditional.length && <View style={{ flexDirection: "row", gap: T.geometry.gap }}>{visibleAdditional.slice(0, 2).map((task) => <View key={task.id} style={{ ...panel, flex: 1, minWidth: 0, padding: T.geometry.compactInset, flexDirection: compact ? "row" : "column", alignItems: compact ? "center" : "stretch" }}><View style={{ alignItems: "center", backgroundColor: palette.background, borderRadius: RADIUS.card }}>{artwork(task, compact ? 64 : 80)}</View><View style={{ flex: 1, gap: T.geometry.gap }}><Text accessibilityRole="header" style={{ ...text, flex: 1 }}>{task.title}</Text>{action(task)}</View></View>)}{visibleAdditional.length === 1 && <View style={{ flex: 1 }} />}</View>}
    {(failure || pending || workAttention || vm?.availability === "partial" || vm?.availability === "cached") && <Text style={text} accessibilityLiveRegion="polite">{failure ? t("unavailable") : vm?.availability === "cached" ? t("cached", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(vm.asOf)) }) : vm?.availability === "partial" ? t("partial") : ""}{pending && !failure ? ` ${t("pending")}` : ""}{workAttention ? ` ${t("workStatus")}` : ""}</Text>}
    {failure && primary ? button({ testID: "today-recover" }, t("retry"), onRefresh) : null}
    {syncPending && <View style={{ gap: T.geometry.gap }}><Text style={text} accessibilityLiveRegion="polite">{t("sync")}</Text>{button({ testID: "today-sync" }, t("retry"), onRetrySync)}</View>}
    <View style={{ flexDirection: compact ? "row" : "column", gap: T.geometry.gap }}>
      {pictureFirst ? <View testID="today-support" style={{ flex: compact ? 2 : undefined, flexDirection: width >= 768 ? "row" : "column", gap: T.geometry.gap }}>
        <StageAction actionId="today-break" label={t("calm")} minimumTarget={Math.max(minimumTarget, 64)} preferences={preferences} onPress={() => onNavigate("/learner/calm")}>{t("calm")}</StageAction>
        <StageAction actionId="today-help-direct" label={stageT("help")} minimumTarget={Math.max(minimumTarget, 64)} preferences={preferences} onPress={openHelp}>{stageT("help")}</StageAction>
      </View> : width >= 768 ? <View style={{ flex: compact ? 2 : undefined }}>{nav}</View> : null}
      <View style={{ flex: compact ? 1 : undefined }}>{button({ testID: "today-more" }, t("more"), () => setMore((value) => !value), false, false, more)}</View>
    </View>
    {more && <View accessibilityLabel={t("more")} style={{ gap: T.geometry.gap }}>
      {pictureFirst && primary && <Text style={text}>{primary.title}</Text>}
      {pictureFirst ? work : width < 768 ? nav : null}
      {visibleAdditional.slice(pictureFirst ? 0 : 2).map((task) => <View key={task.id} style={panel}><Text style={text}>{task.title}</Text>{action(task)}</View>)}
      {button({ testID: "today-browse" }, t("browse"), () => onNavigate("/learner/stages"))}
      {!pictureFirst && button({ testID: "today-help" }, stageT("help"), openHelp)}
      {secondary}
    </View>}
  </ScrollView>;
}
