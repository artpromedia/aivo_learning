import * as React from "react";
import { Text, View } from "react-native";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import {
  createClassGroup,
  createClassSession,
  deleteClassGroup,
  getClassObjectives,
  getClassPrepare,
  getClassroomGroupsForClass,
  getTeacherClasses,
  updateClassGroup,
} from "@mobile/lib/learning-experience/api";
import type { ClassroomGroup, ClassroomPrepare } from "@/lib/api/learning-experience/classroom";
import { Button, Field, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/learning-experience/ui";

/** Prepare to teach: class, objective, temporary groups, start the session (web /teacher/teach). */
export function TeacherTeach() {
  const t = useTranslations("learningExperience");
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
  React.useEffect(() => { void getTeacherClasses().then((r) => r.ok && setClasses(r.data.classes)); }, []);
  React.useEffect(() => { setObjectiveId(""); setObjectiveRef(""); setObjectives([]); setLearners([]); setGroups([]); setMembers([]); setGroupId(""); setGroupVersion(0); setGroupName(""); setGroupMessage(""); if (classId) { void getClassObjectives(classId).then((r) => r.ok && setObjectives(r.data.objectives)); void getClassroomGroupsForClass(classId).then((r) => r.ok && setGroups(r.data.groups.filter((group) => group.status === "active"))); } }, [classId]);
  React.useEffect(() => { if (classId && objectiveId) void getClassPrepare(classId, objectiveId).then((r) => { if (r.ok) { setLearners(r.data.learners); setObjectiveRef(r.data.assignment.objectiveRef ?? ""); } }); }, [classId, objectiveId]);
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
  return <Page title={t("classroom.prepareTitle")}><View style={styles.card}><Heading>{t("classroom.chooseClass")}</Heading>{classes.map((item) => <Button key={item.classId} label={item.name} selected={classId === item.classId} onPress={() => setClassId(item.classId)} />)}<Heading>{t("classroom.chooseObjective")}</Heading>{objectives.map((item) => <Button key={item.objectiveId} label={item.label} selected={objectiveId === item.objectiveId} onPress={() => setObjectiveId(item.objectiveId)} />)}</View>{learners.map((item) => <View key={item.learnerId} style={styles.card}><Text style={styles.body}>{item.displayName}</Text><Text style={styles.body}>{item.inAssignment ? t("classroom.assignmentState") : t("classroom.none")}</Text><Button label={members.includes(item.learnerId) ? `✓ ${item.displayName}` : item.displayName} selected={members.includes(item.learnerId)} onPress={() => setMembers((old) => old.includes(item.learnerId) ? old.filter((m) => m !== item.learnerId) : [...old, item.learnerId])} /></View>)}<View style={styles.card}><Heading>{t("classroom.groups")}</Heading>{groups.map((group) => <Button key={group.groupId} label={group.displayName} selected={groupId === group.groupId} onPress={() => { setGroupId(group.groupId); setGroupVersion(group.version); setGroupName(group.displayName); setMembers(group.learnerIds); }} />)}<Text style={styles.body}>{t("classroom.groupNameWarning")}</Text><Field label={t("classroom.groupName")} value={groupName} onChangeText={setGroupName} /><Button label={t(groupId ? "classroom.renameGroup" : "classroom.createGroup")} onPress={() => void saveGroup()} primary disabled={!classId || !objectiveId || !groupName.trim()} />{groupId ? <Button label={t("classroom.deleteGroup")} onPress={() => void removeGroup()} /> : null}{groupMessage ? <Notice>{groupMessage}</Notice> : null}</View><Button label={t("classroom.startSession")} onPress={() => void createClassSession({ classId, objectiveId, assignmentIds: [] }).then((r) => { const body = !r.ok ? r.body as { sessionId?: unknown } | null : null; const sessionId = r.ok ? r.data.sessionId : r.error === "session_already_live" && typeof body?.sessionId === "string" ? body.sessionId : null; if (sessionId) navigate("teacher-teach-live", { intent: navIntent({ canonicalPath: `/teacher/teach/${sessionId}`, role: "teacher", screen: "teacher-teach-live", params: { sessionId }, parentDestination: "home" }) }); })} disabled={!classId || !objectiveId} primary /></Page>;
}
