import * as React from "react";
import { View } from "react-native";
import { Text } from "../ApprovedType";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { getLearnerClassroomSession, joinLearnerClassroom } from "@mobile/lib/learning-experience/api";
import { useLearningExperienceAvailability } from "@mobile/lib/learning-experience/capabilities";
import { Button, lxStyles as styles } from "@mobile/components/learning-experience/ui";
import { resolveDeepRoute } from "@mobile/routeParity";
import { stopSpeaking } from "@mobile/speak";

type ActiveClassroomBannerSession = {
  sessionId: string;
  effectiveState: string;
  classroomName?: string;
  lessonEntry?: {
    action: "prepare_lesson";
    path: string;
    body: { assignmentId: string; assignmentVersion: number; tutorSlug?: string };
  } | null;
};

/** Live-class state banner + interactive join action on the learner Today surface. */
export function ClassroomLearnerBanner() {
  const t = useTranslations("learningExperience");
  const { navigate, role } = useApp();
  const classroomAvailable = useLearningExperienceAvailability("classroom");
  const [liveSession, setLiveSession] = React.useState<ActiveClassroomBannerSession | null>(null);
  const [stateNotice, setStateNotice] = React.useState<string | null>(null);
  const [joining, setJoining] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!classroomAvailable) {
      setLiveSession(null);
      setStateNotice(null);
      return;
    }
    let active = true;
    void getLearnerClassroomSession().then((r) => {
      if (!active) return;
      if (!r.ok || !r.data.active) {
        setLiveSession(null);
        setStateNotice(null);
        return;
      }
      setStateNotice(r.data.state !== "working" ? r.data.state : null);
      setLiveSession(
        r.data.session
          ? {
              sessionId: r.data.session.sessionId,
              effectiveState: r.data.session.effectiveState,
              classroomName: r.data.session.classroomName,
              lessonEntry: r.data.session.lessonEntry ?? null,
            }
          : null,
      );
    });
    return () => {
      active = false;
    };
  }, [classroomAvailable]);

  const onJoin = async () => {
    if (!liveSession || joining) return;
    setJoining(true);
    setError(null);
    const result = await joinLearnerClassroom(liveSession.sessionId);
    setJoining(false);
    if (!result.ok) {
      if (result.kind === "unavailable" || result.kind === "forbidden" || ["feature_disabled", "session_not_found", "classroom_not_found"].includes(result.error ?? "")) {
        setLiveSession(null);
        setStateNotice(null);
        setError(t("classroom.unavailable"));
      } else {
        setError(t("classroom.commandFailed"));
      }
      return;
    }
    // A successful join that names another session is not this class's
    // session: refuse to enter it, as a failed command.
    if (result.data.sessionId !== liveSession.sessionId) {
      setError(t("classroom.commandFailed"));
      return;
    }
    const lessonEntry = result.data.lessonEntry ?? liveSession.lessonEntry;
    if (!lessonEntry) {
      setError(t("classroom.commandFailed"));
      return;
    }
    const tutorSlug = lessonEntry.body.tutorSlug || "nova";
    const query: Record<string, string> = {
      mode: "homework",
      assignmentId: lessonEntry.body.assignmentId,
      assignmentVersion: String(lessonEntry.body.assignmentVersion),
    };
    const resolved = resolveDeepRoute(role, ["learner", "stage", tutorSlug], {
      source: "internal_link",
      query,
    });
    if (!resolved || resolved.status !== "match") {
      setError(t("classroom.commandFailed"));
      return;
    }
    stopSpeaking();
    navigate(resolved.intent.screen, {
      intent: resolved.intent,
      stageTutor: resolved.intent.params.tutorId,
    });
  };

  if (!liveSession && !stateNotice && !error) return null;

  return (
    <View style={{ gap: 8 }}>
      {stateNotice ? (
        <View accessibilityLabel={t(`classroom.effectiveStateValues.${stateNotice}`)} style={styles.notice}>
          <Text style={styles.body}>{t(`classroom.effectiveStateValues.${stateNotice}`)}</Text>
        </View>
      ) : null}
      {liveSession ? (
        <View accessibilityLabel={t("classroom.classLiveTitle")} style={styles.card}>
          <Text style={styles.heading}>{t("classroom.classLiveTitle")}</Text>
          {liveSession.classroomName ? <Text style={styles.body}>{liveSession.classroomName}</Text> : null}
          <Button
            primary
            disabled={joining}
            label={joining ? t("classroom.loading") : t("classroom.joinClass")}
            onPress={() => void onJoin()}
          />
        </View>
      ) : null}
      {error ? (
        <View accessibilityRole="alert" style={styles.notice}>
          <Text style={styles.body}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

