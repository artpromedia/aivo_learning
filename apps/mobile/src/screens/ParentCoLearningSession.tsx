import * as React from "react";
import { Text, View } from "react-native";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";
import {
  endCoLearning,
  getCoLearningCoach,
  getCoLearningSession,
  heartbeatCoLearning,
  leaveCoLearning,
  recordCoLearningObservation,
  sendCoLearningAction,
} from "@mobile/lib/learning-experience/api";
import { useLearningExperienceAvailability } from "@mobile/lib/learning-experience/capabilities";
import type { CoLearningSession, CoachView, Debrief } from "@mobile/lib/learning-experience/types";
import { Button, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/learning-experience/ui";

/** A joined co-learning session: confirm the learner, then coach (web /parent/co-learning/[coLearningId]). */
export function ParentCoLearningSession() {
  const t = useTranslations("learningExperience");
  const { intent, navigate } = useApp();
  const { list: linkedLearners, loading: linkedLearnersLoading } = useGuardianLearners();
  const featureAvailable = useLearningExperienceAvailability("coLearning");
  const id = intent?.params.coLearningId ?? "";
  const [session, setSession] = React.useState<CoLearningSession | null>(null);
  const [coach, setCoach] = React.useState<CoachView | null>(null);
  const [confirmed, setConfirmed] = React.useState(false);
  const [observation, setObservation] = React.useState("");
  const [exposure, setExposure] = React.useState<boolean | "unsure">("unsure");
  const [debrief, setDebrief] = React.useState<Debrief | null>(null);
  const [message, setMessage] = React.useState("");
  const [runtimeAvailable, setRuntimeAvailable] = React.useState(true);
  const linkedLearner = session ? linkedLearners.find((learner) => learner.id === session.learnerId) : undefined;
  const learnerName = linkedLearner
    ? [linkedLearner.firstName, linkedLearner.lastName].filter(Boolean).join(" ")
    : "";
  const load = React.useCallback(async () => {
    if (!id || !featureAvailable || !runtimeAvailable) return;
    const s = await getCoLearningSession(id);
    if (!s.ok) {
      if (s.kind === "unavailable") setRuntimeAvailable(false);
      else if (s.kind === "forbidden" || s.kind === "expired") {
        setCoach(null);
        setConfirmed(false);
        setMessage(t("coLearning.sessionUnavailable"));
      }
      return;
    }
    if (!("learnerId" in s.data)) return;
    setSession(s.data);
    if (confirmed && s.data.status === "active") {
      const c = await getCoLearningCoach(id);
      if (c.ok && (!coach || c.data.version >= coach.version)) setCoach(c.data);
      else if (!c.ok && c.kind === "unavailable") setRuntimeAvailable(false);
      else if (!c.ok && (c.kind === "forbidden" || c.kind === "expired")) {
        setCoach(null);
        setConfirmed(false);
        setMessage(t("coLearning.sessionUnavailable"));
      }
    } else setCoach(null);
  }, [id, confirmed, coach, featureAvailable, runtimeAvailable, t]);
  React.useEffect(() => { void load(); if (!confirmed) return; const handle = setInterval(() => void load(), 5000); return () => clearInterval(handle); }, [load, confirmed]);
  const confirm = () => setConfirmed(true);
  React.useEffect(() => {
    if (!confirmed || session?.status !== "active") return;
    const handle = setInterval(() => void heartbeatCoLearning(id).then((r) => {
      if (!r.ok && r.kind === "unavailable") setRuntimeAvailable(false);
      else if (!r.ok && (r.kind === "forbidden" || r.kind === "expired")) {
        setCoach(null);
        setConfirmed(false);
        setMessage(t("coLearning.sessionUnavailable"));
      }
    }), 30_000);
    return () => clearInterval(handle);
  }, [confirmed, id, session?.status, t]);
  const saveObservation = async () => { if (!observation) return; const result = await recordCoLearningObservation(id, { kind: observation, answerExposed: exposure, stepId: coach?.currentStep?.stepId }); setMessage(result.ok ? "" : t("coLearning.observationFailed")); };
  const finish = async () => { const result = await endCoLearning(id); if (result.ok) setDebrief(result.data); else if (result.kind === "unavailable") setRuntimeAvailable(false); else setMessage(t("coLearning.finishFailed")); };
  if (!featureAvailable || !runtimeAvailable) return <Page title={t("coLearning.joinTitle")}><Notice>{t("coLearning.sessionUnavailable")}</Notice></Page>;
  if (!session) return <Page title={t("coLearning.loading")}><Notice>{message || t("coLearning.loading")}</Notice></Page>;
  if (!confirmed) return <Page title={t("coLearning.confirm")}>
    {linkedLearner
      ? <Text style={styles.body}>{t("coLearning.confirmDescription", { learnerName })}</Text>
      : <Notice>{linkedLearnersLoading ? t("coLearning.loading") : t("coLearning.errors.notLinked")}</Notice>}
    {linkedLearner && session.lesson?.title ? <Text style={styles.body}>{t("coLearning.lessonTitleLabel")}: {session.lesson.title}</Text> : null}
    {linkedLearner && session.lesson?.subject ? <Text style={styles.body}>{t("coLearning.lessonSubjectLabel")}: {session.lesson.subject}</Text> : null}
    {linkedLearner && session.lesson?.goal.objective ? <Text style={styles.body}>{t("coLearning.lessonObjectiveLabel")}: {session.lesson.goal.objective}</Text> : null}
    {linkedLearner && session.lesson?.goal.whyItMatters ? <Text style={styles.body}>{t("coLearning.lessonWhyItMattersLabel")}: {session.lesson.goal.whyItMatters}</Text> : null}
    {linkedLearner ? <Button label={t("coLearning.confirm")} onPress={confirm} primary /> : null}
    {!linkedLearnersLoading ? <Button label={t("coLearning.notMyChild")} onPress={() => void leaveCoLearning(id, "wrong_learner").then((r) => r.ok ? navigate("parent-co-learning") : setMessage(t("coLearning.sessionUnavailable")))} /> : null}
  </Page>;
  return <Page title={t("coLearning.joinTitle")}>
    <View style={styles.card}>
      {session.status === "active" ? <>
        <Heading>{t("coLearning.goal")}</Heading>
        <Text style={styles.body}>{coach?.goal.objective}</Text>
        <Heading>{t("coLearning.currentStep")}</Heading>
        <Text style={styles.body}>{coach?.currentStep?.prompt}</Text>
        {coach?.answerBearingWithheld
          ? <Notice>{t("coLearning.answersWithheld")}</Notice>
          : coach?.cue ? <View>
            <Heading>{t("coLearning.trySaying")}</Heading>
            {coach.cue.answerBearing ? <Text style={styles.body}>{t("coLearning.answerBearing")}</Text> : null}
            <Text style={styles.body}>{coach.cue.text}</Text>
          </View> : null}
        <Heading>{t("coLearning.listenFor")}</Heading>
        {coach?.lookFor ? <Text style={styles.body}>{coach.lookFor.text}</Text> : null}
        {coach?.options.filter((option) => option.available).map((option) => (
          <Button
            key={option.action}
            label={t(`coLearning.option.${option.action === "request_human_support" ? "request_support" : option.action}`)}
            onPress={() => void sendCoLearningAction(id, option.action, coach.version, coach.currentStep?.stepId).then((r) => {
              if (r.ok) void load();
              else if (r.kind === "unavailable") setRuntimeAvailable(false);
              else if (r.kind === "conflict") void load();
              else setMessage(t("coLearning.sessionUnavailable"));
            })}
          />
        ))}
        <Heading>{t("coLearning.observationTitle")}</Heading>
        {(["tried_independently", "needed_prompt", "needed_demo", "did_not_try", "other"] as const).map((kind) => (
          <Button key={kind} label={t(`coLearning.observation.${kind}`)} onPress={() => setObservation(kind)} />
        ))}
        <Text style={styles.body}>{t("coLearning.didTheySeeAnswer")}</Text>
        {(["true", "false", "unsure"] as const).map((value) => (
          <Button key={value} label={t(`coLearning.exposure.${value}`)} onPress={() => setExposure(value === "unsure" ? "unsure" : value === "true")} />
        ))}
        <Button label={t("coLearning.saveObservation")} onPress={() => void saveObservation()} />
        <Button label={t("coLearning.finish")} onPress={() => void finish()} primary />
      </> : <Notice>{t(session.status === "ended" ? "coLearning.states.ended" : session.status === "expired" ? "coLearning.states.expired" : "coLearning.sessionUnavailable")}</Notice>}
      {message ? <Notice>{message}</Notice> : null}
      {debrief ? <View>
        <Heading>{t("coLearning.debrief.title")}</Heading>
        <Text style={styles.body}>{t("coLearning.debrief.demonstrated")}: {debrief.demonstrated.map((item) => item.stepId).join(", ")}</Text>
        <Text style={styles.body}>{t("coLearning.debrief.neededSupport")}: {debrief.neededSupport.map((item) => `${item.stepId} (${item.effect})`).join(", ")}</Text>
        {debrief.followUp ? <Text style={styles.body}>{t("coLearning.debrief.followUp", { text: debrief.followUp.title })}</Text> : null}
        <Text style={styles.body}>{t("coLearning.debrief.nextCheck", { label: debrief.nextCheck.note })}</Text>
        <Notice>{t("coLearning.observationNotValidated")}</Notice>
      </View> : null}
    </View>
  </Page>;
}
