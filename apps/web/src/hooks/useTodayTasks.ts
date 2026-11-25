"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { TodayTasksV2Schema, TodayTasksVMSchema, projectTodayTasksV2ToV1, type TodayTask, type TodayTarget, type TodayTargetV2, type TodayTasksV2VM } from "@aivo/tutor-surface-protocol";
import { beginTodayRequest, canLaunchTodayTask, createTodayLaunch, initialTodayState, missionToToday, reduceToday, resolveTodaySources, todayScopeKey, type TodayScope, type TodayState } from "@aivo/stage-runtime/learner/today";
import { choosePlanOption, fetchTodayPlan, startPlanItem } from "@/lib/api/adaptive-plan";
import { getLearnerMission } from "@/lib/api/learner-home";
import { getBaselineReadiness } from "@/lib/api";
import { learnerDiscoveryReady } from "@/lib/readiness/model";
import { todayCommandId } from "@/lib/today-command";
import type { TodayHintCache } from "@/lib/today-cache";
import { READ_TIMEOUT_MS } from "@/lib/api/wire/timeout";
import { attachTodayStudioMarker, stripTodayStudioMarker } from "@/lib/studio-slices/todayLaunch";

export function useTodayTasks(scope: TodayScope, labels: { lesson: string; browse: string; discovery: string; homework?: string }, navigate: (href: string, target: TodayTarget | TodayTargetV2) => void, cache?: TodayHintCache) {
  const key = todayScopeKey(scope);
  const [state, setState] = useState(() => initialTodayState(scope));
  const current = useRef(state);
  const alive = useRef(false);
  const nav = useRef(navigate);
  nav.current = navigate;
  const labelRef = useRef(labels);
  labelRef.current = labels;
  const abort = useRef<AbortController | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const [refreshVisible, setRefreshVisible] = useState(false);
  const [syncPending, setSyncPending] = useState(false);
  const [choiceBusy, setChoiceBusy] = useState(false);
  const [workAttention, setWorkAttention] = useState(false);
  const choosing = useRef(false);
  const choiceCommands = useRef(new Map<string, string>());
  const [choices, setChoices] = useState<Record<string, readonly { id: string; title: string }[]>>({});
  const publish = useCallback((next: TodayState) => { current.current = next; if (alive.current) setState(next); }, []);
  const launcher = useRef<{ key: string; launch: ReturnType<typeof createTodayLaunch> } | null>(null);
  const canonicalPlan = useRef<TodayTasksV2VM | null>(null);
  if (launcher.current?.key !== key) {
    launcher.current = { key, launch: createTodayLaunch({ commandId: todayCommandId, scope,
      navigate: (href, target) => nav.current(href, target),
      record: async (planId, taskId, id, occurrenceId) => {
        const result = await startPlanItem(planId, taskId, id, occurrenceId);
        if (!result.ok || (occurrenceId && result.data?.receipt.occurrenceId !== occurrenceId)) throw new Error("activation not confirmed");
      },
      onSync: (pending) => { if (alive.current && current.current.scope === key) setSyncPending(pending); },
      onRejected: (commandId) => { if (alive.current && current.current.scope === key) publish(reduceToday(current.current, { type: "ACTIVATION_REJECTED", commandId, reason: "stale" })); },
    }) };
  }

  const reload = useCallback(() => {
    timers.current.forEach(clearTimeout);
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    const request = beginTodayRequest(current.current, scope);
    publish(request);
    setRefreshVisible(false);
    const measured = setTimeout(() => { if (alive.current && current.current.requestId === request.requestId) setRefreshVisible(true); }, 400);
    const deadline = setTimeout(() => {
      if (alive.current && current.current.requestId === request.requestId) {
        publish(reduceToday(current.current, { type: "SOURCE_FAILED", requestId: request.requestId!, reason: "timeout" }));
        setRefreshVisible(false);
      }
      clearTimeout(measured);
      ac.abort();
    }, READ_TIMEOUT_MS);
    timers.current = [measured, deadline];
    void Promise.allSettled([fetchTodayPlan(ac.signal), getLearnerMission(scope.learnerId), getBaselineReadiness(scope.learnerId), cacheRef.current?.read(scope) ?? Promise.resolve(null)]).then(([plan, mission, readiness, cached]) => {
      clearTimeout(measured);
      clearTimeout(deadline);
      if (!alive.current || ac.signal.aborted || current.current.requestId !== request.requestId || current.current.scope !== key) return;
      if (plan.status === "fulfilled" && plan.value.reason === "not-authorized") {
        setWorkAttention(false);
        publish(reduceToday(current.current, { type: "SOURCE_FAILED", requestId: request.requestId!, reason: "permission" }));
        setRefreshVisible(false);
        return;
      }
      const payload = plan.status === "fulfilled" ? plan.value.data : null;
      const offeredV2 = payload?.todayTasksV2 ?? (payload?.todayTasks?.schemaVersion === 2 ? payload.todayTasks : undefined);
      const v2 = TodayTasksV2Schema.safeParse(stripTodayStudioMarker(offeredV2));
      if (offeredV2 !== undefined && (!v2.success || v2.data.planId !== payload?.planId || v2.data.source !== "plan")) {
        canonicalPlan.current = null;
        setWorkAttention(false);
        publish(reduceToday(current.current, { type: "SOURCE_FAILED", requestId: request.requestId!, reason: "unavailable" }));
        setRefreshVisible(false);
        return;
      }
      const parsed = TodayTasksVMSchema.safeParse(payload?.todayTasksV1 ?? payload?.todayTasks);
      let planVM = v2.success ? projectTodayTasksV2ToV1(v2.data) : parsed.success ? parsed.data : null;
      if (v2.success && planVM) {
        const blocked = new Set([v2.data.primary, ...v2.data.additional].filter((task) => task && !canLaunchTodayTask(task, v2.data.discovery) && task.target.kind !== "choice").map((task) => task!.id));
        const protect = (task: TodayTask): TodayTask => blocked.has(task.id) && (task.state === "ready" || task.state === "in-progress")
          ? { ...task, state: "unavailable" } : task;
        planVM = { ...planVM, primary: planVM.primary && protect(planVM.primary), additional: planVM.additional.map(protect) };
      }
      if (plan.status === "fulfilled" && planVM) {
        if (planVM.source !== "plan" || planVM.planId !== plan.value.data?.planId) planVM = null;
        else if (plan.value.state === "partial" && planVM.availability === "live") planVM = { ...planVM, availability: "partial" };
        else if (plan.value.state !== "live" && plan.value.state !== "partial") planVM = { ...planVM, availability: plan.value.state === "stale" ? "cached" : "unavailable",
          primary: planVM.primary?.target.kind === "resume" ? planVM.primary : null, additional: [], civilDay: null, civilDayEndsAt: null, timeZone: null };
      }
      if (planVM?.civilDayEndsAt && Date.parse(planVM.civilDayEndsAt) <= Date.now()) planVM = null;
      canonicalPlan.current = planVM && v2.success ? attachTodayStudioMarker(v2.data, offeredV2) : null;
      setWorkAttention(!!planVM && plan.status === "fulfilled" && plan.value.data?.workStatus === "attention");
      let missionVM = null;
      if (mission.status === "fulfilled" && mission.value.status === "success" && mission.value.data?.mission) {
        try { missionVM = missionToToday(mission.value.data.mission, new Date().toISOString(), labelRef.current); } catch { /* Invalid wire data is not an empty mission. */ }
      }
      if (missionVM) void cacheRef.current?.write(scope, missionVM);
      const discovery: TodayTask | null = !v2.success && readiness.status === "fulfilled" && readiness.value.status === "success" && learnerDiscoveryReady(readiness.value.data)
        ? { id: "discovery", title: labelRef.current.discovery, target: { kind: "discovery" }, state: "ready" } : null;
      let vm = resolveTodaySources({ plan: planVM, mission: missionVM, discovery,
        discoveryAsOf: readiness.status === "fulfilled" && readiness.value.status === "success" ? readiness.value.data?.evaluatedAt : undefined,
        dayComplete: v2.success && v2.data.dayCompleteConfirmed });
      if (v2.success && planVM) vm = planVM;
      if (!vm && cached.status === "fulfilled") vm = cached.value;
      if (!v2.success && vm?.availability === "live" && (readiness.status === "rejected" || readiness.value.status !== "success")) vm = { ...vm, availability: "partial" };
      if (vm) {
        const selected = [vm.primary, ...vm.additional].find((task) => task?.id === current.current.selectedTaskId);
        if (!discovery && selected && (selected.state === "ready" || selected.state === "in-progress")) vm = { ...vm, primary: selected,
          additional: [vm.primary, ...vm.additional].filter((task): task is TodayTask => task !== null && task.id !== selected.id) };
        setChoices(plan.status === "fulfilled" ? Object.fromEntries((plan.value.data?.items ?? []).map((item) => [item.id, item.whyThis?.choices ?? []])) : {});
        publish(reduceToday(current.current, { type: "SOURCE_READY", requestId: request.requestId!, vm }));
      } else publish(reduceToday(current.current, { type: "SOURCE_FAILED", requestId: request.requestId!, reason: "unavailable" }));
      setRefreshVisible(false);
    });
  }, [key, publish]);
  useEffect(() => {
    const accountLauncher = launcher.current?.launch;
    canonicalPlan.current = null;
    alive.current = true;
    choiceCommands.current.clear();
    choosing.current = false;
    setChoiceBusy(false);
    setWorkAttention(false);
    setSyncPending(false);
    reload();
    return () => { alive.current = false; accountLauncher?.cancel(); abort.current?.abort(); timers.current.forEach(clearTimeout); current.current = reduceToday(current.current, { type: "ACCOUNT_CHANGED" }); };
  }, [reload]);
  const visible = state.scope === key ? state : initialTodayState(scope);
  const activate = (task: TodayTask) => {
    const vm = current.current.vm;
    if (!vm || current.current.scope !== key || current.current.commandId) return;
    if (vm.civilDayEndsAt && Date.parse(vm.civilDayEndsAt) <= Date.now()) { reload(); return; }
    const visibleTask = [vm.primary, ...vm.additional].find((candidate) => candidate?.id === task.id);
    if (!visibleTask || (visibleTask.state !== "ready" && visibleTask.state !== "in-progress")) return;
    const plan = canonicalPlan.current;
    const selected = vm.source === "plan" && plan?.planId === vm.planId
      ? [plan.primary, ...plan.additional].find((candidate) => candidate?.id === task.id) : null;
    const commandId = launcher.current!.launch.activate(selected ?? visibleTask, selected && plan ? { ...plan, availability: vm.availability } : vm);
    if (commandId) publish(reduceToday(current.current, { type: "TASK_ACTIVATED", taskId: task.id, commandId }));
    else if (vm.availability !== "cached" && vm.availability !== "unavailable") publish({ ...current.current, failure: "unavailable" });
    return commandId;
  };
  const choose = async (task: TodayTask, choiceId: string) => {
    const vm = current.current.vm;
    if (choosing.current || !vm?.planId || current.current.scope !== key) return;
    choosing.current = true;
    setChoiceBusy(true);
    const operationKey = `${vm.planId}:${task.id}:${choiceId}`;
    const id = choiceCommands.current.get(operationKey) ?? todayCommandId();
    choiceCommands.current.set(operationKey, id);
    try {
      const result = await choosePlanOption(vm.planId, task.id, choiceId, id);
      if (alive.current && current.current.scope === key) {
        if (result.ok) reload();
        else publish({ ...current.current, failure: result.state === "conflict" ? "stale" : "unavailable" });
      }
    } finally { if (alive.current && current.current.scope === key) { choosing.current = false; setChoiceBusy(false); } }
  };
  return { ...visible, refreshVisible, syncPending, choices, choiceBusy, workAttention: visible.vm !== null && workAttention, activate, choose, reload,
    selectTask: (id: string) => { if (current.current.scope === key) publish({ ...current.current, selectedTaskId: id }); },
    retrySync: () => launcher.current!.launch.retrySync() };
}
