import {
  TodayMissionSourceSchema,
  TodayTargetSchema,
  TodayTargetV2Schema,
  TodayTasksVMSchema,
  TodayTaskSchema,
  deriveTaskActivationCommandId,
} from "@aivo/tutor-surface-protocol";
import type {
  TodayDiscoveryProjection,
  TodayEvent,
  TodayTarget,
  TodayTargetV2,
  TodayTask,
  TodayTaskV2,
  TodayTasksV2VM,
  TodayTasksVM,
} from "@aivo/tutor-surface-protocol";

export type TodayScope = Readonly<{ accountId: string; tenantId: string; learnerId: string }>;
export const todayScopeKey = (scope: TodayScope) => JSON.stringify([scope.accountId, scope.tenantId, scope.learnerId]);
const eligible = (task: Pick<TodayTask | TodayTaskV2, "state">) =>
  task.state === "ready" || task.state === "in-progress";

export function todayTargetHref(input: TodayTarget): string | null {
  const target = TodayTargetSchema.parse(input);
  const stage = (tutor: string, query: Record<string, string> = {}) => {
    const suffix = new URLSearchParams(query).toString();
    return `/learner/stage/${encodeURIComponent(tutor)}${suffix ? `?${suffix}` : ""}`;
  };
  switch (target.kind) {
    case "resume": return stage(target.tutorId, { resume: target.sessionId });
    case "lesson": return stage(target.tutorId, target.lessonId ? { lessonId: target.lessonId } : {});
    case "assignment": return stage(target.tutorId, { assignmentId: target.assignmentId, assignmentVersion: String(target.assignmentVersion), entrySource: "teacher_assigned" });
    case "homework": return target.assignmentId ? `/learner/homework/${encodeURIComponent(target.assignmentId)}` : "/learner/homework";
    case "holiday": return stage(target.tutorId, { holidayItem: target.holidayItemId });
    case "targeted": return stage(target.tutorId, { graphSkillId: target.graphSkillId });
    case "classwork": return `/learner/classwork/${encodeURIComponent(target.itemId)}`;
    case "review": return `/learner/review/${encodeURIComponent(target.checkId)}`;
    case "discovery": return "/learner/baseline";
    case "browse": return "/learner/stages";
    case "calm": return "/learner/calm";
    case "choice": return null;
  }
}

export function todayTargetHrefV2(input: TodayTarget | TodayTargetV2): string | null {
  const target = TodayTargetV2Schema.parse(input);
  const stage = (tutor: string, query: Record<string, string> = {}) => {
    const suffix = new URLSearchParams(query).toString();
    return `/learner/stage/${encodeURIComponent(tutor)}${suffix ? `?${suffix}` : ""}`;
  };
  switch (target.kind) {
    case "discovery": {
      if (target.action === "hold") return null;
      return target.sessionId
        ? `/learner/baseline?sessionId=${encodeURIComponent(target.sessionId)}`
        : "/learner/baseline";
    }
    case "lesson": {
      const query: Record<string, string> = {};
      if (target.lessonId) query.lessonId = target.lessonId;
      if (target.objectiveId) query.objectiveId = target.objectiveId;
      return stage(target.tutorId, query);
    }
    case "enrichment": {
      return `/learner/enrichment/${encodeURIComponent(target.offerId)}?kind=${encodeURIComponent(target.activityKind)}&subject=${encodeURIComponent(target.subjectKey)}`;
    }
    default:
      return todayTargetHref(target);
  }
}

export function canLaunchTodayTask(
  task: TodayTask | TodayTaskV2,
  discovery?: TodayDiscoveryProjection | null,
): boolean {
  if (!eligible(task)) return false;
  if (task.target.kind === "discovery") {
    if ("action" in task.target && task.target.action === "hold") return false;
    if (discovery && !discovery.launchAllowed) return false;
    if (discovery && discovery.status === "complete") return false;
    return true;
  }
  if (task.target.kind === "calm") return true;
  if (
    discovery &&
    (discovery.status === "learner_ready" ||
      discovery.status === "paused_resumable" ||
      discovery.status === "awaiting_adult" ||
      discovery.status === "awaiting_server")
  ) {
    return false;
  }
  return todayTargetHrefV2(task.target) !== null;
}

export function selectTodayTasks(vm: TodayTasksVM, requiredPriority: readonly string[] = []): TodayTasksVM {
  const all = [vm.primary, ...vm.additional].filter((task): task is TodayTask => task !== null);
  const unique = all.filter((task, index) => all.findIndex((candidate) => candidate.id === task.id) === index);
  const primary = requiredPriority.map((id) => unique.find((task) => task.id === id && eligible(task))).find(Boolean)
    ?? unique.find((task) => task.target.kind === "resume" && eligible(task))
    ?? unique.find((task) => task.target.kind !== "calm" && eligible(task))
    ?? null;
  return { ...vm, primary, additional: unique.filter((task) => task.id !== primary?.id) };
}

export function resolveTodaySources(input: {
  plan: TodayTasksVM | null; mission: TodayTasksVM | null;
  discovery?: TodayTask | null; discoveryAsOf?: string; requiredPriority?: readonly string[];
  dayComplete?: boolean;
}): TodayTasksVM | null {
  const plan = input.plan ? selectTodayTasks(input.plan, input.requiredPriority) : null;
  const mission = input.mission ? selectTodayTasks(input.mission) : null;
  const planDisposition = plan ? todayDayDisposition(plan) : null;
  const selected =
    plan &&
    (plan.primary || input.dayComplete === true || planDisposition === "finished" || planDisposition === "deferred") &&
    (plan.availability === "live" || plan.availability === "partial")
      ? plan
      : mission?.primary
        ? mission
        : plan ?? mission;
  if (!selected && input.discovery && eligible(input.discovery) && input.discoveryAsOf) return TodayTasksVMSchema.parse({
    schemaVersion: 1, source: "mission", planId: null, civilDay: null, civilDayEndsAt: null, timeZone: null,
    asOf: input.discoveryAsOf, primary: input.discovery, additional: [], availability: "live",
  });
  if (!selected || !input.discovery || !eligible(input.discovery)) return selected;
  return { ...selected, primary: input.discovery, additional: [selected.primary, ...selected.additional].filter((task): task is TodayTask => task !== null && task.id !== input.discovery?.id) };
}

export function missionToToday(input: {
  kind: "continue" | "homeworkFirst" | "start" | "chooseTutor";
  tutorSlug: string | null; resumeSessionId: string | null; lessonId?: string | null;
  title: string | null; estimatedMinutesRemaining: number | null; dueAt: string | null;
}, asOf: string, labels: { lesson: string; browse: string; homework?: string }): TodayTasksVM {
  input = TodayMissionSourceSchema.parse(input);
  let task: TodayTask | null = null;
  if (input.kind === "continue" && input.tutorSlug && input.resumeSessionId) {
    const parsed = TodayTaskSchema.safeParse({ id: `resume:${input.resumeSessionId}`, title: input.title ?? labels.lesson,
      target: { kind: "resume", tutorId: input.tutorSlug, sessionId: input.resumeSessionId }, state: "in-progress",
      ...(input.estimatedMinutesRemaining ? { durationMinutes: input.estimatedMinutesRemaining } : {}) });
    if (parsed.success) task = parsed.data;
  } else if (input.kind === "start" && input.tutorSlug) {
    const parsed = TodayTaskSchema.safeParse({ id: `lesson:${input.tutorSlug}`, title: input.title ?? labels.lesson,
      target: { kind: "lesson", tutorId: input.tutorSlug, ...(input.lessonId ? { lessonId: input.lessonId } : {}) }, state: "ready" });
    if (parsed.success) task = parsed.data;
  } else if (input.kind === "homeworkFirst") {
    task = { id: "homework", title: input.title ?? labels.homework ?? labels.lesson, target: { kind: "homework" }, state: "ready",
      ...(input.dueAt ? { dueAt: input.dueAt } : {}) };
  } else if (input.kind === "chooseTutor") {
    task = { id: "browse", title: labels.browse, target: { kind: "browse" }, state: "ready" };
  }
  return TodayTasksVMSchema.parse({ schemaVersion: 1, source: "mission", planId: null, civilDay: null,
    civilDayEndsAt: null, timeZone: null, asOf, primary: task, additional: [], availability: task ? "live" : "partial" });
}

export interface TodayState {
  readonly scope: string;
  readonly generation: number;
  readonly requestId: string | null;
  readonly vm: TodayTasksVM | null;
  readonly pending: boolean;
  readonly selectedTaskId: string | null;
  readonly commandId: string | null;
  readonly failure: "unavailable" | "timeout" | "permission" | "stale" | "offline" | null;
}
export function initialTodayState(scope: TodayScope): TodayState {
  return { scope: todayScopeKey(scope), generation: 0, requestId: null, vm: null, pending: false, selectedTaskId: null, commandId: null, failure: null };
}
export function beginTodayRequest(state: TodayState, scope: TodayScope): TodayState {
  const key = todayScopeKey(scope);
  const generation = state.generation + 1;
  return { ...(key === state.scope ? state : initialTodayState(scope)), generation, requestId: `today:${generation}`, pending: true, failure: null };
}
export function reduceToday(state: TodayState, event: TodayEvent): TodayState {
  switch (event.type) {
    case "SOURCE_READY":
      if (event.requestId !== state.requestId) return state;
      return { ...state, vm: event.vm, pending: false, failure: null };
    case "SOURCE_FAILED":
      if (event.requestId !== state.requestId) return state;
      return { ...state, vm: state.vm ? { ...state.vm, availability: "unavailable" } : null, pending: false, failure: event.reason };
    case "TASK_ACTIVATED":
      if (state.commandId) return state;
      return { ...state, selectedTaskId: event.taskId, commandId: event.commandId, failure: null };
    case "DESTINATION_RESOLVED":
      return event.commandId === state.commandId ? { ...state, failure: null } : state;
    case "ACTIVATION_REJECTED":
      return event.commandId === state.commandId ? { ...state, commandId: null, failure: event.reason } : state;
    case "ACCOUNT_CHANGED":
      return { ...state, generation: state.generation + 1, vm: null, requestId: null, pending: false, selectedTaskId: null, commandId: null, failure: null };
    case "RETRY_REQUESTED": return { ...state, failure: null };
  }
}

export function createTodayLaunch(options: {
  scope?: TodayScope;
  commandId: () => string;
  navigate: (href: string, target: TodayTarget | TodayTargetV2) => void;
  record: (planId: string, taskId: string, commandId: string, occurrenceId?: string) => Promise<unknown>;
  onSync?: (pending: boolean) => void;
  onRejected?: (commandId: string) => void;
}) {
  let command: { id: string; planId: string; taskId: string } | null = null;
  let locked = false;
  let cancelledGeneration = 0;

  const sync = async () => {
    if (!command) return;
    const accepted = command;
    const gen = cancelledGeneration;
    options.onSync?.(true);
    try {
      await options.record(accepted.planId, accepted.taskId, accepted.id);
      if (gen === cancelledGeneration && command?.id === accepted.id) {
        options.onSync?.(false);
      }
    } catch {
      /* A retry retains the accepted operation identity unless cancelled on account switch. */
    }
  };
  return {
    activate(task: TodayTask | TodayTaskV2, vm: TodayTasksVM | TodayTasksV2VM) {
      const discovery = "discovery" in vm ? vm.discovery : null;
      if (locked || !canLaunchTodayTask(task, discovery) || vm.availability === "cached" || vm.availability === "unavailable") {
        return false;
      }
      let href = todayTargetHrefV2(task.target);
      if (!href) return false;
      locked = true;
      const occurrenceId = "occurrenceId" in task ? task.occurrenceId : undefined;
      const exactLesson = (task.target.kind === "lesson" || task.target.kind === "targeted") && !!occurrenceId && !!options.scope;
      const id =
        occurrenceId && options.scope
          ? deriveTaskActivationCommandId({
                tenantId: options.scope.tenantId,
                learnerId: options.scope.learnerId,
                occurrenceId,
                attemptOrdinal: 1,
              })
          : options.commandId();
      if (href.startsWith("/learner/stage/")) {
        const [path, search] = href.split("?");
        const query = new URLSearchParams(search);
        if (exactLesson && "occurrenceId" in task) {
          const objectiveId = query.get("objectiveId");
          if (task.objectiveId && objectiveId && objectiveId !== task.objectiveId) {
            locked = false;
            return false;
          }
          const graphSkillId = query.get("graphSkillId");
          const resume = query.get("resume");
          if ((graphSkillId && task.graphSkillId && graphSkillId !== task.graphSkillId) ||
              (resume && task.sessionId && resume !== task.sessionId)) {
            locked = false;
            return false;
          }
          if (task.sessionId) query.set("resume", task.sessionId);
          if (task.objectiveId) query.set("objectiveId", task.objectiveId);
          if (task.graphSkillId) query.set("graphSkillId", task.graphSkillId);
          if (options.scope) {
            query.set("taskOccurrenceId", task.occurrenceId);
            query.set("commandId", id);
          }
        }
        const suffix = query.toString();
        href = suffix ? `${path}?${suffix}` : path!;
      }
      if (exactLesson && occurrenceId && vm.planId && href.startsWith("/learner/stage/")) {
        const gen = cancelledGeneration;
        options.onSync?.(true);
        void options.record(vm.planId, task.id, id, occurrenceId).then(() => {
          if (gen !== cancelledGeneration) return;
          command = null;
          options.navigate(href, task.target);
          options.onSync?.(false);
        }).catch(() => {
          if (gen !== cancelledGeneration) return;
          command = null;
          locked = false;
          options.onSync?.(false);
          options.onRejected?.(id);
        });
        return id;
      }
      if (vm.planId && task.target.kind !== "discovery") {
        command = { id, planId: vm.planId, taskId: task.id };
      }
      try {
        options.navigate(href, task.target);
      } catch {
        command = null;
        locked = false;
        return false;
      }
      void sync();
      return id;
    },
    retrySync: sync,
    cancel() {
      cancelledGeneration += 1;
      command = null;
      locked = false;
      options.onSync?.(false);
    },
  };
}

export const TODAY_MISSION_STALE_MS = 24 * 60 * 60 * 1000;
export const TODAY_MISSION_MAX_AGE_MS = 7 * TODAY_MISSION_STALE_MS;
export interface TodayCache {
  readonly owner: TodayScope;
  readonly expiresAt: string;
  readonly vm: TodayTasksVM;
}
export function hydrateTodayCache(input: unknown, scope: TodayScope, now: Date,
  verifiedResume: (target: Extract<TodayTarget, { kind: "resume" }>) => boolean): TodayTasksVM | null {
  if (!input || typeof input !== "object") return null;
  const cache = input as Partial<TodayCache>;
  if (!cache.owner || todayScopeKey(cache.owner) !== todayScopeKey(scope)) return null;
  const parsed = TodayTasksVMSchema.safeParse(cache.vm);
  if (!parsed.success || !cache.expiresAt) return null;
  const expires = Date.parse(cache.expiresAt);
  const asOf = Date.parse(parsed.data.asOf);
  if (!Number.isFinite(expires) || expires <= now.getTime() || asOf > now.getTime() || now.getTime() - asOf > TODAY_MISSION_MAX_AGE_MS) return null;
  const tasks = [parsed.data.primary, ...parsed.data.additional].filter((task): task is NonNullable<typeof task> =>
    task !== null && task.target.kind === "resume" && eligible(task) && verifiedResume(task.target));
  const hints = tasks.map(({ id, title, target, state }) => ({ id, title, target, state }));
  return { ...parsed.data, availability: "cached", primary: hints[0] ?? null,
    additional: hints.slice(1), civilDay: null, civilDayEndsAt: null, timeZone: null };
}

/**
 * One day disposition shared by both Today presentations. It only reads what
 * the server served: a finished day needs a live plan whose tasks include a
 * completed one and none left to start; a cached hint is stale, never finished.
 */
export type TodayDayDisposition = "work_remaining" | "finished" | "empty" | "deferred" | "stale" | "unavailable";
export function todayDayDisposition(vm: TodayTasksVM | null, failure?: string | null): TodayDayDisposition | null {
  if (failure) return "unavailable";
  if (!vm) return null;
  if (vm.availability === "unavailable") return "unavailable";
  if (vm.availability === "cached") return "stale";
  const tasks = [vm.primary, ...vm.additional].filter((task): task is TodayTask => task !== null);
  const required = tasks.filter((task) => task.target.kind !== "calm" && task.target.kind !== "browse");
  if (tasks.some(eligible) && required.some(eligible)) return "work_remaining";
  if (vm.availability === "partial") return "unavailable";
  if (required.length > 0 && required.every((task) => task.state === "completed")) return "finished";
  if (tasks.some((task) => task.target.kind === "calm" && eligible(task)) || required.some((task) => task.state === "unavailable")) return "deferred";
  return tasks.some(eligible) ? "work_remaining" : "empty";
}

/** Completed required tasks for the finish state: server task states only. */
export function todayCompletedTasks(vm: TodayTasksVM | null): readonly TodayTask[] {
  if (!vm || vm.availability !== "live") return [];
  return [vm.primary, ...vm.additional].filter((task): task is TodayTask => task !== null && task.state === "completed"
    && task.target.kind !== "calm" && task.target.kind !== "browse");
}
