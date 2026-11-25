import * as React from "react";
import { View } from "react-native";
import type { TodayScope } from "@aivo/stage-runtime/learner/today";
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

export function TodayTasksEntry({ scope }: { scope: TodayScope }) {
  const t = useTranslations("todayTasks");
  const { navigate, role } = useApp();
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
  React.useEffect(() => () => stopSpeaking(), []);
  return <View style={{ flex: 1, minHeight: 0 }}><ClassroomLearnerBanner /><TodayTasks vm={today.vm}
    onActivate={today.activate} onTaskFocus={today.selectTask} onRefresh={today.reload} onChoose={today.choose} choices={today.choices} choiceBusy={today.choiceBusy}
    pending={today.refreshVisible} loading={today.pending && !today.vm} failure={today.failure} workAttention={today.workAttention} syncPending={today.syncPending} onRetrySync={today.retrySync}
    minimumTarget={Math.max(56, a11y.hitTarget)} theme={theme.dark ? "dark" : "light"} band={tierId === "high" ? "secondary" : tierId} reducedMotion={a11y.reduceMotion} pictureFirst={presentationMode === "safe_unknown" || presentationMode === "pre_symbolic" || presentationMode === "non_verbal"}
    onNavigate={navigateToday} secondary={<><LxCapabilityLinks variant="learner" learnerId={scope.learnerId} /><HolidayTodayCard learnerId={scope.learnerId} /></>} /></View>;
}
