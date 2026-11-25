"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { TodayScope } from "@aivo/stage-runtime/learner/today";
import { useTodayTasks } from "@/hooks/useTodayTasks";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { TodayTasks } from "@/components/learner/stage/TodayTasks";
import { TopicIntake } from "@/components/learner/TopicIntake";
import { HolidayTodayCard } from "@/components/learner/HolidayTodayCard";
import { CapabilityLinks } from "@/components/learning-experience/CapabilityLinks";
import { ClassroomLiveCard } from "@/components/learning-experience/ClassroomExperience";
import { DEFAULT_LEARNING_EXPERIENCE_FLAGS, type LearningExperienceFlags } from "@/lib/learning-experience/feature-disabled";
import { browserTodayCache } from "@/lib/today-cache";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { MISSION_KIND_EVENT_ID } from "@/components/learner/home/MissionCard";
import { useTodayStudioLaunch } from "@/lib/studio-slices/todayLaunch";

export function TodayTasksEntry({ scope, holidayPlans, classroomLiveSessions, learningExperienceFlags = DEFAULT_LEARNING_EXPERIENCE_FLAGS }: {
  scope: TodayScope; holidayPlans?: boolean; classroomLiveSessions?: boolean; learningExperienceFlags?: LearningExperienceFlags;
}) {
  const t = useTranslations("todayTasks");
  const router = useRouter();
  const presentation = useLearnerPresentation(scope.learnerId);
  const highContrast = useMediaFlag("(prefers-contrast: more)", false);
  const home = presentation.homePresentation({ narrow: false });
  const navigateToday = useTodayStudioLaunch((href) => router.push(href));
  const today = useTodayTasks(scope, { lesson: t("start"), browse: t("browse"), discovery: t("discovery"), homework: t("work") }, navigateToday, browserTodayCache);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const task = today.vm?.primary;
    if (!task) return;
    const kind = task.target.kind === "resume" ? "continue" : task.target.kind === "lesson" ? "start" : task.target.kind === "browse" ? "chooseTutor" : task.target.kind === "assignment" || task.target.kind === "homework" ? "homeworkFirst" : null;
    if (!kind) return;
    const state = today.vm?.availability === "cached" ? "stale" : task.target.kind === "resume" ? "resume" : kind === "chooseTutor" ? "empty" : "ready";
    const signature = `${scope.accountId}:${scope.learnerId}:${task.id}:${state}:${home.mode}`;
    if (signature === shown.current) return;
    shown.current = signature;
    trackLearnerEvent("mission_shown", { state, kind: MISSION_KIND_EVENT_ID[kind], mode: home.mode });
  }, [scope.accountId, scope.learnerId, today.vm, home.mode]);
  return <TodayTasks vm={today.vm} onActivate={(task) => {
    if (today.activate(task) && task.target.kind === "resume") trackLearnerEvent("mission_resumed", { kind: MISSION_KIND_EVENT_ID.continue, tutor: task.target.tutorId });
  }} onTaskFocus={today.selectTask} onRefresh={today.reload} onChoose={today.choose} choices={today.choices}
    choiceBusy={today.choiceBusy} pending={today.refreshVisible} loading={today.pending && !today.vm} failure={today.failure} workAttention={today.workAttention} syncPending={today.syncPending} onRetrySync={today.retrySync}
    minimumTarget={Math.max(56, presentation.density.hitTarget)} pictureFirst={presentation.resolution.mode === "safe_unknown" || home.bespokePreSymbolic || home.profile === "non_verbal"}
    theme={highContrast ? "high-contrast" : "light"} secondary={<>
      <CapabilityLinks learnerId={scope.learnerId} flags={learningExperienceFlags} />
      <TopicIntake learnerId={scope.learnerId} />
      {holidayPlans && <HolidayTodayCard learnerId={scope.learnerId} />}
      <ClassroomLiveCard enabled={classroomLiveSessions ?? false} />
    </>} />;
}
