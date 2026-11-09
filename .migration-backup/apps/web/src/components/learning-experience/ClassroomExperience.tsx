"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  acknowledgeClassroomSequence,
  approveClassroomRecommendation,
  createClassroomGroup,
  createClassroomSession,
  dissolveClassroomGroup,
  getClassroomGroups,
  getClassroomPrepare,
  getClassroomRoster,
  getClassroomReview,
  getClassroomSession,
  getClassroomSignals,
  getLearnerClassroomSessions,
  getLearnerClassroomState,
  joinLearnerClassroomSession,
  listTeacherAssignments,
  listTeacherClasses,
  sendClassroomCommand,
  updateClassroomGroup,
  type ClassroomGroup,
  type ClassroomPrepare,
  type ClassroomReview,
  type ClassroomSession,
  type ClassroomLiveSignals,
  type LearnerClassroomSession,
  type TeacherAssignment,
  type TeacherClass,
} from "@/lib/api/learning-experience/classroom";
import { newIdempotencyKey } from "@/lib/api/learning-experience/transport";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import type { ClassroomCommandKind, ClassroomLearnerSignal, EffectiveClassroomState } from "@aivo/aivo-intelligence-contracts";

type ResultError = { code?: string; details?: Record<string, unknown> };

function errorCode(result: { error?: ResultError }): string | undefined {
  return result.error?.code;
}

function errorStatus(result: { error?: ResultError & { ref?: string } }): number | undefined {
  const match = result.error?.ref?.match(/AIVO-SVC-(\d+)/);
  return match ? Number(match[1]) : undefined;
}

function responseSessionId(result: { error?: ResultError }): string | undefined {
  const body = result.error?.details?.body;
  if (!body || typeof body !== "object") return undefined;
  const error = (body as { error?: unknown }).error;
  return error && typeof error === "object" && typeof (error as { sessionId?: unknown }).sessionId === "string"
    ? (error as { sessionId: string }).sessionId
    : undefined;
}

export function TeacherTeachPrepare({ enabled = true }: { enabled?: boolean }) {
  const t = useTranslations("learningExperience.classroom");
  const router = useRouter();
  const [classes, setClasses] = React.useState<TeacherClass[]>([]);
  const [assignments, setAssignments] = React.useState<TeacherAssignment[]>([]);
  const [rosterLearnerIds, setRosterLearnerIds] = React.useState<string[]>([]);
  const [classroomId, setClassroomId] = React.useState("");
  const [assignmentId, setAssignmentId] = React.useState("");
  const [prepare, setPrepare] = React.useState<ClassroomPrepare | null>(null);
  const [groups, setGroups] = React.useState<ClassroomGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = React.useState("");
  const [groupName, setGroupName] = React.useState("");
  const [selectedLearnerIds, setSelectedLearnerIds] = React.useState<string[]>([]);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const startRequestId = React.useRef<string | null>(null);
  const groupRequestId = React.useRef<string | null>(null);
  const existingGroup = groups.find((group) => group.groupId === selectedGroupId);

  React.useEffect(() => {
    let active = true;
    void Promise.all([listTeacherClasses(), listTeacherAssignments()]).then(([classResult, assignmentResult]) => {
      if (!active) return;
      if (classResult.status === "success" && classResult.data) setClasses(classResult.data.classes);
      else setError(t("unavailable"));
      if (assignmentResult.status === "success" && assignmentResult.data) setAssignments(assignmentResult.data);
      else setError(t("unavailable"));
    });
    return () => { active = false; };
  }, [t]);

  React.useEffect(() => {
    setPrepare(null);
    setAssignmentId("");
    setGroups([]);
    setRosterLearnerIds([]);
    setSelectedGroupId("");
    setGroupName("");
    setSelectedLearnerIds([]);
    setError("");
    if (!classroomId) return;
    let active = true;
    void Promise.all([getClassroomGroups(classroomId), getClassroomRoster(classroomId)]).then(([groupResult, rosterResult]) => {
      if (!active) return;
      if (groupResult.status === "success" && groupResult.data) setGroups(groupResult.data.groups);
      else if (errorCode(groupResult) === "feature_disabled") setError(t("unavailable"));
      if (rosterResult.status === "success" && rosterResult.data) {
        setRosterLearnerIds(rosterResult.data.learners.map((learner) => learner.learnerId));
      } else setError(t("unavailable"));
    });
    return () => { active = false; };
  }, [classroomId, t]);

  React.useEffect(() => {
    setPrepare(null);
    setSelectedLearnerIds([]);
    setSelectedGroupId("");
    setGroupName("");
    if (!classroomId || !assignmentId) return;
    let active = true;
    void getClassroomPrepare(classroomId, assignmentId).then((result) => {
      if (!active) return;
      if (result.status === "success" && result.data) setPrepare(result.data);
      else setError(t("unavailable"));
    });
    return () => { active = false; };
  }, [classroomId, assignmentId, t]);

  React.useEffect(() => {
    if (!existingGroup) {
      setGroupName("");
      setSelectedLearnerIds([]);
      return;
    }
    setGroupName(existingGroup.displayName);
    setSelectedLearnerIds(existingGroup.learnerIds);
  }, [existingGroup]);

  const toggleLearner = (learnerId: string) => setSelectedLearnerIds((ids) =>
    ids.includes(learnerId) ? ids.filter((id) => id !== learnerId) : [...ids, learnerId]);

  async function saveGroup() {
    if (!classroomId || !prepare?.assignment.objectiveRef || !groupName.trim()) return;
    setBusy(true);
    setError("");
    let result;
    if (existingGroup) {
      const addLearnerIds = selectedLearnerIds.filter((id) => !existingGroup.learnerIds.includes(id));
      const removeLearnerIds = existingGroup.learnerIds.filter((id) => !selectedLearnerIds.includes(id));
      result = await updateClassroomGroup(existingGroup.groupId, {
        expectedVersion: existingGroup.version,
        displayName: groupName.trim(),
        addLearnerIds,
        removeLearnerIds,
      });
    } else {
      groupRequestId.current ??= newIdempotencyKey();
      result = await createClassroomGroup(classroomId, {
        objectiveRef: prepare.assignment.objectiveRef,
        displayName: groupName.trim(),
        learnerIds: selectedLearnerIds,
        clientRequestId: groupRequestId.current,
      });
    }
    setBusy(false);
    if (result.status === "success" && result.data) {
      groupRequestId.current = null;
      const refreshed = await getClassroomGroups(classroomId);
      if (refreshed.status === "success" && refreshed.data) {
        setGroups(refreshed.data.groups);
        setSelectedGroupId(result.data.groupId);
      }
      return;
    }
    if (errorCode(result) === "group_name_not_neutral") {
      groupRequestId.current = null;
      setError(t("groupNameWarning"));
    }
    else if (errorCode(result) === "stale_version") setError(t("staleCommand"));
    else setError(t("groupFailed"));
  }

  async function removeGroup() {
    if (!existingGroup) return;
    setBusy(true);
    setError("");
    const result = await dissolveClassroomGroup(existingGroup.groupId);
    setBusy(false);
    if (result.status === "success" && result.data) {
      setGroups((current) => current.filter((group) => group.groupId !== existingGroup.groupId));
      setSelectedGroupId("");
      setGroupName("");
      setSelectedLearnerIds([]);
    } else setError(t("groupFailed"));
  }

  async function startSession() {
    if (!prepare || !classroomId || !assignmentId) return;
    startRequestId.current ??= newIdempotencyKey();
    setBusy(true);
    setError("");
    const result = await createClassroomSession({
      classroomId,
      assignmentId,
      clientRequestId: startRequestId.current,
    });
    setBusy(false);
    if (result.status === "success" && result.data) {
      startRequestId.current = null;
      router.push(`/teacher/teach/${encodeURIComponent(result.data.sessionId)}`);
      return;
    }
    if (errorCode(result) === "session_already_live") {
      const existingSessionId = responseSessionId(result);
      if (existingSessionId) router.push(`/teacher/teach/${encodeURIComponent(existingSessionId)}`);
      else setError(t("startFailed"));
      return;
    }
    setError(errorCode(result) === "feature_disabled" ? t("unavailable") : t("startFailed"));
  }

  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/teacher" />;
  return <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
    <h1 className="text-2xl font-black">{t("prepareTitle")}</h1>
    <label className="block font-bold">{t("chooseClass")}
      <select value={classroomId} onChange={(event) => setClassroomId(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-default bg-card px-3">
        <option value="">{t("chooseClass")}</option>
        {classes.map((item) => <option key={item.classroomId} value={item.classroomId}>{item.name}</option>)}
      </select>
    </label>
    <label className="block font-bold">{t("chooseAssignment")}
      <select value={assignmentId} onChange={(event) => setAssignmentId(event.target.value)} disabled={!classroomId} className="mt-1 min-h-11 w-full rounded-xl border border-default bg-card px-3">
        <option value="">{t("chooseAssignment")}</option>
        {assignments.filter((item) => item.status === "active" && item.learnerIds.some((id) => rosterLearnerIds.includes(id))).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
    </label>
    {error && <p role="alert">{error}</p>}
    {prepare && <>
      <section className="rounded-2xl border border-default bg-card p-4">
        <h2 className="text-lg font-bold">{prepare.assignment.title}</h2>
        <p className="text-sm">{prepare.assignment.subject} · {t("assignmentState")}: {t(assignmentStatusTranslation[prepare.assignment.status] ?? "assignmentStatusValues.unknown")}</p>
        <h3 className="mt-4 font-bold">{t("learners")}</h3>
        <ul className="mt-2 divide-y divide-default">{prepare.learners.filter((learner) => learner.inAssignment).map((learner) => <li key={learner.learnerId} className="py-3">
          <p className="font-bold">{learner.displayName}</p>
          <p className="text-sm text-muted">{prepare.evidenceNote}</p>
          {learner.accessNeeds.length > 0 && <p className="text-sm">{t("accessNeeds")}: {learner.accessNeeds.join(", ")}</p>}
        </li>)}</ul>
      </section>
      <section className="rounded-2xl border border-default bg-card p-4">
        <h2 className="text-lg font-bold">{t("groups")}</h2>
        <p className="mb-3 text-sm font-semibold">{t("groupNameWarning")}</p>
        {groups.length > 0 && <label className="block font-bold">{t("groups")}
          <select value={selectedGroupId} onChange={(event) => setSelectedGroupId(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-default px-3">
            <option value="">{t("createGroup")}</option>
            {groups.map((group) => <option key={group.groupId} value={group.groupId}>{group.displayName}</option>)}
          </select>
        </label>}
        <label className="mt-3 block font-bold">{t("groupName")}
          <input value={groupName} onChange={(event) => setGroupName(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-default px-3" />
        </label>
        <ul className="my-3 space-y-2">{prepare.learners.filter((learner) => learner.inAssignment).map((learner) => <li key={learner.learnerId}>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={selectedLearnerIds.includes(learner.learnerId)} onChange={() => toggleLearner(learner.learnerId)} />
            {learner.displayName}
          </label>
        </li>)}</ul>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || !groupName.trim() || !prepare.assignment.objectiveRef} onClick={() => void saveGroup()} className="min-h-11 rounded-xl border border-default px-4 font-bold">{existingGroup ? t("renameGroup") : t("createGroup")}</button>
          {existingGroup && <button type="button" disabled={busy} onClick={() => void removeGroup()} className="min-h-11 rounded-xl border border-default px-4 font-bold">{t("deleteGroup")}</button>}
        </div>
      </section>
      <button type="button" disabled={busy} onClick={() => void startSession()} className="min-h-11 rounded-xl bg-primary px-4 font-bold text-white">{t("startSession")}</button>
    </>}
  </main>;
}

export function TeacherTeachLive({ sessionId, enabled = true }: { sessionId: string; enabled?: boolean }) {
  const t = useTranslations("learningExperience.classroom");
  const [session, setSession] = React.useState<ClassroomSession | null>(null);
  const [signals, setSignals] = React.useState<ClassroomLiveSignals | null>(null);
  const [groups, setGroups] = React.useState<ClassroomGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = React.useState("");
  const [error, setError] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const lastSeq = React.useRef(-1);
  const commandIds = React.useRef(new Map<string, string>());

  const refresh = React.useCallback(async () => {
    if (!enabled) return;
    const [sessionResult, signalsResult] = await Promise.all([
      getClassroomSession(sessionId),
      getClassroomSignals(sessionId),
    ]);
    if (sessionResult.status !== "success" || !sessionResult.data || signalsResult.status !== "success" || !signalsResult.data) {
      const code = errorCode(sessionResult) ?? errorCode(signalsResult);
      if ([403, 404].includes(errorStatus(sessionResult) ?? errorStatus(signalsResult) ?? 0)
        || code === "session_not_found" || code === "not_class_teacher" || code === "classroom_not_found") {
        setSession(null);
        setSignals(null);
        setError(t("unavailable"));
      }
      return;
    }
    const nextSession = sessionResult.data;
    const nextSignals = signalsResult.data;
    if (nextSession.sessionId !== sessionId || nextSignals.sessionId !== sessionId) return;
    if (nextSession.latestSeq < lastSeq.current) return;
    lastSeq.current = nextSession.latestSeq;
    setSession(nextSession);
    setSignals(nextSignals);
    const groupResult = await getClassroomGroups(nextSession.classroomId);
    if (groupResult.status === "success" && groupResult.data) setGroups(groupResult.data.groups);
  }, [enabled, sessionId, t]);

  React.useEffect(() => {
    if (!enabled) return;
    lastSeq.current = -1;
    commandIds.current.clear();
    setSession(null);
    setSignals(null);
    setError("");
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 10_000);
    return () => window.clearInterval(timer);
  }, [enabled, refresh]);

  async function command(kind: ClassroomCommandKind, target?: { kind: "all" } | { kind: "group"; groupId: string } | { kind: "learner"; learnerId: string }) {
    if (!session) return;
    const intent = `${kind}:${target?.kind === "group" ? target.groupId : target?.kind === "learner" ? target.learnerId : "all"}`;
    const clientCommandId = commandIds.current.get(intent) ?? newIdempotencyKey();
    commandIds.current.set(intent, clientCommandId);
    const result = await sendClassroomCommand(sessionId, {
      kind,
      targetKind: target?.kind ?? "all",
      ...(target?.kind === "group" ? { groupId: target.groupId } : {}),
      ...(target?.kind === "learner" ? { learnerId: target.learnerId } : {}),
      clientCommandId,
    });
    if (result.status === "success" && result.data) {
      commandIds.current.delete(intent);
      const disposition = result.data.command.disposition;
      setSummary(disposition === "applied" ? t("applied", { count: 1 }) : t("commandFailed"));
      setError("");
      await refresh();
      return;
    }
    if (errorCode(result) === "stale_session") {
      setSession(null);
      setSignals(null);
      setError(t("staleCommand"));
    } else if (errorCode(result) === "feature_disabled" || [403, 404].includes(errorStatus(result) ?? 0)) {
      setSession(null);
      setSignals(null);
      setError(t("unavailable"));
    } else setError(t("commandFailed"));
  }

  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/teacher" />;
  if (!session || !signals) return <main className="p-5"><p role="status">{error || t("loading")}</p></main>;
  return <main className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
    <h1 className="text-2xl font-black">{t("liveTitle")}</h1>
    <p>{t("classMode")}: {t(classModeTranslation[session.classMode])}</p>
    {error && <p role="alert">{error}</p>}
    {summary && <p role="status">{summary}</p>}
    <div className="flex flex-wrap gap-2">
      {session.status === "live" && <>
      <button type="button" onClick={() => void command("pause_class")} className="min-h-11 rounded-xl border px-3">{t("pauseAll")}</button>
      <button type="button" onClick={() => void command("resume_class")} className="min-h-11 rounded-xl border px-3">{t("resumeAll")}</button>
      <label className="flex min-h-11 items-center gap-2 font-bold">{t("groups")}
        <select value={selectedGroupId} onChange={(event) => setSelectedGroupId(event.target.value)} className="min-h-11 rounded-xl border px-3">
          <option value="">{t("groups")}</option>
          {groups.map((group) => <option key={group.groupId} value={group.groupId}>{group.displayName}</option>)}
        </select>
      </label>
      <button type="button" disabled={!selectedGroupId} onClick={() => selectedGroupId && void command("start_group_instruction", { kind: "group", groupId: selectedGroupId })} className="min-h-11 rounded-xl border px-3">{t("startGroup")}</button>
      <button type="button" disabled={!session.groupInstructionGroupId} onClick={() => session.groupInstructionGroupId && void command("end_group_instruction", { kind: "group", groupId: session.groupInstructionGroupId })} className="min-h-11 rounded-xl border px-3">{t("endGroup")}</button>
      </>}
      <Link href={`/teacher/teach/${encodeURIComponent(sessionId)}/review`} className="inline-flex min-h-11 items-center rounded-xl border px-3 font-bold">{t("review")}</Link>
    </div>
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{signals.learners.map((learner) => <TeacherSignalCard key={learner.learnerId} learner={learner} t={t} onCommand={command} canCommand={session.status === "live"} />)}</ul>
    {session.status === "live" && <button type="button" onClick={() => void command("end_session")} className="min-h-11 rounded-xl bg-primary px-4 font-bold text-white">{t("endSession")}</button>}
  </main>;
}

function TeacherSignalCard({
  learner,
  t,
  onCommand,
  canCommand,
}: {
  learner: ClassroomLearnerSignal;
  t: ClassroomTranslation;
  onCommand: (kind: ClassroomCommandKind, target: { kind: "learner"; learnerId: string }) => Promise<void>;
  canCommand: boolean;
}) {
  return <li className="rounded-2xl border border-default bg-card p-4">
    <h2 className="font-bold">{learner.displayName}</h2>
    <p>{t("attendance")}: {t(joinStatusTranslation[learner.joinStatus])}</p>
    <p>{t(effectiveStateTranslation[learner.effectiveState])}</p>
    <ul className="mt-2 space-y-2">{learner.signals.map((signal, index) => <li key={`${signal.kind}:${signal.observedAt ?? index}`} className="rounded-lg bg-surface-muted p-2 text-sm">
      <p>{t(signalTranslation[signal.kind])}</p>
      <p
        data-freshness={signal.freshness}
        className={signal.freshness === "fresh" ? "text-emerald-700" : signal.freshness === "aging" ? "text-amber-700" : signal.freshness === "stale" ? "text-rose-700" : "text-slate-600"}
      >{t("evidenceFreshness")}: {t(freshnessTranslation[signal.freshness])}</p>
    </li>)}</ul>
    {canCommand && <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" onClick={() => void onCommand("stop_learner", { kind: "learner", learnerId: learner.learnerId })} className="min-h-11 rounded-xl border px-3">{t("pauseLearner")}</button>
      <button type="button" onClick={() => void onCommand("resume_learner", { kind: "learner", learnerId: learner.learnerId })} className="min-h-11 rounded-xl border px-3">{t("resumeLearner")}</button>
    </div>}
  </li>;
}

export function TeacherTeachReview({ sessionId, enabled = true }: { sessionId: string; enabled?: boolean }) {
  const t = useTranslations("learningExperience.classroom");
  const tRecommendation = useTranslations("learningExperience.recommendationKinds");
  const [review, setReview] = React.useState<ClassroomReview | null>(null);
  const [error, setError] = React.useState("");
  const [approved, setApproved] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    void getClassroomReview(sessionId).then((result) => {
      if (!active) return;
      if (result.status === "success" && result.data && result.data.sessionId === sessionId) setReview(result.data);
      else setError(t("unavailable"));
    });
    return () => { active = false; };
  }, [enabled, sessionId, t]);

  async function approve(index: number) {
    const recommendation = review?.nextTeaching[index];
    if (!recommendation?.approveVia) return;
    const result = await approveClassroomRecommendation(recommendation.approveVia);
    if (result.status === "success" && result.data) setApproved((current) => [...current, `${recommendation.kind}:${index}`]);
    else setError(t("commandFailed"));
  }

  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/teacher" />;
  if (!review) return <main className="p-5"><p role="status">{error || t("loading")}</p></main>;
  const localizedRecommendationKinds = new Set([
    "small_group_reteach",
    "catch_up_for_missed_session",
    "address_misconception",
    "continue_to_next_objective",
  ]);
  return <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
    <h1 className="text-2xl font-black">{t("reviewTitle")}</h1>
    <p>{review.assignment.title} · {t("attendance")}: {Object.entries(review.attendance).map(([status, count]) => `${t(`attendanceValues.${status}`)} ${count}`).join(" · ")}</p>
    <section><h2 className="font-bold">{t("nextTeaching")}</h2><ul className="space-y-3">{review.nextTeaching.map((item, index) => <li key={`${item.kind}:${index}`} className="rounded-xl border border-default p-3">
      <h3 className="font-semibold">{localizedRecommendationKinds.has(item.kind) ? tRecommendation(item.kind) : item.title}</h3>
      <p>{t(recommendationReasonTranslation[item.reason] ?? "recommendationReasons.unknown")}</p>
      {item.approveVia && <button type="button" disabled={approved.includes(`${item.kind}:${index}`)} onClick={() => void approve(index)} className="mt-2 min-h-11 rounded-xl border px-3 font-bold">{approved.includes(`${item.kind}:${index}`) ? t("applied", { count: 1 }) : t("approveAssignment", { title: typeof item.approveVia.body.title === "string" ? item.approveVia.body.title : localizedRecommendationKinds.has(item.kind) ? tRecommendation(item.kind) : item.title })}</button>}
    </li>)}</ul></section>
    <section><h2 className="font-bold">{t("misconceptions")}</h2><ul>{review.misconceptions.map((item) => <li key={item.misconceptionId}>{item.label} ({item.evidenceCount})</li>)}</ul></section>
    <section><h2 className="font-bold">{t("checkIns")}</h2><ul>{review.needsCheckIn.map((item) => <li key={item.learnerId}>{item.displayName}</li>)}</ul></section>
    <section><h2 className="font-bold">{t("workToReview")}</h2><ul>{review.workToReview.map((item) => <li key={item.helpRequestId}>{t("workItem")}: {item.learnerId}</li>)}</ul></section>
  </main>;
}

type ClassroomTranslation = ReturnType<typeof useTranslations<"learningExperience.classroom">>;
type ClassroomTranslationKey = Parameters<ClassroomTranslation>[0];

const effectiveStateTranslation: Record<EffectiveClassroomState, ClassroomTranslationKey> = {
  working: "effectiveStateValues.working",
  class_paused: "effectiveStateValues.class_paused",
  group_instruction: "effectiveStateValues.group_instruction",
  personal_break: "effectiveStateValues.personal_break",
  stopped: "effectiveStateValues.stopped",
  access_hold: "effectiveStateValues.access_hold",
  not_joined: "effectiveStateValues.not_joined",
  ended: "effectiveStateValues.ended",
};

const classModeTranslation: Record<ClassroomSession["classMode"], ClassroomTranslationKey> = {
  individual: "classModeValues.individual",
  class_paused: "classModeValues.class_paused",
  group_instruction: "classModeValues.group_instruction",
};

const joinStatusTranslation: Record<ClassroomLearnerSignal["joinStatus"], ClassroomTranslationKey> = {
  expected: "attendanceValues.expected",
  joined: "attendanceValues.joined",
  absent: "attendanceValues.absent",
  removed: "attendanceValues.removed",
  left: "attendanceValues.left",
};

const signalTranslation: Record<ClassroomLearnerSignal["signals"][number]["kind"], ClassroomTranslationKey> = {
  progressing: "signalValues.progressing",
  insufficient_evidence: "signalValues.insufficient_evidence",
  help_requested: "signalValues.help_requested",
  access_issue: "signalValues.access_issue",
  needs_check_in_evidence: "signalValues.needs_check_in_evidence",
  connection_stale: "signalValues.connection_stale",
  not_joined: "signalValues.not_joined",
  on_personal_break: "signalValues.on_personal_break",
};

const freshnessTranslation: Record<ClassroomLearnerSignal["signals"][number]["freshness"], ClassroomTranslationKey> = {
  fresh: "freshnessValues.fresh",
  aging: "freshnessValues.aging",
  stale: "freshnessValues.stale",
  unavailable: "freshnessValues.unavailable",
};

const assignmentStatusTranslation: Record<string, ClassroomTranslationKey> = {
  active: "assignmentStatusValues.active",
  withdrawn: "assignmentStatusValues.withdrawn",
  archived: "assignmentStatusValues.archived",
};

const recommendationReasonTranslation: Record<string, ClassroomTranslationKey> = {
  consecutive_incorrect_checks: "recommendationReasons.consecutive_incorrect_checks",
  did_not_join: "recommendationReasons.did_not_join",
  evidence_backed_misconception: "recommendationReasons.evidence_backed_misconception",
  no_check_in_evidence: "recommendationReasons.no_check_in_evidence",
};
export function ClassroomLearnerBanner({
  assignmentId,
  enabled = false,
}: {
  assignmentId?: string | null;
  enabled?: boolean;
}) {
  const t = useTranslations("learningExperience.classroom");
  const [state, setState] = React.useState<EffectiveClassroomState | null>(null);
  const [error, setError] = React.useState("");
  const lastAcked = React.useRef(0);
  React.useEffect(() => {
    if (!enabled || !assignmentId) {
      setState(null);
      setError("");
      return;
    }
    let active = true;
    let sessionId: string | null = null;
    lastAcked.current = 0;
    setError("");
    const refresh = async () => {
      if (!sessionId) {
        const sessions = await getLearnerClassroomSessions();
        if (sessions.status !== "success" || !sessions.data) return;
        const matching = sessions.data.sessions.find((session) => session.assignmentId === assignmentId);
        if (!matching) return;
        sessionId = matching.sessionId;
      }
      const result = await getLearnerClassroomState(sessionId);
      if (!active || result.status !== "success" || !result.data || result.data.sessionId !== sessionId) {
        if (active && result.status === "error" && [403, 404].includes(errorStatus(result) ?? 0)) {
          setState(null);
          setError(t("unavailable"));
        }
        return;
      }
      setState(result.data.effectiveState);
      setError("");
      const highestSeq = result.data.latestSeq;
      if (highestSeq > lastAcked.current) {
        const ack = await acknowledgeClassroomSequence(sessionId, highestSeq);
        if (active && ack.status === "success" && ack.data && ack.data.sessionId === sessionId) lastAcked.current = Math.max(lastAcked.current, ack.data.seq);
      }
    };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 5_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [assignmentId, enabled, t]);

  if (!state && !error) return null;
  return <p role="status" className="mb-3 rounded-xl border border-primary/20 bg-card px-4 py-3 font-bold">
    {error || (state ? t(effectiveStateTranslation[state]) : null)}
  </p>;
}

export function ClassroomLiveCard({ enabled = false }: { enabled?: boolean }) {
  const t = useTranslations("learningExperience.classroom");
  const router = useRouter();
  const [sessions, setSessions] = React.useState<LearnerClassroomSession[]>([]);
  const [joining, setJoining] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (!enabled) {
      setSessions([]);
      return;
    }
    let active = true;
    void getLearnerClassroomSessions().then((result) => {
      if (!active) return;
      if (result.status === "success" && result.data) setSessions(result.data.sessions);
      else setSessions([]);
    });
    return () => { active = false; };
  }, [enabled]);

  async function join(session: LearnerClassroomSession) {
    const sessionId = session.sessionId;
    setJoining(sessionId);
    setError("");
    const result = await joinLearnerClassroomSession(sessionId);
    setJoining(null);
    if (result.status === "success" && result.data && result.data.sessionId === sessionId) {
      const lessonEntry = result.data.lessonEntry ?? session.lessonEntry;
      if (!lessonEntry) {
        setError(t("commandFailed"));
        return;
      }
      const tutorSlug = lessonEntry.body.tutorSlug || "nova";
      const query = new URLSearchParams({
        mode: "homework",
        assignmentId: lessonEntry.body.assignmentId,
        assignmentVersion: String(lessonEntry.body.assignmentVersion),
      });
      router.push(`/learner/stage/${encodeURIComponent(tutorSlug)}?${query.toString()}`);
    } else if (errorCode(result) === "feature_disabled" || [403, 404].includes(errorStatus(result) ?? 0)
      || ["session_not_found", "classroom_not_found"].includes(errorCode(result) ?? "")) {
      setSessions([]);
      setError(t("unavailable"));
    } else setError(t("commandFailed"));
  }

  if (!enabled || !sessions.length) return null;
  return <section className="mt-4 rounded-2xl border border-primary/20 bg-card p-4" aria-labelledby="classroom-live-heading">
    <h2 id="classroom-live-heading" className="font-heading text-lg font-bold">{t("classLiveTitle")}</h2>
    <ul className="mt-2 space-y-3">{sessions.map((session) => <li key={session.sessionId} className="flex flex-wrap items-center justify-between gap-3">
      <p>{session.classroomName}</p>
      <button type="button" disabled={joining !== null} onClick={() => void join(session)} className="min-h-11 rounded-xl bg-primary px-4 font-bold text-white">
        {joining === session.sessionId ? t("loading") : t("joinClass")}
      </button>
    </li>)}</ul>
    {error && <p role="alert">{error}</p>}
  </section>;
}
