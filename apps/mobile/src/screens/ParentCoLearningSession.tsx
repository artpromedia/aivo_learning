import * as React from "react";
import { coLearningActionKey } from "@/i18n/enum-message-keys";
import { View } from "react-native";
import { Text } from "../components/ApprovedType";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";
import { MobileButton, MobileCard } from "@mobile/components/mobile-foundation";
import {
  ListGroup,
  ListGroupRow,
  ParentPage,
  ParentResultPanel,
  StatusPill,
} from "@mobile/components/mobile-parent";
import {
  endCoLearning,
  getCoLearningCoach,
  getCoLearningDebrief,
  getCoLearningSession,
  heartbeatCoLearning,
  leaveCoLearning,
  recordCoLearningObservation,
  sendCoLearningAction,
} from "@mobile/lib/learning-experience/api";
import { useLearningExperienceAvailability } from "@mobile/lib/learning-experience/capabilities";
import type { CoLearningSession, CoachView, Debrief } from "@mobile/lib/learning-experience/types";

/** A joined co-learning session: confirm the learner, then coach (web /parent/co-learning/[coLearningId]). */
export function ParentCoLearningSession() {
  const { intent } = useApp();
  const id = intent?.params.coLearningId ?? "";
  const featureAvailable = useLearningExperienceAvailability("coLearning");
  // A guardian confirms a specific session. Discard its cues, notes and pending reads on navigation.
  return <SessionContent key={JSON.stringify([id, featureAvailable])} id={id} featureAvailable={featureAvailable} />;
}

function SessionContent({ id, featureAvailable }: { id: string; featureAvailable: boolean }) {
  const t = useTranslations("learningExperience");
  const { navigate } = useApp();
  const { list: linkedLearners, loading: linkedLearnersLoading } = useGuardianLearners();
  const request = React.useRef(0);
  const [session, setSession] = React.useState<CoLearningSession | null>(null);
  const [coach, setCoach] = React.useState<CoachView | null>(null);
  const [confirmedLearner, setConfirmedLearner] = React.useState<string | null>(null);
  const [observation, setObservation] = React.useState("");
  const [exposure, setExposure] = React.useState<boolean | "unsure">("unsure");
  const [debrief, setDebrief] = React.useState<Debrief | null>(null);
  const [message, setMessage] = React.useState("");
  const [runtimeAvailable, setRuntimeAvailable] = React.useState(true);
  const [loadIssue, setLoadIssue] = React.useState<"error" | "permission" | null>(null);
  const linkedLearner = session ? linkedLearners.find((learner) => learner.id === session.learnerId) : undefined;
  const confirmed = !!linkedLearner && confirmedLearner === linkedLearner.id;
  const learnerName = linkedLearner
    ? [linkedLearner.firstName, linkedLearner.lastName].filter(Boolean).join(" ")
    : "";
  const load = React.useCallback(async () => {
    if (!id || !featureAvailable || !runtimeAvailable) return;
    const current = ++request.current;
    const s = await getCoLearningSession(id);
    if (current !== request.current) return;
    if (!s.ok) {
      if (s.kind === "unavailable") setRuntimeAvailable(false);
      else if (s.kind === "forbidden" || s.kind === "expired") {
        setLoadIssue("permission");
        setCoach(null);
        setConfirmedLearner(null);
        setMessage(t("coLearning.sessionUnavailable"));
      } else setLoadIssue("error");
      return;
    }
    if (!("learnerId" in s.data) || s.data.sessionId !== id) {
      setCoach(null);
      setSession(null);
      setLoadIssue("error");
      return;
    }
    setLoadIssue(null);
    setSession(s.data);
    if (confirmed && confirmedLearner === s.data.learnerId && s.data.status === "active") {
      const c = await getCoLearningCoach(id);
      if (current !== request.current) return;
      if (c.ok) {
        const next = c.data;
        if (next.sessionId !== id || next.status !== "active") setCoach(null);
        else setCoach((prior) => !prior || next.version >= prior.version ? next : prior);
      } else if (c.kind === "unavailable") setRuntimeAvailable(false);
      else if (!c.ok && (c.kind === "forbidden" || c.kind === "expired")) {
        setLoadIssue("permission");
        setCoach(null);
        setConfirmedLearner(null);
        setMessage(t("coLearning.sessionUnavailable"));
      } else if (!c.ok) {
        setLoadIssue("error");
        setMessage(t("coLearning.sessionUnavailable"));
      }
    } else setCoach(null);
  }, [id, confirmed, confirmedLearner, featureAvailable, runtimeAvailable, t]);
  React.useEffect(() => {
    void load();
    return () => { request.current += 1; };
  }, [load]);
  React.useEffect(() => {
    if (!confirmed || !session || ["ended", "expired", "cancelled"].includes(session.status)) return;
    const handle = setInterval(() => void load(), 5000);
    return () => clearInterval(handle);
  }, [load, confirmed, session?.status]);
  React.useEffect(() => {
    if (!featureAvailable || !runtimeAvailable || !confirmed || session?.status !== "ended" ||
        !session.debriefAvailable || debrief || loadIssue) return;
    let active = true;
    void getCoLearningDebrief(id).then((result) => {
      if (!active) return;
      if (result.ok && result.data.sessionId === id) {
        setDebrief(result.data);
        setMessage("");
      } else if (!result.ok && (result.kind === "forbidden" || result.kind === "expired")) {
        setLoadIssue("permission");
      } else {
        setLoadIssue("error");
        setMessage(t("coLearning.sessionUnavailable"));
      }
    });
    return () => { active = false; };
  }, [id, confirmed, session?.status, session?.debriefAvailable, debrief, loadIssue, featureAvailable, runtimeAvailable, t]);
  const confirm = () => { if (linkedLearner) setConfirmedLearner(linkedLearner.id); };
  React.useEffect(() => {
    if (!featureAvailable || !runtimeAvailable || !confirmed || session?.status !== "active") return;
    const handle = setInterval(() => void heartbeatCoLearning(id).then((r) => {
      if (!r.ok && r.kind === "unavailable") setRuntimeAvailable(false);
      else if (!r.ok && (r.kind === "forbidden" || r.kind === "expired")) {
        setCoach(null);
        setConfirmedLearner(null);
        setMessage(t("coLearning.sessionUnavailable"));
      }
    }), 30_000);
    return () => clearInterval(handle);
  }, [confirmed, id, session?.status, featureAvailable, runtimeAvailable, t]);
  const saveObservation = async () => { if (!observation) return; const result = await recordCoLearningObservation(id, { kind: observation, answerExposed: exposure, stepId: coach?.currentStep?.stepId }); setMessage(result.ok ? "" : t("coLearning.observationFailed")); };
  const finish = async () => {
    const result = await endCoLearning(id);
    if (result.ok && result.data.sessionId === id) {
      request.current += 1;
      setSession((prev) => prev && { ...prev, status: "ended", debriefAvailable: true });
      setCoach(null);
      setDebrief(result.data);
      setMessage("");
    } else if (!result.ok && result.kind === "unavailable") setRuntimeAvailable(false);
    else if (!result.ok && result.error === "debrief_unavailable") await load();
    else setMessage(t("coLearning.finishFailed"));
  };
  if (!featureAvailable) {
    return <ParentPage title={t("coLearning.joinTitle")}><ParentResultPanel kind="unavailable" title={t("coLearning.sessionUnavailable")} /></ParentPage>;
  }
  if (!runtimeAvailable) {
    return (
      <ParentPage title={t("coLearning.joinTitle")}>
        <ParentResultPanel
          kind="unavailable"
          title={t("coLearning.sessionUnavailable")}
          onRetry={() => setRuntimeAvailable(true)}
        />
      </ParentPage>
    );
  }
  if (!session) {
    const kind = loadIssue ?? (id ? "loading" : "error");
    return (
      <ParentPage title={t("coLearning.loading")}>
        <ParentResultPanel
          kind={kind}
          title={message || (kind === "loading" ? t("coLearning.loading") : t("coLearning.sessionUnavailable"))}
          onRetry={kind === "error" ? () => void load() : undefined}
        />
      </ParentPage>
    );
  }
  if (loadIssue === "permission") {
    return (
      <ParentPage title={t("coLearning.joinTitle")}>
        <ParentResultPanel kind="permission" title={t("coLearning.sessionUnavailable")} />
      </ParentPage>
    );
  }
  if (loadIssue === "error" && session.status === "ended") {
    return (
      <ParentPage title={t("coLearning.joinTitle")}>
        <ParentResultPanel kind="error" title={t("coLearning.sessionUnavailable")} onRetry={() => void load()} />
      </ParentPage>
    );
  }
  if (!confirmed) {
    return (
      <ParentPage title={t("coLearning.confirm")}>
        {linkedLearner ? (
          <Text>{t("coLearning.confirmDescription", { learnerName })}</Text>
        ) : (
          <ParentResultPanel
            kind={linkedLearnersLoading ? "loading" : "permission"}
            title={linkedLearnersLoading ? t("coLearning.loading") : t("coLearning.errors.notLinked")}
          />
        )}
        {linkedLearner ? (
          <ListGroup>
            {session.lesson?.title ? <ListGroupRow title={`${t("coLearning.lessonTitleLabel")}: ${session.lesson.title}`} /> : null}
            {session.lesson?.subject ? <ListGroupRow title={`${t("coLearning.lessonSubjectLabel")}: ${session.lesson.subject}`} /> : null}
            {session.lesson?.goal.objective ? <ListGroupRow title={`${t("coLearning.lessonObjectiveLabel")}: ${session.lesson.goal.objective}`} /> : null}
            {session.lesson?.goal.whyItMatters ? <ListGroupRow title={`${t("coLearning.lessonWhyItMattersLabel")}: ${session.lesson.goal.whyItMatters}`} /> : null}
          </ListGroup>
        ) : null}
        {linkedLearner ? <MobileButton label={t("coLearning.confirm")} onPress={confirm} /> : null}
        {!linkedLearnersLoading ? (
          <MobileButton
            label={t("coLearning.notMyChild")}
            variant="outline"
            onPress={() => void leaveCoLearning(id, "wrong_learner").then((r) => r.ok ? navigate("parent-co-learning") : setMessage(t("coLearning.sessionUnavailable")))}
          />
        ) : null}
      </ParentPage>
    );
  }
  return (
    <ParentPage title={t("coLearning.joinTitle")}>
      <MobileCard>
        {session.status === "active" ? (
          <View style={{ gap: 12 }}>
            <ListGroup>
              <ListGroupRow title={t("coLearning.goal")} meta={coach?.goal.objective} />
              <ListGroupRow title={t("coLearning.currentStep")} meta={coach?.currentStep?.prompt} />
              {coach?.lookFor ? <ListGroupRow title={t("coLearning.listenFor")} meta={coach.lookFor.text} /> : null}
            </ListGroup>
            {coach?.answerBearingWithheld ? (
              <ParentResultPanel kind="unavailable" title={t("coLearning.answersWithheld")} />
            ) : coach?.cue ? (
              <View>
                <Text>{t("coLearning.trySaying")}</Text>
                {coach.cue.answerBearing ? <Text>{t("coLearning.answerBearing")}</Text> : null}
                <Text>{coach.cue.text}</Text>
              </View>
            ) : null}
            {coach?.options.filter((option) => option.available).map((option) => (
              <MobileButton
                key={option.action}
                label={t(`coLearning.option.${coLearningActionKey(option.action)}`)}
                onPress={() => void sendCoLearningAction(id, option.action, coach.version, coach.currentStep?.stepId).then((r) => {
                  if (r.ok) void load();
                  else if (r.kind === "unavailable") setRuntimeAvailable(false);
                  else if (r.kind === "conflict") void load();
                  else setMessage(t("coLearning.sessionUnavailable"));
                })}
              />
            ))}
            <Text>{t("coLearning.observationTitle")}</Text>
            {(["tried_independently", "needed_prompt", "needed_demo", "did_not_try", "other"] as const).map((kind) => (
              <MobileButton
                key={kind}
                label={t(`coLearning.observation.${kind}`)}
                variant={observation === kind ? "primary" : "outline"}
                onPress={() => setObservation(kind)}
              />
            ))}
            <Text>{t("coLearning.didTheySeeAnswer")}</Text>
            {(["true", "false", "unsure"] as const).map((value) => (
              <MobileButton
                key={value}
                label={t(`coLearning.exposure.${value}`)}
                variant={exposure === (value === "unsure" ? "unsure" : value === "true") ? "primary" : "outline"}
                onPress={() => setExposure(value === "unsure" ? "unsure" : value === "true")}
              />
            ))}
            <MobileButton label={t("coLearning.saveObservation")} onPress={() => void saveObservation()} />
            <MobileButton label={t("coLearning.finish")} onPress={() => void finish()} />
          </View>
        ) : (
          <StatusPill
            label={t(session.status === "ended" ? "coLearning.states.ended" : session.status === "expired" ? "coLearning.states.expired" : "coLearning.sessionUnavailable")}
            tone={session.status === "ended" ? "neutral" : "warn"}
          />
        )}
        {message ? <Text accessibilityRole="alert">{message}</Text> : null}
        {session.status === "ended" && session.debriefAvailable && debrief ? (
          <View style={{ gap: 8 }}>
            <Text>{t("coLearning.debrief.title")}</Text>
            <Text>{t("coLearning.debrief.demonstrated")}: {debrief.demonstrated.map((item) => item.stepId).join(", ")}</Text>
            <Text>{t("coLearning.debrief.neededSupport")}: {debrief.neededSupport.map((item) => `${item.stepId} (${item.effect})`).join(", ")}</Text>
            {debrief.adultObservations.length > 0 ? (
              <Text>{t("coLearning.observationTitle")}: {debrief.adultObservations.map(({ observation }) => {
                if (observation === "demonstrated") return t("coLearning.observation.tried_independently");
                if (observation === "partial") return t("coLearning.observation.needed_prompt");
                if (observation === "not_yet") return t("coLearning.observation.did_not_try");
                return t("coLearning.observation.other");
              }).join(", ")}</Text>
            ) : null}
            {debrief.followUp ? <Text>{t("coLearning.debrief.followUp", { text: debrief.followUp.title })}</Text> : null}
            <Text>{t("coLearning.debrief.nextCheck", { label: debrief.nextCheck.note })}</Text>
            <Text>{t("coLearning.observationNotValidated")}</Text>
          </View>
        ) : null}
      </MobileCard>
    </ParentPage>
  );
}
