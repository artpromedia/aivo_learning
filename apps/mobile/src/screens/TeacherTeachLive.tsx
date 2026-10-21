import * as React from "react";
import { Text, View } from "react-native";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { getClassroomGroupsForClass, getClassroomLive, sendClassroomCommand } from "@mobile/lib/learning-experience/api";
import type { ClassroomLive } from "@mobile/lib/learning-experience/types";
import type { ClassroomCommandResponse, ClassroomGroup } from "@/lib/api/learning-experience/classroom";
import { Button, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/learning-experience/ui";

/** Live class board and class commands (web /teacher/teach/[sessionId]). */
export function TeacherTeachLive() {
  const t = useTranslations("learningExperience");
  const { intent } = useApp();
  const sessionId = intent?.params.sessionId ?? "";
  const [live, setLive] = React.useState<ClassroomLive | null>(null);
  const [groups, setGroups] = React.useState<ClassroomGroup[]>([]);
  const [message, setMessage] = React.useState("");
  const [helpCount, setHelpCount] = React.useState(0);
  const lastAppliedSeq = React.useRef(-1);
  React.useEffect(() => { if (!sessionId) return; lastAppliedSeq.current = -1; const poll = () => void getClassroomLive(sessionId).then((r) => { if (!r.ok || r.data.sessionId !== sessionId || r.data.seq < lastAppliedSeq.current) return; lastAppliedSeq.current = r.data.seq; setLive((old) => { if (old) setHelpCount(Math.max(0, r.data.learners.filter((x) => x.signals.some((signal) => signal.kind === "help_requested")).length - old.learners.filter((x) => x.signals.some((signal) => signal.kind === "help_requested")).length)); return r.data; }); }); poll(); const handle = setInterval(poll, 10_000); return () => clearInterval(handle); }, [sessionId]);
  React.useEffect(() => { if (!live?.classroomId) return; void getClassroomGroupsForClass(live.classroomId).then((r) => r.ok && setGroups(r.data.groups.filter((group) => group.status === "active"))); }, [live?.classroomId]);
  const command = async (
    type: Parameters<typeof sendClassroomCommand>[1]["type"],
    targets?: { groupId?: string; learnerIds?: string[] },
  ) => {
    if (!live) return;
    const result = await sendClassroomCommand(sessionId, { type, ...(targets ? { targets } : {}), expectedSeq: live.seq });
    if (result.ok) {
      // Explicit literal-key map — no catalog key is assembled at runtime, so
      // every disposition the classroom contract can return has a reviewed,
      // statically checked string (web ClassroomExperience shows the same
      // applied / not-applied outcome).
      const dispositionCopy: Record<ClassroomCommandResponse["command"]["disposition"], string> = {
        applied: t("classroom.commandDisposition.applied"),
        refused: t("classroom.commandDisposition.refused"),
      };
      setMessage(dispositionCopy[result.data.command.disposition] ?? t("classroom.commandFailed"));
      return;
    }
    if (result.kind === "conflict" && result.error === "stale_session") {
      setMessage(t("classroom.staleCommand"));
      void getClassroomLive(sessionId).then((fresh) => {
        if (!fresh.ok || fresh.data.sessionId !== sessionId || fresh.data.seq < lastAppliedSeq.current) return;
        lastAppliedSeq.current = fresh.data.seq;
        setLive(fresh.data);
      });
      return;
    }
    setMessage(t("classroom.commandFailed"));
  };
  return <Page title={t("classroom.liveTitle")}><Text accessibilityLiveRegion="polite" style={styles.body}>{helpCount ? t("classroom.newHelpRequests", { count: helpCount }) : ""}</Text><View style={styles.card}><View style={styles.row}><Button label={t("classroom.pauseAll")} onPress={() => void command("pause_all")} /><Button label={t("classroom.resumeAll")} onPress={() => void command("resume_all")} /><Button label={t("classroom.endSession")} onPress={() => void command("end_session")} /></View>{groups.map((group) => <View key={group.groupId}><Text style={styles.body}>{group.displayName}</Text><Button label={t("classroom.startGroup")} onPress={() => void command("start_group", { groupId: group.groupId })} /><Button label={t("classroom.endGroup")} onPress={() => void command("end_group", { groupId: group.groupId })} /></View>)}{live?.learners.map((learner) => <View key={learner.learnerId} style={styles.card}><Heading>{learner.displayName}</Heading><Text style={styles.body}>{t(`classroom.attendanceValues.${learner.joinStatus}`)} · {t(`classroom.effectiveStateValues.${learner.effectiveState}`)}</Text>{learner.signals.map((signal, index) => <Text key={`${signal.kind}-${index}`} style={styles.body}>{t(`classroom.signalValues.${signal.kind}`)} · {t(`classroom.freshnessValues.${signal.freshness}`)}</Text>)}<Button label={t("classroom.pauseLearner")} onPress={() => void command("pause_learner", { learnerIds: [learner.learnerId] })} /><Button label={t("classroom.resumeLearner")} onPress={() => void command("resume_learner", { learnerIds: [learner.learnerId] })} /></View>)}{message ? <Notice>{message}</Notice> : null}</View></Page>;
}
