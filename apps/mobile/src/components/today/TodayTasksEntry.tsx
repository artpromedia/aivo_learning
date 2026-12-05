import * as React from "react";
import { View } from "react-native";
import { todayScopeKey, type TodayScope } from "@aivo/stage-runtime/learner/today";
import { useTodayTasks } from "@/hooks/useTodayTasks";
import { useTranslations } from "@mobile/i18n";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { resolveDeepRoute } from "@mobile/routeParity";
import { stopSpeaking } from "@mobile/speak";
import { todayHintCache } from "@mobile/lib/todayCache";
import { TodayTasks } from "@mobile/components/learner-stage/TodayTasks";
import { ClassroomLearnerBanner } from "@mobile/components/learning-experience/ClassroomLearnerBanner";
import { LxCapabilityLinks } from "@mobile/components/learning-experience/CapabilityLinks";
import { HolidayTodayCard } from "@mobile/components/HolidayTodayCard";
import { useTodayStudioLaunch } from "@/lib/studio-slices/todayLaunch";
import { MOBILE_OFFLINE_RESERVE_PREFIX, peekOfflineMobileReserveEnvelope, syncMobileReserveEnvelopes } from "@mobile/lib/offline";

export function TodayTasksEntry({ scope, offline = false }: { scope: TodayScope; offline?: boolean }) {
  const t = useTranslations("todayTasks");
  const { navigate, role, authorityUnverified } = useApp();
  const { a11y, presentationMode, tierId, theme } = useLearnerProfile();
  const go = (href: string) => {
    const url = new URL(href, "https://aivo.local");
    const resolved = resolveDeepRoute(role, url.pathname.split("/").filter(Boolean), { source: "internal_link", query: Object.fromEntries(url.searchParams.entries()) });
    if (!resolved || resolved.status !== "match") throw new Error("unavailable");
    stopSpeaking();
    navigate(resolved.intent.screen, { intent: resolved.intent, stageTutor: resolved.intent.params.tutorId });
  };
  const navigateToday = useTodayStudioLaunch(go);
  const today = useTodayTasks(scope, { lesson: t("start"), browse: t("browse"), discovery: t("discovery"), homework: t("work") }, navigateToday, todayHintCache);
  const scopeKey = todayScopeKey(scope);
  const { learnerId, tenantId } = scope;
  const canReadReserve = role === "learner" && today.failure !== "permission" && today.failure !== "stale"
    && today.vm?.primary?.target.kind !== "discovery";
  const canSyncReserve = canReadReserve && !offline && !authorityUnverified && !today.pending && !today.failure
    && (today.vm?.availability === "live" || today.vm?.availability === "partial");
  const [reserve, setReserve] = React.useState<{
    scopeKey: string;
    available: Awaited<ReturnType<typeof peekOfflineMobileReserveEnvelope>>;
  } | null>(null);
  React.useEffect(() => {
    if (!canReadReserve) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      if (controller.signal.aborted) return;
      clearTimeout(timer);
      const available = await peekOfflineMobileReserveEnvelope(learnerId, tenantId);
      if (controller.signal.aborted) return;
      setReserve({ scopeKey, available });
      if (available) timer = setTimeout(read, Math.max(1, Date.parse(available.expiresAt) - Date.now()));
    };
    void Promise.resolve().then(read).then(async () => {
      if (!canSyncReserve || controller.signal.aborted) return;
      await syncMobileReserveEnvelopes(learnerId, undefined, controller.signal);
      await read();
    });
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [canReadReserve, canSyncReserve, learnerId, scopeKey, tenantId]);
  const available = canReadReserve && reserve?.scopeKey === scopeKey ? reserve.available : null;
  const offlineReserve = available ? {
    title: available.title,
    remainingCount: available.remainingCount,
    href: `/learner/studio/${encodeURIComponent(MOBILE_OFFLINE_RESERVE_PREFIX + available.envelopeId)}`,
  } : null;
  React.useEffect(() => () => stopSpeaking(), []);
  return <View style={{ flex: 1, minHeight: 0 }}><ClassroomLearnerBanner /><TodayTasks vm={today.vm}
    onActivate={today.activate} onTaskFocus={today.selectTask} onRefresh={today.reload} onChoose={today.choose} choices={today.choices} choiceBusy={today.choiceBusy}
    pending={today.refreshVisible} loading={today.pending && !today.vm} failure={offline && canReadReserve ? "offline" : today.failure} workAttention={today.workAttention} syncPending={today.syncPending} onRetrySync={today.retrySync}
    minimumTarget={Math.max(56, a11y.hitTarget)} theme={theme.dark ? "dark" : "light"} band={tierId === "high" ? "secondary" : tierId} reducedMotion={a11y.reduceMotion} pictureFirst={presentationMode === "safe_unknown" || presentationMode === "pre_symbolic" || presentationMode === "non_verbal"}
    onNavigate={navigateToday} offlineReserve={offlineReserve} role={role} secondary={<><LxCapabilityLinks variant="learner" learnerId={scope.learnerId} /><HolidayTodayCard learnerId={scope.learnerId} /></>} /></View>;
}
