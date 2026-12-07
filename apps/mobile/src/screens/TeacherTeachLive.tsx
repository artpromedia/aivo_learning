import * as React from "react";
import { ScrollView, View } from "react-native";
import { SPACE } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { getClassroomGroupsForClass, getClassroomLive, sendClassroomCommand } from "@mobile/lib/learning-experience/api";
import type { ClassroomLive } from "@mobile/lib/learning-experience/types";
import type { ClassroomCommandResponse, ClassroomGroup } from "@/lib/api/learning-experience/classroom";
import { MobileButton, MobileCard, MobileState } from "@mobile/components/mobile-foundation";
import { BodyText, MetaText, ResultState, ScreenTitle, SectionTitle, UnavailableValue } from "@mobile/components/mobile-staff-caregiver";

type LiveRead =
  | { status: "loading"; reload: () => void }
  | { status: "error"; error?: { code?: string }; reload: () => void }
  | { status: "success"; data: ClassroomLive; reload: () => void };

/** Live class board and class commands (web /teacher/teach/[sessionId]). */
export function TeacherTeachLive() {
  const t = useTranslations("learningExperience");
  const kit = useTranslations("mobileStaffCaregiver.kit");
  const { intent } = useApp();
  const sessionId = intent?.params.sessionId ?? "";
  const [pollVersion, setPollVersion] = React.useState(0);
  const reload = React.useCallback(() => setPollVersion((current) => current + 1), []);
  const [liveRead, setLiveRead] = React.useState<LiveRead>({ status: "loading", reload });
  const [live, setLive] = React.useState<ClassroomLive | null>(null);
  const [groups, setGroups] = React.useState<ClassroomGroup[]>([]);
  const [groupsStatus, setGroupsStatus] = React.useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = React.useState("");
  const [helpCount, setHelpCount] = React.useState(0);
  const [armEndSession, setArmEndSession] = React.useState(false);
  const lastAppliedSeq = React.useRef(-1);
  React.useEffect(() => {
    if (!sessionId) {
      setLiveRead({ status: "error", error: { code: "MISSING_SESSION" }, reload });
      return;
    }
    lastAppliedSeq.current = -1;
    setLiveRead((current) => current.status === "success" ? current : { status: "loading", reload });
    const poll = () => {
      void getClassroomLive(sessionId).then((r) => {
        if (!r.ok) {
          const error = { code: r.kind === "forbidden" ? "FORBIDDEN" : r.error ?? undefined };
          setLiveRead((current) => current.status === "success" ? current : { status: "error", error, reload });
          return;
        }
        if (r.data.sessionId !== sessionId || r.data.seq < lastAppliedSeq.current) {
          setLiveRead((current) => current.status === "success" ? current : {
            status: "error",
            error: { code: "UNAVAILABLE" },
            reload,
          });
          return;
        }
        lastAppliedSeq.current = r.data.seq;
        setLiveRead({ status: "success", data: r.data, reload });
        setLive((old) => {
          if (old) setHelpCount(Math.max(0, r.data.learners.filter((x) => x.signals.some((signal) => signal.kind === "help_requested")).length - old.learners.filter((x) => x.signals.some((signal) => signal.kind === "help_requested")).length));
          return r.data;
        });
      }).catch(() => {
        setLiveRead((current) => current.status === "success" ? current : { status: "error", reload });
      });
    };
    poll();
    const handle = setInterval(poll, 10_000);
    return () => clearInterval(handle);
  }, [sessionId, pollVersion, reload]);
  React.useEffect(() => {
    if (!live?.classroomId) return;
    let active = true;
    setGroupsStatus("loading");
    void getClassroomGroupsForClass(live.classroomId).then((r) => {
      if (!active) return;
      if (r.ok) {
        setGroups(r.data.groups.filter((group) => group.status === "active"));
        setGroupsStatus("success");
      } else setGroupsStatus("error");
    }).catch(() => { if (active) setGroupsStatus("error"); });
    return () => { active = false; };
  }, [live?.classroomId]);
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
        setLiveRead({ status: "success", data: fresh.data, reload });
      });
      return;
    }
    setMessage(t("classroom.commandFailed"));
  };
  return (
    <ScrollView contentContainerStyle={{ gap: SPACE.md, padding: SPACE.md }}>
      <ScreenTitle title={t("classroom.liveTitle")} />
      <ResultState r={liveRead} testID="teacher-teach-live-state">
        {(current) => (
          <>
            {helpCount ? <MetaText accessibilityLiveRegion="polite">{t("classroom.newHelpRequests", { count: helpCount })}</MetaText> : null}
            <MobileCard>
              <SectionTitle>{t("classroom.liveTitle")}</SectionTitle>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
                <MobileButton label={t("classroom.pauseAll")} onPress={() => void command("pause_all")} />
                <MobileButton label={t("classroom.resumeAll")} variant="outline" onPress={() => void command("resume_all")} />
                {!armEndSession ? (
                  <MobileButton label={t("classroom.endSession")} variant="outline" onPress={() => setArmEndSession(true)} />
                ) : null}
              </View>
              {armEndSession ? (
                <View style={{ gap: SPACE.sm }}>
                  <BodyText>{t("classroom.confirmEndSession")}</BodyText>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
                    <MobileButton
                      label={t("classroom.confirmEndSessionBtn")}
                      onPress={() => {
                        setArmEndSession(false);
                        void command("end_session");
                      }}
                    />
                    <MobileButton label={t("classroom.cancel")} variant="outline" onPress={() => setArmEndSession(false)} />
                  </View>
                </View>
              ) : null}
              {groupsStatus === "loading" ? <MobileState kind="loading" /> : null}
              {groupsStatus === "error" ? <UnavailableValue reason={t("classroom.unavailable")} /> : null}
              {groupsStatus === "success" && groups.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
              {groups.map((group) => (
                <View key={group.groupId} style={{ gap: SPACE.sm }}>
                  <BodyText>{group.displayName}</BodyText>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
                    <MobileButton label={t("classroom.startGroup")} onPress={() => void command("start_group", { groupId: group.groupId })} />
                    <MobileButton label={t("classroom.endGroup")} variant="outline" onPress={() => void command("end_group", { groupId: group.groupId })} />
                  </View>
                </View>
              ))}
              {current.learners.map((learner) => (
                <MobileCard key={learner.learnerId}>
                  <SectionTitle>{learner.displayName}</SectionTitle>
                  <BodyText>{t(`classroom.attendanceValues.${learner.joinStatus}`)} · {t(`classroom.effectiveStateValues.${learner.effectiveState}`)}</BodyText>
                  {learner.signals.map((signal, index) => (
                    <MetaText key={`${signal.kind}-${index}`}>
                      {t(`classroom.signalValues.${signal.kind}`)} · {t(`classroom.freshnessValues.${signal.freshness}`)}
                    </MetaText>
                  ))}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
                    <MobileButton label={t("classroom.pauseLearner")} onPress={() => void command("pause_learner", { learnerIds: [learner.learnerId] })} />
                    <MobileButton label={t("classroom.resumeLearner")} variant="outline" onPress={() => void command("resume_learner", { learnerIds: [learner.learnerId] })} />
                  </View>
                </MobileCard>
              ))}
              {current.learners.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
              {message ? <BodyText accessibilityLiveRegion="polite">{message}</BodyText> : null}
            </MobileCard>
          </>
        )}
      </ResultState>
    </ScrollView>
  );
}
