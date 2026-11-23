import * as React from "react";
import { View } from "react-native";
import { Text } from "../ApprovedType";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CO_LEARNING_INVITE_POLICY } from "@aivo/aivo-intelligence-contracts";
import { LEARNING_EXPERIENCE_HANDOFF_KEY, useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import {
  acceptCoLearningOffer,
  createCoLearningInvitation,
  declineCoLearningOffer,
  getLearnerCoLearningStatus,
  rotateCoLearningInviteCode,
} from "@mobile/lib/learning-experience/api";
import { useLearningExperienceAvailability } from "@mobile/lib/learning-experience/capabilities";
import { Button, Heading, Notice, lxStyles as styles } from "@mobile/components/learning-experience/ui";

/**
 * Learner-side co-learning panel, rendered inside the tutor stage
 * (TutorStage, web LessonShellClient → CoLearningLearnerPanel). Lets the
 * learner ask a grown-up to join and accept/decline an adult's offer.
 *
 * Route context: an adult's offer arrives as ?coLearningSessionId on the stage
 * route — declared on the "stage/[tutorId]" parity row and in TutorStage's
 * destination contract, consumed here (one hop from TutorStage).
 */
export function CoLearningLearnerPanel({ sessionId }: { sessionId: string }) {
  const { logout, intent } = useApp();
  const t = useTranslations("learningExperience");
  const coLearningAvailable = useLearningExperienceAvailability("coLearning");
  const [runtimeAvailable, setRuntimeAvailable] = React.useState(true);
  const offerSessionId = intent?.query.coLearningSessionId;
  const [invitation, setInvitation] = React.useState<{ invitationId: string; coLearningId: string; sessionId: string; code: string; expiresAt: string; status: string; nextActions: string[] } | null>(null);
  const [shownCode, setShownCode] = React.useState("");
  const invitationSessionId = invitation?.sessionId;
  const [seconds, setSeconds] = React.useState(0);
  const [learnerState, setLearnerState] = React.useState<import("@aivo/aivo-intelligence-contracts").CoLearningLearnerView | null>(null);
  const [message] = React.useState("");
  const create = async () => { const result = await createCoLearningInvitation(sessionId); if (result.ok) { setInvitation(result.data); setShownCode(result.data.code); setLearnerState({ contract: "co-learning/v1", sessionId: result.data.sessionId, status: result.data.status as import("@aivo/aivo-intelligence-contracts").CoLearningStatus, version: 1, mode: "paired_device", adultPresent: false, adultDisplayName: null, invite: { code: result.data.code, expiresAt: result.data.expiresAt }, nextActions: result.data.nextActions as import("@aivo/aivo-intelligence-contracts").CoLearningLearnerView["nextActions"] }); setSeconds(Math.max(0, Math.floor((Date.parse(result.data.expiresAt) - Date.now()) / 1000))); } else if (result.kind === "unavailable") setRuntimeAvailable(false); };
  React.useEffect(() => {
    const poll = () => { if (coLearningAvailable && runtimeAvailable && invitationSessionId) void getLearnerCoLearningStatus(invitationSessionId).then((r) => { if (r.ok && "nextActions" in r.data) setLearnerState(r.data); else if (!r.ok && r.kind === "unavailable") setRuntimeAvailable(false); }); };
    if (!invitationSessionId) return;
    poll();
    const handle = setInterval(poll, 5000);
    return () => clearInterval(handle);
  }, [invitationSessionId, coLearningAvailable, runtimeAvailable]);
  React.useEffect(() => {
    if (!coLearningAvailable || !runtimeAvailable || typeof offerSessionId !== "string") return;
    const poll = () => void getLearnerCoLearningStatus(offerSessionId).then((r) => {
      if (r.ok && "nextActions" in r.data) setLearnerState(r.data);
      else if (!r.ok && r.kind === "unavailable") setRuntimeAvailable(false);
    });
    poll();
    const handle = setInterval(poll, 5000);
    return () => clearInterval(handle);
  }, [offerSessionId, coLearningAvailable, runtimeAvailable]);
  React.useEffect(() => { if (!invitation) return; const handle = setInterval(() => setSeconds(Math.max(0, Math.floor((Date.parse(invitation.expiresAt) - Date.now()) / 1000))), 1000); return () => clearInterval(handle); }, [invitation]);
  if (!coLearningAvailable || !runtimeAvailable) return null;
  const hasAdultAction = learnerState?.nextActions.some((action) => action === "accept_adult" || action === "keep_going_with_tutor");
  const isIdle = !invitation && !learnerState?.adultPresent && !hasAdultAction && !message;
  if (isIdle) return <Button label={t("coLearning.learner.ask")} onPress={() => void create()} />;
  return <View style={styles.card}><Heading>{t("coLearning.learner.title")}</Heading>{learnerState?.adultPresent ? <Notice>{t("coLearning.learner.adultHelping")}</Notice> : null}{learnerState?.nextActions.includes("accept_adult") ? <View><Notice>{t("coLearning.learnerOffer")}</Notice><Button label={t("coLearning.learnerAccept")} onPress={() => void acceptCoLearningOffer(learnerState.sessionId).then((r) => { if (r.ok) setLearnerState(r.data); else if (r.kind === "unavailable") setRuntimeAvailable(false); })} /><Button label={t("coLearning.learnerDecline")} onPress={() => void declineCoLearningOffer(learnerState.sessionId).then((r) => { if (r.ok) setLearnerState(r.data); else if (r.kind === "unavailable") setRuntimeAvailable(false); })} /></View> : null}<Button label={t("coLearning.learner.ask")} onPress={() => void create()} />{invitation && learnerState?.sessionId === invitation.sessionId && learnerState.status === "invited" ? <View><Text accessibilityLabel={t("coLearning.learnerCodeLabel", { codeLength: CO_LEARNING_INVITE_POLICY.codeLength })} style={styles.title}>{shownCode}</Text><Text style={styles.body}>{t("coLearning.learner.expiresIn", { seconds })}</Text><Button label={t("coLearning.learnerShowAgain")} onPress={() => void rotateCoLearningInviteCode(invitation.sessionId).then((r) => { if (r.ok) { setLearnerState(r.data); setShownCode(r.data.invite?.code ?? ""); } else if (r.kind === "unavailable") setRuntimeAvailable(false); })} /><Button label={t("coLearning.learner.handoff")} onPress={() => void AsyncStorage.setItem(LEARNING_EXPERIENCE_HANDOFF_KEY, JSON.stringify({ segments: ["parent", "co-learning"], query: { code: shownCode }, fragment: null, source: "internal_link", receivedAt: new Date().toISOString() })).then(logout)} /></View> : null}{learnerState?.nextActions.includes("keep_going_with_tutor") ? <Notice>{t("coLearning.learner.keepGoing")}</Notice> : null}{message ? <Text style={styles.body}>{message}</Text> : null}</View>;
}
