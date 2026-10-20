"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  endCoLearning,
  getCoLearningCoach,
  getCoLearningSession,
  getCoLearningDebrief,
  handBackCoLearning,
  joinCoLearning,
  leaveCoLearning,
  recordCoLearningObservation,
  type CoachView,
  type CoLearningSession,
  type Debrief,
} from "@/lib/api/learning-experience/co-learning";

const ERROR_COPY: Record<string, string> = {
  invitation_expired: "invitationExpired",
  not_linked: "notLinked",
  wrong_learner: "wrongLearner",
  wrong_tenant: "wrongTenant",
  already_joined: "alreadyJoined",
};

function errorCode(result: { error: string | null; body: unknown }): string {
  if (result.error) return result.error;
  if (result.body && typeof result.body === "object" && "error" in result.body) {
    return String((result.body as { error: unknown }).error);
  }
  return "joinFailed";
}

export function ParentCoLearningJoin() {
  const t = useTranslations("learningExperience.coLearning");
  const router = useRouter();
  const search = useSearchParams();
  const invitationId = search.get("invitationId");
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const autoJoined = React.useRef(false);

  const submit = React.useCallback(async (input: { code?: string; invitationId?: string }) => {
    setBusy(true);
    const result = await joinCoLearning(input);
    setBusy(false);
    if (result.ok) {
      router.push(`/parent/co-learning/${encodeURIComponent(result.data.coLearningId)}`);
    } else {
      const key = ERROR_COPY[errorCode(result)] ?? "joinFailed";
      setError(t(`errors.${key}`));
    }
  }, [router, t]);

  React.useEffect(() => {
    if (invitationId && !autoJoined.current) {
      autoJoined.current = true;
      void submit({ invitationId });
    }
  }, [invitationId, submit]);

  return (
    <main className="mx-auto max-w-xl space-y-5 p-4 sm:p-6">
      <h1 className="text-2xl font-black">{t("joinTitle")}</h1>
      <form onSubmit={(event) => { event.preventDefault(); void submit({ code: code.toUpperCase() }); }} className="space-y-4 rounded-2xl border border-default bg-card p-5">
        <label className="block font-bold" htmlFor="co-learning-code">{t("codeLabel")}</label>
        <input id="co-learning-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().slice(0, 6))}
          autoCapitalize="characters" autoComplete="off" maxLength={6} className="min-h-12 w-full rounded-xl border border-default px-3 text-2xl font-black tracking-[0.3em]" />
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={busy || code.length !== 6} className="min-h-11 rounded-xl bg-primary px-5 py-2 font-bold text-white disabled:opacity-50">{t("join")}</button>
      </form>
    </main>
  );
}

export function ParentCoLearningSession({ coLearningId }: { coLearningId: string }) {
  const t = useTranslations("learningExperience.coLearning");
  const router = useRouter();
  const [session, setSession] = React.useState<CoLearningSession | null>(null);
  const [confirmed, setConfirmed] = React.useState(false);
  const [coach, setCoach] = React.useState<CoachView | null>(null);
  const [debrief, setDebrief] = React.useState<Debrief | null>(null);
  const [error, setError] = React.useState("");
  const [selectedOption, setSelectedOption] = React.useState<CoachView["options"][number] | null>(null);
  const [kind, setKind] = React.useState<"tried_independently" | "needed_prompt" | "needed_demo" | "did_not_try" | "other">("tried_independently");
  const [exposed, setExposed] = React.useState<boolean | "unsure">("unsure");

  const refreshSession = React.useCallback(async () => {
    const result = await getCoLearningSession(coLearningId);
    if (result.ok) setSession(result.data);
    else setError(t("sessionUnavailable"));
  }, [coLearningId, t]);
  const refreshCoach = React.useCallback(async () => {
    const result = await getCoLearningCoach(coLearningId);
    if (result.ok) setCoach(result.data);
  }, [coLearningId]);

  React.useEffect(() => { void refreshSession(); }, [refreshSession]);
  React.useEffect(() => {
    if (!confirmed || session?.state !== "active") return;
    void refreshCoach();
    const timer = window.setInterval(() => { void refreshCoach(); }, 5000);
    return () => window.clearInterval(timer);
  }, [confirmed, refreshCoach, session?.state]);

  async function submitObservation() {
    if (!selectedOption) return;
    const result = await recordCoLearningObservation(coLearningId, {
      kind,
      helpGiven: [selectedOption],
      answerExposed: exposed,
    });
    if (result.ok) {
      setSelectedOption(null);
      await refreshCoach();
    } else setError(t("observationFailed"));
  }

  async function finish() {
    if (!session) return;
    const result = await endCoLearning(coLearningId, session.version);
    if (result.ok) {
      setDebrief(result.data);
      setSession({ ...session, state: "ended" });
    } else setError(t("finishFailed"));
  }

  React.useEffect(() => {
    if (session?.state !== "ended" || debrief) return;
    void getCoLearningDebrief(coLearningId).then((result) => { if (result.ok) setDebrief(result.data); });
  }, [coLearningId, debrief, session?.state]);

  if (!session) return <main className="mx-auto max-w-xl p-5"><p role="status">{error || t("loading")}</p></main>;
  if (["adult_disconnected", "expired", "revoked", "ended", "handed_back"].includes(session.state)) {
    const recoveryState = session.state === "handed_back" ? "ended" : session.state;
    return (
      <main className="mx-auto max-w-xl space-y-4 p-5">
        <h1 className="text-2xl font-black">{t(`states.${session.state === "handed_back" ? "ended" : session.state}`)}</h1>
        {session.state === "ended" && debrief ? <DebriefView debrief={debrief} /> : <p>{t(`recovery.${recoveryState}`)}</p>}
        <Link href="/parent/co-learning" className="inline-flex min-h-11 items-center rounded-xl border border-default px-4 font-bold">{t("backToJoin")}</Link>
      </main>
    );
  }

  if (!confirmed) {
    return (
      <main className="mx-auto max-w-xl space-y-4 p-5">
        <h1 className="text-2xl font-black">{t("confirmTitle", { name: session.learner.displayName, objective: session.objective.label })}</h1>
        {error ? <p role="alert">{error}</p> : null}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => { setConfirmed(true); void refreshCoach(); }} className="min-h-11 rounded-xl bg-primary px-4 font-bold text-white">{t("confirm")}</button>
          <button type="button" onClick={async () => {
            const result = await leaveCoLearning(coLearningId, "wrong_learner");
            if (result.ok) router.push("/parent/co-learning");
            else setError(t("sessionUnavailable"));
          }} className="min-h-11 rounded-xl border border-default px-4 font-bold">{t("notMyChild")}</button>
        </div>
      </main>
    );
  }

  const independentCheck = coach?.lessonState === "independent_check";
  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <h1 className="text-xl font-black">{session.objective.label}</h1>
      {error && <p role="alert">{error}</p>}
      {coach && <>
        <section className="rounded-2xl border border-default bg-card p-4">
          <h2 className="font-bold">{t("goal")}</h2><p>{coach.goalExplanation}</p>
          <h2 className="mt-3 font-bold">{t("currentStep")}</h2><p>{coach.currentStep.label}</p>
          {independentCheck ? <p className="mt-3 font-bold">{t("independentCheck")}</p> : coach.cue && (
            <div className="mt-3 rounded-xl bg-surface p-3">
              <h2 className="font-bold">{t("trySaying")}</h2><p>{coach.cue.text}</p>
              {coach.cue.answerBearing && <p className="mt-2 text-sm font-semibold">{t("answerBearing")}</p>}
            </div>
          )}
          <h2 className="mt-3 font-bold">{t("listenFor")}</h2>
          <ul className="list-disc pl-5">{coach.listenFor.map((item) => <li key={item}>{item}</li>)}</ul>
        </section>
        <section className="rounded-2xl border border-default bg-card p-4">
          <h2 className="font-bold">{t("options")}</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {coach.options.map((option) => option === "hand_back" ? (
              <button key={option} type="button" onClick={async () => {
                const result = await handBackCoLearning(coLearningId, session.version);
                if (result.ok) setSession(result.data); else setError(t("finishFailed"));
              }} className="min-h-11 rounded-xl border border-default px-3 font-bold">{t(`option.${option}`)}</button>
            ) : option === "request_support" ? (
              <Link key={option} href="/parent/messages" className="inline-flex min-h-11 items-center rounded-xl border border-default px-3 font-bold">{t(`option.${option}`)}</Link>
            ) : (
              <button key={option} type="button" onClick={() => setSelectedOption(option)} className="min-h-11 rounded-xl border border-default px-3 font-bold">{t(`option.${option}`)}</button>
            ))}
          </div>
        </section>
      </>}
      {selectedOption && <section className="rounded-2xl border border-primary/30 bg-card p-4">
        <h2 className="font-bold">{t("observationTitle")}</h2>
        <div className="my-2 flex flex-wrap gap-2">{(["tried_independently", "needed_prompt", "needed_demo", "did_not_try", "other"] as const).map((item) =>
          <button type="button" key={item} aria-pressed={kind === item} onClick={() => setKind(item)} className="min-h-11 rounded-xl border border-default px-3">{t(`observation.${item}`)}</button>)}</div>
        <p className="font-semibold">{t("didTheySeeAnswer")}</p>
        <div className="my-2 flex gap-2">{([true, false, "unsure"] as const).map((value) =>
          <button type="button" key={String(value)} aria-pressed={exposed === value} onClick={() => setExposed(value)} className="min-h-11 rounded-xl border border-default px-3">{t(`exposure.${String(value)}`)}</button>)}</div>
        <button type="button" onClick={() => void submitObservation()} className="min-h-11 rounded-xl bg-primary px-4 font-bold text-white">{t("saveObservation")}</button>
      </section>}
      <button type="button" onClick={() => void finish()} className="min-h-11 rounded-xl bg-primary px-4 font-bold text-white">{t("finish")}</button>
    </main>
  );
}

function DebriefView({ debrief }: { debrief: Debrief }) {
  const t = useTranslations("learningExperience.coLearning");
  return <section className="space-y-3 rounded-2xl border border-default bg-card p-4">
    <h2 className="font-bold">{t("debrief.title")}</h2>
    <p>{t("debrief.demonstrated")}: {debrief.demonstrated.join(", ") || "—"}</p>
    <p>{t("debrief.neededSupport")}: {debrief.neededSupport.join(", ") || "—"}</p>
    {debrief.offscreenFollowUp && <p>{t("debrief.followUp", { text: debrief.offscreenFollowUp.text })}</p>}
    {debrief.nextCheck && <p>{t("debrief.nextCheck", { label: debrief.nextCheck.label })}</p>}
    {debrief.exposure !== "none" && <p className="font-semibold">{t("debrief.freshQuestion")}</p>}
  </section>;
}
