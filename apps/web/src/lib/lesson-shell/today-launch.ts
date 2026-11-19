import { deriveTaskActivationCommandId, TodayIdSchema } from "@aivo/tutor-surface-protocol";
import type { PrepareLessonResponse } from "@aivo/lesson-shell/client";

export interface TodayStageTarget {
  lessonId?: string;
  objectiveId?: string;
  graphSkillId?: string;
  taskOccurrenceId?: string;
  commandId?: string;
  invalid?: true;
}

export function readTodayStageTarget(
  query: Record<string, unknown> | undefined,
  scope: { learnerId: string; tenantId?: string | null },
): TodayStageTarget | null {
  const { lessonId, objectiveId, taskOccurrenceId, commandId } = query ?? {};
  const fields = [lessonId, objectiveId, taskOccurrenceId, commandId];
  if (fields.every((value) => value === undefined)) return null;
  if (fields.some((value) => value !== undefined && !TodayIdSchema.safeParse(value).success) ||
      Boolean(taskOccurrenceId) !== Boolean(commandId)) return { invalid: true };
  for (const key of ["resume", "graphSkillId"] as const) {
    if (query?.[key] !== undefined && !TodayIdSchema.safeParse(query[key]).success) return { invalid: true };
  }
  const target = { lessonId, objectiveId, graphSkillId: query?.graphSkillId, taskOccurrenceId, commandId } as TodayStageTarget;
  if (target.taskOccurrenceId) {
    if (!scope.tenantId || !scope.learnerId || target.taskOccurrenceId.length > 160) return { invalid: true };
    const expected = deriveTaskActivationCommandId({
      tenantId: scope.tenantId, learnerId: scope.learnerId, occurrenceId: target.taskOccurrenceId, attemptOrdinal: 1,
    });
    if (target.commandId !== expected) return { invalid: true };
  }
  return target;
}

export function matchesTodayPrepare(
  data: PrepareLessonResponse,
  target: TodayStageTarget,
  resumeSessionId?: string,
): boolean {
  if (target.invalid) return false;
  const binding = data.todayBinding;
  if (!binding) return true;
  return Boolean(data.sessionId && data.lesson) &&
    (!resumeSessionId || data.sessionId === resumeSessionId) &&
    (!target.lessonId || binding.lessonId === target.lessonId) &&
    (!target.objectiveId || binding.objectiveId === target.objectiveId) &&
    (!target.graphSkillId || binding.graphSkillId === target.graphSkillId) &&
    (!target.commandId || binding.commandId === target.commandId) &&
    (!target.taskOccurrenceId || binding.taskOccurrenceId === target.taskOccurrenceId);
}
