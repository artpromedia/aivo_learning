"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  createClassroomGroup,
  createClassroomSession,
  deleteClassroomGroup,
  getClassroomLive,
  getClassroomPrepare,
  getClassroomReview,
  getLearnerClassroomSession,
  listClassroomObjectives,
  listTeacherClasses,
  sendClassroomCommand,
  updateClassroomGroup,
  type ClassroomLive,
  type ClassroomObjective,
  type ClassroomPrepare,
  type ClassroomReview,
  type TeacherClass,
} from "@/lib/api/learning-experience/classroom";
import { isLxEnabled, useLxCapabilities } from "@/lib/api/learning-experience/capabilities";

export function TeacherTeachPrepare() {
  const t = useTranslations("learningExperience.classroom");
  const router = useRouter();
  const [classes, setClasses] = React.useState<TeacherClass[]>([]);
  const [objectives, setObjectives] = React.useState<ClassroomObjective[]>([]);
  const [classId, setClassId] = React.useState("");
  const [objectiveId, setObjectiveId] = React.useState("");
  const [prepare, setPrepare] = React.useState<ClassroomPrepare | null>(null);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [groupName, setGroupName] = React.useState("");
  const [groupId, setGroupId] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    void listTeacherClasses().then((result) => { if (result.ok) setClasses(result.data.classes); else setError(t("unavailable")); });
  }, [t]);
  React.useEffect(() => {
    setObjectives([]);
    setObjectiveId("");
    setPrepare(null);
    setSelected([]);
    setGroupName("");
    setGroupId("");
    if (classId) void listClassroomObjectives(classId).then((result) => { if (result.ok) setObjectives(result.data.objectives); });
  }, [classId]);
  React.useEffect(() => {
    setPrepare(null);
    setSelected([]);
    if (classId && objectiveId) void getClassroomPrepare(classId, objectiveId).then((result) => {
      if (result.ok) setPrepare(result.data); else setError(t("unavailable"));
    });
  }, [classId, objectiveId, t]);

  const toggleLearner = (learnerId: string) => setSelected((ids) =>
    ids.includes(learnerId) ? ids.filter((id) => id !== learnerId) : [...ids, learnerId]);
  async function saveGroup() {
    if (!classId || !objectiveId || !groupName.trim()) return;
    setBusy(true);
    const result = groupId
      ? await updateClassroomGroup(classId, groupId, { objectiveId, name: groupName.trim(), learnerIds: selected })
      : await createClassroomGroup(classId, { objectiveId, name: groupName.trim(), learnerIds: selected });
    setBusy(false);
    if (result.ok) setGroupId(result.data.groupId);
    else setError(t("groupFailed"));
  }
  async function removeGroup() {
    if (!classId || !groupId) return;
    const result = await deleteClassroomGroup(classId, groupId);
    if (result.ok) { setGroupId(""); setGroupName(""); }
  }
  async function startSession() {
    if (!prepare) return;
    setBusy(true);
    const result = await createClassroomSession({
      classId,
      objectiveId,
      assignmentIds: prepare.assignments.map((item) => item.assignmentId),
    });
    setBusy(false);
    if (result.ok) router.push(`/teacher/teach/${encodeURIComponent(result.data.sessionId)}`);
    else setError(t("startFailed"));
  }

  return <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
    <h1 className="text-2xl font-black">{t("prepareTitle")}</h1>
    <label className="block font-bold">{t("chooseClass")}
      <select value={classId} onChange={(event) => setClassId(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-default bg-card px-3">
        <option value="">{t("chooseClass")}</option>{classes.map((item) => <option key={item.classId} value={item.classId}>{item.name}</option>)}
      </select>
    </label>
    <label className="block font-bold">{t("chooseObjective")}
      <select value={objectiveId} onChange={(event) => setObjectiveId(event.target.value)} disabled={!classId} className="mt-1 min-h-11 w-full rounded-xl border border-default bg-card px-3">
        <option value="">{t("chooseObjective")}</option>{objectives.map((item) => <option key={item.objectiveId} value={item.objectiveId}>{item.label}</option>)}
      </select>
    </label>
    {error && <p role="alert">{error}</p>}
    {prepare && <>
      <section className="rounded-2xl border border-default bg-card p-4">
        <h2 className="text-lg font-bold">{t("learners")}</h2>
        <ul className="mt-2 divide-y divide-default">{prepare.learners.map((learner) => <li key={learner.learnerId} className="py-3">
          <p className="font-bold">{learner.displayName}</p>
          <p className="text-sm text-muted">{t("evidence")}: {t(`evidenceValues.${learner.evidence}`)}; {learner.prerequisiteGap ? t("prerequisiteGap") : t("noPrerequisiteGap")}</p>
          {learner.accessNeeds.length > 0 && <p className="text-sm">{t("accessNeeds")}: {learner.accessNeeds.join(", ")}</p>}
          <p className="text-sm">{t("assignmentState")}: {prepare.assignments.map((item) => item.state).join(", ") || t("none")}</p>
        </li>)}</ul>
      </section>
      <section className="rounded-2xl border border-default bg-card p-4">
        <h2 className="text-lg font-bold">{t("groups")}</h2>
        <p className="mb-3 text-sm font-semibold">{t("groupNameWarning")}</p>
        <label className="block font-bold">{t("groupName")}
          <input value={groupName} onChange={(event) => setGroupName(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-default px-3" />
        </label>
        <ul className="my-3 space-y-2">{prepare.learners.map((learner) => <li key={learner.learnerId}>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={selected.includes(learner.learnerId)} onChange={() => toggleLearner(learner.learnerId)} />{learner.displayName}</label>
        </li>)}</ul>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || !groupName.trim()} onClick={() => void saveGroup()} className="min-h-11 rounded-xl border border-default px-4 font-bold">{groupId ? t("renameGroup") : t("createGroup")}</button>
          {groupId && <button type="button" onClick={() => void removeGroup()} className="min-h-11 rounded-xl border border-default px-4 font-bold">{t("deleteGroup")}</button>}
        </div>
      </section>
      <section className="rounded-2xl border border-default bg-card p-4">
        <h2 className="text-lg font-bold">{t("previews")}</h2><ul className="list-disc pl-5">{prepare.previews.map((item) => <li key={item.experienceId}>{item.label}</li>)}</ul>
        <button type="button" disabled={busy} onClick={() => void startSession()} className="mt-4 min-h-11 rounded-xl bg-primary px-4 font-bold text-white">{t("startSession")}</button>
      </section>
    </>}
  </main>;
}

export function TeacherTeachLive({ sessionId }: { sessionId: string }) {
  const t = useTranslations("learningExperience.classroom");
  const [live, setLive] = React.useState<ClassroomLive | null>(null);
  const [error, setError] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [announcement, setAnnouncement] = React.useState("");
  const lastSeq = React.useRef(-1);
  const seenHelp = React.useRef(new Set<string>());
  const refresh = React.useCallback(async () => {
    const result = await getClassroomLive(sessionId);
    if (!result.ok || result.data.sessionId !== sessionId || result.data.seq < lastSeq.current) return;
    lastSeq.current = result.data.seq;
    const fresh = result.data.learners.filter((learner) => learner.helpRequest &&
      !seenHelp.current.has(`${learner.learnerId}:${learner.helpRequest.requestedAt}`));
    fresh.forEach((learner) => seenHelp.current.add(`${learner.learnerId}:${learner.helpRequest!.requestedAt}`));
    if (fresh.length) setAnnouncement(t("newHelpRequests", { count: fresh.length }));
    setLive(result.data);
  }, [sessionId, t]);
  React.useEffect(() => {
    lastSeq.current = -1;
    seenHelp.current.clear();
    setLive(null);
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function command(type: Parameters<typeof sendClassroomCommand>[1]["type"], targets?: { groupId?: string; learnerIds?: string[] }) {
    if (!live) return;
    const result = await sendClassroomCommand(sessionId, { type, targets, expectedSeq: live.seq });
    if (result.ok) {
      const skippedBreaks = result.data.skipped.filter((item) => item.reason === "personal_break").length;
      setSummary([
        t("applied", { count: result.data.applied.length }),
        t("skipped", { count: result.data.skipped.length }),
        ...(skippedBreaks ? [t("skippedBreak", { count: skippedBreaks })] : []),
      ].join(" · "));
      await refresh();
    } else if (result.kind === "conflict" && result.error === "stale_command") {
      await refresh();
      setError(t("staleCommand"));
    } else setError(t("commandFailed"));
  }

  if (!live) return <main className="p-5"><p role="status">{error || t("loading")}</p></main>;
  return <main className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
    <h1 className="text-2xl font-black">{t("liveTitle")}</h1>
    <p className="sr-only" aria-live="polite">{announcement}</p>
    {error && <p role="alert">{error}</p>}{summary && <p role="status">{summary}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => void command("pause_all")} className="min-h-11 rounded-xl border px-3">{t("pauseAll")}</button>
      <button type="button" onClick={() => void command("resume_all")} className="min-h-11 rounded-xl border px-3">{t("resumeAll")}</button>
      <Link href={`/teacher/teach/${encodeURIComponent(sessionId)}/review`} className="inline-flex min-h-11 items-center rounded-xl border px-3 font-bold">{t("review")}</Link>
    </div>
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{live.learners.map((learner) => {
      const evidenceLabel = !learner.evidenceSignal || !learner.evidenceSignal.observedAt
        ? t("evidenceUnknown")
        : Date.now() - Date.parse(learner.evidenceSignal.observedAt) > 120_000
          ? t("evidenceStale")
          : t(`signalValues.${learner.evidenceSignal.kind}`);
      const minutes = learner.helpRequest ? Math.max(0, Math.floor((Date.now() - Date.parse(learner.helpRequest.requestedAt)) / 60_000)) : null;
      return <li key={learner.learnerId} className="rounded-2xl border border-default bg-card p-4">
        <h2 className="font-bold">{learner.displayName}</h2>
        <p>{t("attendance")}: {t(`attendanceValues.${learner.attendance}`)}</p>
        <p>{t("connection")}: {t(`connectionValues.${learner.connection}`)}</p>
        {learner.personalBreak && <p>{t("personalBreak")}</p>}{learner.accessIssue && <p>{t("accessIssue")}</p>}
        {minutes !== null && <p>{t("helpAsked", { minutes })}</p>}
        <p>{t("evidenceFreshness")}: {evidenceLabel}</p>
        <div className="mt-2 hidden flex-wrap gap-2 sm:flex">
          <button type="button" onClick={() => void command("pause_learner", { learnerIds: [learner.learnerId] })} className="min-h-11 rounded-xl border px-3">{t("pauseLearner")}</button>
          <button type="button" onClick={() => void command("resume_learner", { learnerIds: [learner.learnerId] })} className="min-h-11 rounded-xl border px-3">{t("resumeLearner")}</button>
          {learner.groupId && <>
            <button type="button" onClick={() => void command("start_group", { groupId: learner.groupId! })} className="min-h-11 rounded-xl border px-3">{t("startGroup")}</button>
            <button type="button" onClick={() => void command("end_group", { groupId: learner.groupId! })} className="min-h-11 rounded-xl border px-3">{t("endGroup")}</button>
          </>}
        </div>
      </li>;
    })}</ul>
    <button type="button" onClick={() => void command("end_session")} className="min-h-11 rounded-xl bg-primary px-4 font-bold text-white">{t("endSession")}</button>
  </main>;
}

export function TeacherTeachReview({ sessionId }: { sessionId: string }) {
  const t = useTranslations("learningExperience.classroom");
  const [review, setReview] = React.useState<ClassroomReview | null>(null);
  React.useEffect(() => {
    void getClassroomReview(sessionId).then((result) => { if (result.ok) setReview(result.data); });
  }, [sessionId]);
  if (!review) return <main className="p-5"><p role="status">{t("loading")}</p></main>;
  return <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
    <h1 className="text-2xl font-black">{t("reviewTitle")}</h1>
    <section><h2 className="font-bold">{t("nextTeaching")}</h2><ul>{review.nextTeaching.map((item, i) => <li key={i}>{item.text}</li>)}</ul></section>
    <section><h2 className="font-bold">{t("misconceptions")}</h2><ul>{review.misconceptions.map((item, i) => <li key={i}>{item.label} ({item.learnerCount})</li>)}</ul></section>
    <section><h2 className="font-bold">{t("checkIns")}</h2><ul>{review.checkIns.map((item) => <li key={item.learnerId}>{item.displayName}: {item.reason}</li>)}</ul></section>
    <section><h2 className="font-bold">{t("workToReview")}</h2><ul>{review.workToReview.map((item, i) => <li key={i}>{item.projectId ? t("projectWork") : item.assignmentId ? <Link className="underline" href="/teacher/review-queue">{t("assignmentWork")}</Link> : t("workItem")}</li>)}</ul></section>
  </main>;
}

export function ClassroomLearnerBanner({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learningExperience.classroom");
  const capabilities = useLxCapabilities(learnerId);
  const enabled = isLxEnabled(capabilities, "classroom");
  const [message, setMessage] = React.useState("");
  React.useEffect(() => {
    if (!enabled) return;
    let live = true;
    void getLearnerClassroomSession().then((result) => {
      if (!live || !result.ok || !result.data.active) return;
      if (result.data.state === "paused_by_teacher") setMessage(t("learnerPaused"));
      else if (result.data.state === "group") setMessage(t("learnerGroup"));
    });
    return () => { live = false; };
  }, [enabled, learnerId, t]);
  return message ? <p role="status" className="mb-3 rounded-xl border border-primary/20 bg-card px-4 py-3 font-bold">{message}</p> : null;
}
