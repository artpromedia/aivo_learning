import * as React from "react";
import { ScrollView, View } from "react-native";
import { SPACE } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { createClassGroup, createClassSession, deleteClassGroup, getClassObjectives, getClassPrepare, getClassroomGroupsForClass, getTeacherClasses, updateClassGroup } from "@mobile/lib/learning-experience/api";
import type { ClassroomGroup, ClassroomPrepare } from "@/lib/api/learning-experience/classroom";
import { MobileButton, MobileCard, MobileField, MobileState } from "@mobile/components/mobile-foundation";
import { BodyText, ScreenTitle, SectionTitle, StatusBadge, UnavailableValue } from "@mobile/components/mobile-staff-caregiver";

/** Prepare to teach: class, objective, temporary groups, start the session (web /teacher/teach). */
export function TeacherTeach() {
  const t = useTranslations("learningExperience");
  const kit = useTranslations("mobileStaffCaregiver.kit");
  const { navigate } = useApp();
  const [classes, setClasses] = React.useState<Array<{ classId: string; name: string }>>([]);
  const [classId, setClassId] = React.useState("");
  const [objectives, setObjectives] = React.useState<Array<{ objectiveId: string; label: string; subject?: string }>>([]);
  const [objectiveId, setObjectiveId] = React.useState("");
  const [objectiveRef, setObjectiveRef] = React.useState("");
  const [learners, setLearners] = React.useState<ClassroomPrepare["learners"]>([]);
  const [groups, setGroups] = React.useState<ClassroomGroup[]>([]);
  const [groupName, setGroupName] = React.useState("");
  const [members, setMembers] = React.useState<string[]>([]);
  const [groupId, setGroupId] = React.useState("");
  const [groupVersion, setGroupVersion] = React.useState(0);
  const [groupMessage, setGroupMessage] = React.useState("");
  const [classesStatus, setClassesStatus] = React.useState<"loading" | "success" | "error">("loading");
  const [objectivesStatus, setObjectivesStatus] = React.useState<"loading" | "success" | "error">("success");
  const [groupsStatus, setGroupsStatus] = React.useState<"loading" | "success" | "error">("success");
  const [learnersStatus, setLearnersStatus] = React.useState<"loading" | "success" | "error">("success");
  const [sessionError, setSessionError] = React.useState(false);
  const tf = useTranslations("mobileFoundation");
  React.useEffect(() => {
    let active = true;
    void getTeacherClasses().then((r) => {
      if (!active) return;
      if (r.ok) {
        setClasses(r.data.classes);
        setClassesStatus("success");
      } else setClassesStatus("error");
    }).catch(() => { if (active) setClassesStatus("error"); });
    return () => { active = false; };
  }, []);
  React.useEffect(() => {
    setObjectiveId("");
    setObjectiveRef("");
    setObjectives([]);
    setLearners([]);
    setGroups([]);
    setMembers([]);
    setGroupId("");
    setGroupVersion(0);
    setGroupName("");
    setGroupMessage("");
    if (!classId) {
      setObjectivesStatus("success");
      setGroupsStatus("success");
      return;
    }
    let active = true;
    setObjectivesStatus("loading");
    setGroupsStatus("loading");
    void getClassObjectives(classId).then((r) => {
      if (!active) return;
      if (r.ok) {
        setObjectives(r.data.objectives);
        setObjectivesStatus("success");
      } else setObjectivesStatus("error");
    }).catch(() => { if (active) setObjectivesStatus("error"); });
    void getClassroomGroupsForClass(classId).then((r) => {
      if (!active) return;
      if (r.ok) {
        setGroups(r.data.groups.filter((group) => group.status === "active"));
        setGroupsStatus("success");
      } else setGroupsStatus("error");
    }).catch(() => { if (active) setGroupsStatus("error"); });
    return () => { active = false; };
  }, [classId]);
  React.useEffect(() => {
    setLearners([]);
    if (!classId || !objectiveId) {
      setLearnersStatus("success");
      return;
    }
    let active = true;
    setLearnersStatus("loading");
    void getClassPrepare(classId, objectiveId).then((r) => {
      if (!active) return;
      if (r.ok) {
        setLearners(r.data.learners);
        setObjectiveRef(r.data.assignment.objectiveRef ?? "");
        setLearnersStatus("success");
      } else setLearnersStatus("error");
    }).catch(() => { if (active) setLearnersStatus("error"); });
    return () => { active = false; };
  }, [classId, objectiveId]);
  const saveGroup = async () => {
    if (!classId || !objectiveId || !groupName.trim()) return;
    if (!groupId) {
      const result = await createClassGroup(classId, { objectiveId: objectiveRef || objectiveId, name: groupName.trim(), learnerIds: members });
      if (result.ok) {
        setGroupId(result.data.groupId);
        setGroupVersion(result.data.version);
        setGroupMessage("");
      } else setGroupMessage(t(result.error === "group_name_not_neutral" ? "classroom.groupNameWarning" : "classroom.groupFailed"));
      return;
    }
    const result = await updateClassGroup(classId, groupId, { name: groupName.trim(), learnerIds: members, baseVersion: groupVersion });
    if (result.ok) {
      setGroupVersion(groupVersion + 1);
      setGroupMessage("");
    } else setGroupMessage(t(result.error === "group_name_not_neutral" ? "classroom.groupNameWarning" : "classroom.groupFailed"));
  };
  const removeGroup = async () => {
    if (!classId || !groupId) return;
    const result = await deleteClassGroup(classId, groupId);
    if (result.ok) {
      setGroupId("");
      setGroupVersion(0);
      setGroupName("");
      setMembers([]);
    } else setGroupMessage(t("classroom.groupFailed"));
  };
  const startSession = async () => {
    if (!classId || !objectiveId) return;
    setSessionError(false);
    try {
      const r = await createClassSession({ classId, objectiveId, assignmentIds: [] });
      const body = !r.ok ? r.body as { sessionId?: unknown } | null : null;
      const sessionId = r.ok
        ? r.data.sessionId
        : r.error === "session_already_live" && typeof body?.sessionId === "string"
          ? body.sessionId
          : null;
      if (sessionId) {
        navigate("teacher-teach-live", {
          intent: navIntent({
            canonicalPath: `/teacher/teach/${sessionId}`,
            role: "teacher",
            screen: "teacher-teach-live",
            params: { sessionId },
            parentDestination: "home",
          }),
        });
      } else setSessionError(true);
    } catch {
      setSessionError(true);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ gap: SPACE.md, padding: SPACE.md }}>
      <ScreenTitle title={t("classroom.prepareTitle")} />
      <MobileCard>
        <SectionTitle>{t("classroom.chooseClass")}</SectionTitle>
        {classesStatus === "loading" ? <MobileState kind="loading" /> : null}
        {classesStatus === "error" ? <UnavailableValue reason={tf("unavailableBody")} /> : null}
        {classesStatus === "success" && classes.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
        {classes.map((item) => (
          <MobileButton
            key={item.classId}
            testID={`teacher-teach-class-${item.classId}`}
            label={item.name}
            variant={classId === item.classId ? "primary" : "outline"}
            onPress={() => setClassId(item.classId)}
          />
        ))}
        <SectionTitle>{t("classroom.chooseObjective")}</SectionTitle>
        {classId && objectivesStatus === "loading" ? <MobileState kind="loading" /> : null}
        {classId && objectivesStatus === "error" ? <UnavailableValue reason={tf("unavailableBody")} /> : null}
        {classId && objectivesStatus === "success" && objectives.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
        {objectives.map((item) => (
          <MobileButton
            key={item.objectiveId}
            testID={`teacher-teach-objective-${item.objectiveId}`}
            label={item.label}
            variant={objectiveId === item.objectiveId ? "primary" : "outline"}
            onPress={() => setObjectiveId(item.objectiveId)}
          />
        ))}
      </MobileCard>
      {classId && objectiveId ? (
        <MobileCard>
          <SectionTitle>{t("classroom.chooseClass")}</SectionTitle>
          {learnersStatus === "loading" ? <MobileState kind="loading" /> : null}
          {learnersStatus === "error" ? <UnavailableValue reason={tf("unavailableBody")} /> : null}
          {learnersStatus === "success" && learners.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
          {learners.map((item) => {
            const selected = members.includes(item.learnerId);
            return (
              <View key={item.learnerId} style={{ gap: SPACE.xs }}>
                <BodyText>{item.displayName}</BodyText>
                <StatusBadge
                  label={item.inAssignment ? t("classroom.assignmentState") : kit("none")}
                  tone={item.inAssignment ? "ok" : "neutral"}
                />
                <MobileButton
                  label={item.displayName}
                  variant={selected ? "primary" : "outline"}
                  onPress={() => setMembers((old) => selected ? old.filter((m) => m !== item.learnerId) : [...old, item.learnerId])}
                />
              </View>
            );
          })}
        </MobileCard>
      ) : null}
      <MobileCard>
        <SectionTitle>{t("classroom.groups")}</SectionTitle>
        {classId && groupsStatus === "loading" ? <MobileState kind="loading" /> : null}
        {classId && groupsStatus === "error" ? <UnavailableValue reason={tf("unavailableBody")} /> : null}
        {classId && groupsStatus === "success" && groups.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
        {groups.map((group) => (
          <MobileButton
            key={group.groupId}
            label={group.displayName}
            variant={groupId === group.groupId ? "primary" : "outline"}
            onPress={() => {
              setGroupId(group.groupId);
              setGroupVersion(group.version);
              setGroupName(group.displayName);
              setMembers(group.learnerIds);
            }}
          />
        ))}
        <BodyText>{t("classroom.groupNameWarning")}</BodyText>
        <MobileField label={t("classroom.groupName")} value={groupName} onChangeText={setGroupName} />
        <MobileButton
          label={t(groupId ? "classroom.renameGroup" : "classroom.createGroup")}
          onPress={() => void saveGroup()}
          disabled={!classId || !objectiveId || !groupName.trim()}
        />
        {groupId ? <MobileButton variant="outline" label={t("classroom.deleteGroup")} onPress={() => void removeGroup()} /> : null}
        {groupMessage ? <UnavailableValue label={groupMessage} /> : null}
      </MobileCard>
      <MobileButton
        testID="teacher-teach-start"
        label={t("classroom.startSession")}
        onPress={() => void startSession()}
        disabled={!classId || !objectiveId}
      />
      {sessionError ? <UnavailableValue label={t("classroom.commandFailed")} reason={tf("unavailableBody")} /> : null}
    </ScrollView>
  );
}
