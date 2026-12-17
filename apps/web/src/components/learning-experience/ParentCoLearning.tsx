"use client";

import * as React from "react";
import { coLearningActionKey } from "@/i18n/enum-message-keys";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CO_LEARNING_INVITE_POLICY } from "@aivo/aivo-intelligence-contracts";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import type { CoLearningObservation, CoLearningStatus } from "@aivo/aivo-intelligence-contracts";
import type { Result } from "@/lib/contracts/types";
import {
  endCoLearning,
  getAdultLiveLesson,
  getCoLearningCoach,
  getCoLearningDebrief,
  getCoLearningSession,
  heartbeatCoLearning,
  joinCoLearning,
  leaveCoLearning,
  recordCoLearningObservation,
  sendCoLearningAction,
  type AdultCoLearningStatus,
  type AdultLiveLessons,
  type CoachView,
  type Debrief,
} from "@/lib/api/learning-experience/co-learning";
import { newIdempotencyKey } from "@/lib/api/learning-experience/transport";

const JOIN_ERROR_COPY: Record<string, string> = {
  invite_expired: "errors.invitationExpired",
  invite_attempts_exhausted: "errors.invitationExpired",
  adult_relationship_required: "errors.notLinked",
  adult_not_invited: "errors.wrongLearner",
  invite_invalid: "errors.joinFailed",
  feature_disabled: "sessionUnavailable",
};

const SESSION_ERROR_COPY: Record<string, string> = {
  co_learning_not_found: "sessionUnavailable",
  adult_relationship_required: "errors.notLinked",
  adult_not_invited: "errors.wrongLearner",
  feature_disabled: "sessionUnavailable",
};

const liveStatuses: readonly CoLearningStatus[] = ["active"];

export function ParentLiveLessonCard({ learnerId, enabled }: { learnerId: string; enabled: boolean }) {
  const t = useTranslations("learningExperience");
  const [live, setLive] = React.useState<AdultLiveLessons | null>(null);
  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    void getAdultLiveLesson(learnerId).then((result) => {
      if (active && result.status === "success" && result.data?.lessons.length) setLive(result.data);
    });
    return () => { active = false; };
  }, [enabled, learnerId]);
  if (!enabled || !live) return null;
  const joined = live.coLearning.find((session) => session.joinedByMe && session.status === "active");
  return (
    <Link
      href={joined ? `/parent/co-learning/${encodeURIComponent(joined.sessionId)}` : "/parent/co-learning"}
      className="inline-flex min-h-11 items-center rounded-chip border border-default bg-card px-4 font-bold text-action hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
    >
      {t("entryPoints.joinLesson")}
    </Link>
  );
}

function hasData<T>(result: Result<T>): result is Result<T> & { status: "success"; data: T } {
  return result.status === "success" && result.data !== undefined;
}

function adultStatus(value: unknown): value is AdultCoLearningStatus {
  return Boolean(value && typeof value === "object" && "learnerId" in value);
}

function errorCode(result: Result<unknown>): string {
  return result.status === "error" ? result.error?.code ?? "joinFailed" : "joinFailed";
}

function actionLabel(action: CoachView["options"][number]["action"]): string {
  // One mapping for web, mobile and the registry test (src/i18n/server-enum-keys.ts).
  return coLearningActionKey(action);
}

function nextActionLabel(action: string): string {
  if (action === "keep_going_with_tutor" || action === "try_again_later") return "learner.keepGoing";
  if (action === "take_a_break") return "option.take_break";
  if (action === "accept_adult") return "confirm";
  if (action === "decline_adult") return "notMyChild";
  return "sessionUnavailable";
}

function observationLabelKey(observation: string): string {
  if (observation === "demonstrated") return "observation.tried_independently";
  if (observation === "partial") return "observation.needed_prompt";
  if (observation === "not_yet") return "observation.did_not_try";
  return "observation.other";
}

function RecoveryMessage({ code, message }: { code: string; message: string }) {
  return <p role="alert" data-error-code={code}>{message}</p>;
}

export function ParentCoLearningJoin({ enabled = true }: { enabled?: boolean }) {
  const t = useTranslations("learningExperience.coLearning");
  const router = useRouter();
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [unavailable, setUnavailable] = React.useState(false);

  const submit = React.useCallback(async () => {
    if (code.length !== CO_LEARNING_INVITE_POLICY.codeLength || busy) return;
    setBusy(true);
    setError("");
    const result = await joinCoLearning(code.toUpperCase());
    setBusy(false);
    if (hasData(result)) {
      router.push(`/parent/co-learning/${encodeURIComponent(result.data.sessionId)}`);
      return;
    }
    const key = JOIN_ERROR_COPY[errorCode(result)] ?? "joinFailed";
    if (key === "sessionUnavailable") setUnavailable(true);
    setError(key);
  }, [busy, code, router]);

  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/parent/home" />;
  if (unavailable) {
    return <main className="mx-auto max-w-xl p-5"><p role="status">{t("sessionUnavailable")}</p></main>;
  }

  return (
    <main className="mx-auto max-w-xl space-y-5 p-4 sm:p-6">
      <h1 className="text-2xl font-black">{t("joinTitle")}</h1>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="space-y-4 rounded-2xl border border-default bg-card p-5">
        <label className="block font-bold" htmlFor="co-learning-code">{t("codeLabel", { codeLength: CO_LEARNING_INVITE_POLICY.codeLength })}</label>
        <input
          id="co-learning-code"
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CO_LEARNING_INVITE_POLICY.codeLength))}
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={CO_LEARNING_INVITE_POLICY.codeLength}
          className="min-h-12 w-full rounded-xl border border-default px-3 text-2xl font-black tracking-[0.3em]"
        />
        {error && <RecoveryMessage code={error} message={t(error)} />}
        <button type="submit" disabled={busy || code.length !== CO_LEARNING_INVITE_POLICY.codeLength} className="min-h-11 rounded-chip bg-action px-5 py-2 font-bold text-action-fg hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 disabled:opacity-50">
          {t("join")}
        </button>
      </form>
    </main>
  );
}

export function ParentCoLearningSession({ coLearningId, enabled = true }: { coLearningId: string; enabled?: boolean }) {
  // A new session needs its own learner confirmation and independently loaded summary.
  return <SessionContent key={JSON.stringify([coLearningId, enabled])} coLearningId={coLearningId} enabled={enabled} />;
}

function SessionContent({ coLearningId, enabled }: { coLearningId: string; enabled: boolean }) {
  const t = useTranslations("learningExperience.coLearning");
  const router = useRouter();
  const { status: learnersStatus, learners } = useParentLearners();
  const [session, setSession] = React.useState<AdultCoLearningStatus | null>(null);
  const [confirmedLearner, setConfirmedLearner] = React.useState<string | null>(null);
  const [coach, setCoach] = React.useState<CoachView | null>(null);
  const [debrief, setDebrief] = React.useState<Debrief | null>(null);
  const [error, setError] = React.useState("");
  const [closed, setClosed] = React.useState(false);
  const [observation, setObservation] = React.useState<CoLearningObservation>("not_observed");
  const [observationSaved, setObservationSaved] = React.useState(false);
  const [supportUnavailable, setSupportUnavailable] = React.useState<string[]>([]);
  const [supportRequested, setSupportRequested] = React.useState(false);
  const [actionBusy, setActionBusy] = React.useState(false);
  const pendingAction = React.useRef<{ intent: string; id: string } | null>(null);
  const pendingObservation = React.useRef<{ intent: string; id: string } | null>(null);
  const linkedLearner = session && learnersStatus === "success"
    ? learners.find((learner) => learner.id === session.learnerId)
    : undefined;
  const confirmed = !!linkedLearner && linkedLearner.id === confirmedLearner && !closed;
  const learnerIsNotLinked = learnersStatus === "success" && !linkedLearner;
  const learnerName = linkedLearner
    ? [linkedLearner.firstName, linkedLearner.lastName].filter(Boolean).join(" ")
    : "";

  const handleFailure = React.useCallback((result: Result<unknown>, copy: Record<string, string>) => {
    const code = errorCode(result);
    const key = copy[code] ?? "sessionUnavailable";
    setError(t(key));
    if (["co_learning_not_found", "adult_relationship_required", "adult_not_invited", "feature_disabled"].includes(code)) {
      setClosed(true);
      setCoach(null);
    }
  }, [t]);

  const refreshSession = React.useCallback(async () => {
    if (!enabled) return;
    const result = await getCoLearningSession(coLearningId);
    if (!hasData(result)) {
      handleFailure(result, SESSION_ERROR_COPY);
      return;
    }
    if (!adultStatus(result.data) || result.data.sessionId !== coLearningId) {
      setClosed(true);
      setError(t("sessionUnavailable"));
      return;
    }
    setSession(result.data);
    setError("");
    if (!liveStatuses.includes(result.data.status)) setCoach(null);
  }, [coLearningId, enabled, handleFailure, t]);

  const refreshCoach = React.useCallback(async () => {
    if (!enabled) return;
    const result = await getCoLearningCoach(coLearningId);
    if (hasData(result)) {
      const next = result.data;
      if (next.sessionId !== coLearningId || next.status !== "active") setCoach(null);
      else setCoach((prior) => !prior || next.version >= prior.version ? next : prior);
      return;
    }
    handleFailure(result, SESSION_ERROR_COPY);
  }, [coLearningId, enabled, handleFailure]);

  React.useEffect(() => { if (enabled) void refreshSession(); }, [enabled, refreshSession]);

  React.useEffect(() => {
    if (!enabled) return;
    if (closed || !session || !["invited", "active", "paused", "handed_back"].includes(session.status)) return;
    const timer = window.setInterval(() => { void refreshSession(); }, 5000);
    return () => window.clearInterval(timer);
  }, [enabled, closed, refreshSession, session?.status]);

  React.useEffect(() => {
    if (!enabled) return;
    if (!confirmed || !session || !liveStatuses.includes(session.status)) {
      setCoach(null);
      return;
    }
    void refreshCoach();
    const timer = window.setInterval(() => { void refreshCoach(); }, 5000);
    return () => window.clearInterval(timer);
  }, [confirmed, enabled, refreshCoach, session?.status]);

  React.useEffect(() => {
    if (!confirmed || session?.status !== "active") return;
    const timer = window.setInterval(() => {
      void heartbeatCoLearning(coLearningId).then((result) => {
        if (result.status === "error" && ["feature_disabled", "co_learning_not_found", "adult_relationship_required"].includes(result.error?.code ?? "")) {
          handleFailure(result, SESSION_ERROR_COPY);
        }
      });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [coLearningId, confirmed, handleFailure, session?.status]);

  React.useEffect(() => {
    if (closed || !enabled || session?.status !== "ended" || debrief || !session.debriefAvailable) return;
    let active = true;
    void getCoLearningDebrief(coLearningId).then((result) => {
      if (!active) return;
      if (hasData(result) && result.data.sessionId === coLearningId) setDebrief(result.data);
      else handleFailure(result, SESSION_ERROR_COPY);
    });
    return () => { active = false; };
  }, [closed, enabled, coLearningId, debrief, handleFailure, session?.debriefAvailable, session?.status]);

  async function submitAction(action: CoachView["options"][number]["action"]) {
    if (!coach || actionBusy) return;
    setActionBusy(true);
    const intent = JSON.stringify([coLearningId, action, coach.currentStep?.stepId, coach.version]);
    if (pendingAction.current?.intent !== intent) {
      pendingAction.current = { intent, id: newIdempotencyKey() };
    }
    const result = await sendCoLearningAction(coLearningId, {
      action,
      stepId: coach.currentStep?.stepId,
      expectedVersion: coach.version,
    }, pendingAction.current.id);
    setActionBusy(false);
    if (!hasData(result)) {
      if (errorCode(result) === "stale_version") {
        pendingAction.current = null;
        await refreshSession();
        await refreshCoach();
      } else {
        handleFailure(result, SESSION_ERROR_COPY);
      }
      return;
    }
    pendingAction.current = null;
    setSession(result.data);
    setCoach(null);
    if (result.data.supportRequest?.status === "unavailable") {
      setSupportUnavailable(result.data.supportRequest.nextActions ?? []);
      setSupportRequested(false);
    } else if (action === "request_human_support") {
      setSupportRequested(true);
      setSupportUnavailable([]);
    }
    setError("");
    await refreshCoach();
  }

  async function submitObservation() {
    if (actionBusy) return;
    setActionBusy(true);
    const intent = JSON.stringify([coLearningId, coach?.currentStep?.stepId, observation]);
    if (pendingObservation.current?.intent !== intent) {
      pendingObservation.current = { intent, id: newIdempotencyKey() };
    }
    const result = await recordCoLearningObservation(coLearningId, {
      stepId: coach?.currentStep?.stepId,
      observation,
    }, pendingObservation.current.id);
    setActionBusy(false);
    if (hasData(result)) {
      pendingObservation.current = null;
      setObservationSaved(true);
      setError("");
    } else {
      handleFailure(result, SESSION_ERROR_COPY);
    }
  }

  async function finish() {
    const result = await endCoLearning(coLearningId);
    if (!hasData(result)) {
      handleFailure(result, SESSION_ERROR_COPY);
      return;
    }
    if (!adultStatus(result.data) || result.data.sessionId !== coLearningId) {
      setError(t("sessionUnavailable"));
      return;
    }
    setSession(result.data);
    setCoach(null);
    // If the response omits a saved summary, the same read used on resume will fetch it.
    if ("debrief" in result.data && result.data.debrief?.sessionId === coLearningId) {
      setDebrief(result.data.debrief);
    }
  }

  async function wrongLearner() {
    const result = await leaveCoLearning(coLearningId);
    if (hasData(result)) {
      router.push("/parent/co-learning");
    } else {
      handleFailure(result, SESSION_ERROR_COPY);
    }
  }

  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/parent/home" />;
  if (closed) {
    return <main className="mx-auto max-w-xl space-y-4 p-5">
      <RecoveryMessage code="sessionUnavailable" message={error || t("sessionUnavailable")} />
      <p>{t("observationTitle")}: {t(observationLabelKey(observation))}</p>
      <Link href="/parent/co-learning" className="inline-flex min-h-11 items-center rounded-xl border border-default px-4 font-bold">{t("backToJoin")}</Link>
    </main>;
  }

  if (!session) {
    return <main className="mx-auto max-w-xl p-5"><p role="status">{error || t("loading")}</p></main>;
  }

  if (session.status === "ended" || session.status === "expired" || session.status === "cancelled") {
    return (
      <main className="mx-auto max-w-xl space-y-4 p-5">
        <h1 className="text-2xl font-black">{t(`states.${session.status === "cancelled" ? "ended" : session.status}`)}</h1>
        {session.status === "ended" && session.debriefAvailable && debrief ? <DebriefView debrief={debrief} /> : <p>{t(`recovery.${session.status === "cancelled" ? "ended" : session.status}`)}</p>}
        <Link href="/parent/co-learning" className="inline-flex min-h-11 items-center rounded-xl border border-default px-4 font-bold">{t("backToJoin")}</Link>
      </main>
    );
  }

  if (session.status === "invited") {
    return <main className="mx-auto max-w-xl space-y-4 p-5">
      <p role="status">{t("learnerWaiting")}</p>
      <Link href="/parent/co-learning" className="inline-flex min-h-11 items-center rounded-xl border border-default px-4 font-bold">{t("backToJoin")}</Link>
    </main>;
  }

  if (!confirmed) {
    return (
      <main className="mx-auto max-w-xl space-y-4 p-5">
        <h1 className="text-2xl font-black">{t("joinTitle")}</h1>
        {linkedLearner
          ? <p>{t("confirmDescription", { learnerName })}</p>
          : learnerIsNotLinked
            ? <p role="alert">{t("errors.notLinked")}</p>
            : <p role="status">{t(learnersStatus === "error" ? "sessionUnavailable" : "loading")}</p>}
        {linkedLearner && session.lesson?.title ? <p><strong>{t("lessonTitleLabel")}</strong> {session.lesson.title}</p> : null}
        {linkedLearner && session.lesson?.subject ? <p><strong>{t("lessonSubjectLabel")}</strong> {session.lesson.subject}</p> : null}
        {linkedLearner && session.lesson?.goal.objective ? <p><strong>{t("lessonObjectiveLabel")}</strong> {session.lesson.goal.objective}</p> : null}
        {linkedLearner && session.lesson?.goal.whyItMatters ? <p><strong>{t("lessonWhyItMattersLabel")}</strong> {session.lesson.goal.whyItMatters}</p> : null}
        {error && <RecoveryMessage code="sessionUnavailable" message={error} />}
        <div className="flex flex-wrap gap-3">
          {linkedLearner ? <button type="button" onClick={() => setConfirmedLearner(linkedLearner.id)} className="min-h-11 rounded-chip bg-action px-4 font-bold text-action-fg hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2">{t("confirm")}</button> : null}
          {learnerIsNotLinked ? <button type="button" onClick={() => void wrongLearner()} className="min-h-11 rounded-xl border border-default px-4 font-bold">{t("notMyChild")}</button> : null}
          {learnersStatus === "error" ? <Link href="/parent/co-learning" className="inline-flex min-h-11 items-center rounded-xl border border-default px-4 font-bold">{t("backToJoin")}</Link> : null}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <h1 className="text-xl font-black">{coach?.status === "active" ? coach.goal.objective : t("loading")}</h1>
      {error && <RecoveryMessage code="sessionUnavailable" message={error} />}
      {coach?.status === "active" && coach.answerBearingWithheld && <p role="status" className="rounded-xl bg-surface p-3 font-semibold">{t("answersWithheld")}</p>}
      {coach?.status === "active" && coach.freshCheckRequired && <p className="rounded-xl bg-surface p-3">{t("independentCheck")}</p>}
      {coach?.status === "active" && <section className="space-y-3 rounded-2xl border border-default bg-card p-4">
        <h2 className="font-bold">{t("goal")}</h2>
        <p>{coach.goal.whyItMatters ?? coach.goal.objective}</p>
        {coach.currentStep && <>
          <h2 className="font-bold">{t("currentStep")}</h2>
          <p>{coach.currentStep.prompt}</p>
        </>}
        {coach.status === "active" && coach.cue && <div className="rounded-xl bg-surface p-3">
          <h2 className="font-bold">{t("trySaying")}</h2>
          <p>{coach.cue.text}</p>
          {coach.cue.answerBearing && <p className="mt-2 text-sm font-semibold">{t("answerBearing")}</p>}
        </div>}
        {coach.status === "active" && coach.lookFor && <p>{coach.lookFor.text}</p>}
      </section>}
      {coach?.status === "active" && <section className="space-y-3 rounded-2xl border border-default bg-card p-4">
        <h2 className="font-bold">{t("options")}</h2>
        <div className="flex flex-wrap gap-2">
          {coach.options.filter((option) => option.available).map((option) => (
            <button
              key={option.action}
              type="button"
              onClick={() => void submitAction(option.action)}
              disabled={actionBusy}
              className="min-h-11 rounded-xl border border-default px-3 font-bold"
            >
              {t(`option.${actionLabel(option.action)}`)}
            </button>
          ))}
        </div>
      </section>}
      {supportRequested && <p role="status">{t("learner.supportedRoute")}</p>}
      {supportUnavailable.length > 0 && <section className="rounded-xl border border-default p-3">
        <p>{t("sessionUnavailable")}</p>
        <ul className="list-disc pl-5">{supportUnavailable.map((action) => <li key={action}>{t(nextActionLabel(action))}</li>)}</ul>
      </section>}
      {coach?.status === "active" && <section className="space-y-3 rounded-2xl border border-default bg-card p-4">
        <h2 className="font-bold">{t("observationTitle")}</h2>
        <label className="block font-semibold" htmlFor="co-learning-observation">{t("observationTitle")}</label>
        <select id="co-learning-observation" value={observation} onChange={(event) => setObservation(event.target.value as CoLearningObservation)} className="min-h-11 w-full rounded-xl border border-default px-3">
          {([
            ["demonstrated", "tried_independently"],
            ["partial", "needed_prompt"],
            ["not_yet", "did_not_try"],
            ["not_observed", "other"],
          ] as const).map(([value, label]) => <option key={value} value={value}>{t(`observation.${label}`)}</option>)}
        </select>
        <button type="button" disabled={actionBusy} onClick={() => void submitObservation()} className="min-h-11 rounded-xl border border-default px-4 font-bold disabled:opacity-50">{t("saveObservation")}</button>
        {observationSaved && <p role="status">{t("observationNotValidated")}</p>}
      </section>}
      <button type="button" onClick={() => void finish()} className="min-h-11 rounded-chip bg-action px-4 font-bold text-action-fg hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2">{t("finish")}</button>
    </main>
  );
}

function DebriefView({ debrief }: { debrief: Debrief }) {
  const t = useTranslations("learningExperience.coLearning");
  return <section className="space-y-3 rounded-2xl border border-default bg-card p-4">
    <h2 className="font-bold">{t("debrief.title")}</h2>
    <p>{t("debrief.demonstrated")}: {debrief.demonstrated.map((item) => item.stepId).join(", ") || "—"}</p>
    <p>{t("debrief.neededSupport")}: {debrief.neededSupport.map((item) => item.stepId).join(", ") || "—"}</p>
    {debrief.adultObservations.length > 0 && <p>{t("observationTitle")}: {debrief.adultObservations.map((item) => t(observationLabelKey(item.observation))).join(", ")}</p>}
    {debrief.followUp && <div>
      <p>{t("debrief.followUp", { text: debrief.followUp.title })}</p>
    </div>}
    {debrief.nextCheck && <p>{t("debrief.nextCheck", { label: debrief.nextCheck.note })}</p>}
    <p className="text-sm">{t("observationNotValidated")}</p>
  </section>;
}
