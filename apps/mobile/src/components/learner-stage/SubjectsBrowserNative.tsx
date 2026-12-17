import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { useTranslations } from "@mobile/i18n";
import { useApp } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { StageAction } from "./StageAction.native";
import { SubjectIconBox } from "./SubjectIconNative";
import { DirArrow } from "@mobile/components/DirArrow";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import {
  subjectToInternalTutorSlug,
  topicsForSubject,
  visibleSubjectsForLearner,
  type CanonicalSubjectId,
} from "@/components/learner/subjects/catalogue";

export interface SubjectsBrowserNativeProps {
  /** Optional subjects explicitly enabled by an adult preference (DV3-6). */
  enabledOptionalSubjects?: readonly string[];
  onStartSkill?: (params: { subject: CanonicalSubjectId; topicId: string; skillId: string; tutorSlug: string }) => void;
}

const DEFAULT_PREFS = {
  theme: "light" as const,
  band: "middle" as const,
  reducedMotion: false,
  quiet: false,
  soundEnabled: true,
  hapticsEnabled: false,
  dir: "ltr" as const,
};

export function SubjectsBrowserNative({
  enabledOptionalSubjects = [],
  onStartSkill,
}: SubjectsBrowserNativeProps) {
  const { navigate } = useApp();
  const t = useTranslations("learner.subjects");
  const tSubject = useTranslations("subjectNames");
  const palette = T.themes.light;

  const [selectedSubject, setSelectedSubject] = React.useState<CanonicalSubjectId | null>(null);
  const [selectedTopicId, setSelectedTopicId] = React.useState<string | null>(null);

  const visible = React.useMemo(
    () => visibleSubjectsForLearner(enabledOptionalSubjects),
    [enabledOptionalSubjects],
  );
  const topics = React.useMemo(
    () => (selectedSubject ? topicsForSubject(selectedSubject) : []),
    [selectedSubject],
  );
  const selectedTopic = React.useMemo(
    () => topics.find((topic) => topic.id === selectedTopicId) ?? null,
    [topics, selectedTopicId],
  );

  const subjectLabel = (id: CanonicalSubjectId) => subjectDisplayName(id, tSubject);

  const openSkill = (subject: CanonicalSubjectId, topicId: string, skillId: string) => {
    const tutorSlug = subjectToInternalTutorSlug(subject);
    if (onStartSkill) {
      onStartSkill({ subject, topicId, skillId, tutorSlug });
      return;
    }
    navigate("stage", {
      intent: navIntent({
        canonicalPath: `/learner/stage/${tutorSlug}`,
        role: "learner",
        screen: "stage",
        params: { tutorId: tutorSlug },
        parentDestination: "tutors",
      }),
      stageTutor: tutorSlug,
    });
  };

  const renderTile = (id: CanonicalSubjectId) => {
    const label = subjectLabel(id);
    return (
      <ScanTarget
        key={id}
        onActivate={() => {
          setSelectedSubject(id);
          setSelectedTopicId(null);
        }}
        label={label}
        radius={20}
      >
        <Pressable
          testID={`subject-tile-${id}`}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => {
            setSelectedSubject(id);
            setSelectedTopicId(null);
          }}
          style={[
            s.tile,
            { backgroundColor: palette.card, borderColor: palette.border, minHeight: T.geometry.target },
          ]}
        >
          <SubjectIconBox subjectKey={id} size={48} />
          <View style={s.tileRow}>
            <Text style={[s.tileLabel, { color: palette.ink }]}>{label}</Text>
            <Text accessibilityElementsHidden style={{ color: palette.muted }}>
              <DirArrow dir="forward" />
            </Text>
          </View>
        </Pressable>
      </ScanTarget>
    );
  };

  return (
    <View style={[s.root, { backgroundColor: palette.background }]} testID="subjects-browser-native">
      {selectedSubject ? (
        <View style={s.backRow}>
          <StageAction
            actionId="subjects-back"
            label={selectedTopic ? subjectLabel(selectedSubject) : t("allSubjects")}
            minimumTarget={T.geometry.target}
            preferences={DEFAULT_PREFS}
            onPress={() => {
              if (selectedTopic) setSelectedTopicId(null);
              else setSelectedSubject(null);
            }}
          >
            {selectedTopic ? subjectLabel(selectedSubject) : t("allSubjects")}
          </StageAction>
        </View>
      ) : null}

      <View style={s.header}>
        <Text accessibilityRole="header" style={[s.heading, { color: palette.ink }]}>
          {selectedTopic ? selectedTopic.label : selectedSubject ? subjectLabel(selectedSubject) : t("title")}
        </Text>
        <Text style={[s.subtitle, { color: palette.muted }]}>
          {selectedTopic ? t("chooseSkill") : selectedSubject ? t("chooseTopic") : t("subtitle")}
        </Text>
      </View>

      {selectedSubject && selectedTopic ? (
        <View style={s.list} testID="subjects-skill-list">
          {selectedTopic.skills.map((skill) => (
            <View
              key={skill.id}
              testID={`subject-skill-${skill.id}`}
              style={[s.skillCard, { backgroundColor: palette.card, borderColor: palette.border }]}
            >
              <View style={s.skillCopy}>
                <Text style={[s.skillTitle, { color: palette.ink }]}>{skill.label}</Text>
                {skill.summary ? <Text style={[s.skillSummary, { color: palette.muted }]}>{skill.summary}</Text> : null}
              </View>
              <StageAction
                actionId={`start-skill-${skill.id}`}
                label={t("startSkillAria", { skill: skill.label })}
                primary
                minimumTarget={T.geometry.target}
                preferences={DEFAULT_PREFS}
                onPress={() => openSkill(selectedSubject, selectedTopic.id, skill.id)}
              >
                {t("startSkill")}
              </StageAction>
            </View>
          ))}
        </View>
      ) : selectedSubject ? (
        <View style={s.list} testID="subjects-topic-grid">
          {topics.map((topic) => (
            <ScanTarget key={topic.id} onActivate={() => setSelectedTopicId(topic.id)} label={topic.label} radius={18}>
              <Pressable
                testID={`subject-topic-${topic.id}`}
                accessibilityRole="button"
                accessibilityLabel={topic.label}
                onPress={() => setSelectedTopicId(topic.id)}
                style={[
                  s.topicButton,
                  { backgroundColor: palette.card, borderColor: palette.border, minHeight: T.geometry.target },
                ]}
              >
                <Text style={[s.tileLabel, { color: palette.ink }]}>{topic.label}</Text>
                <Text accessibilityElementsHidden style={{ color: palette.muted }}>
                  <DirArrow dir="forward" />
                </Text>
              </Pressable>
            </ScanTarget>
          ))}
        </View>
      ) : (
        <View style={s.list}>
          <Text style={[s.sectionHeading, { color: palette.muted }]}>{t("coreHeading")}</Text>
          <View style={s.list} testID="subjects-core-grid">
            {visible.academic.map(renderTile)}
          </View>

          <Text style={[s.sectionHeading, { color: palette.muted }]}>{t("supportHeading")}</Text>
          <View style={s.list} testID="subjects-support-grid">
            {visible.support.map(renderTile)}
          </View>

          {visible.optional.length > 0 ? (
            <>
              <Text style={[s.sectionHeading, { color: palette.muted }]}>{t("optionalHeading")}</Text>
              <View style={s.list} testID="subjects-optional-grid">
                {visible.optional.map(renderTile)}
              </View>
            </>
          ) : null}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { gap: T.geometry.gap, padding: T.geometry.compactInset },
  backRow: { alignItems: "flex-start" },
  header: { gap: 6 },
  heading: { fontSize: T.type.todayTitle, lineHeight: T.type.todayTitleLine, fontWeight: "700" },
  subtitle: { fontSize: T.type.control, lineHeight: T.type.controlLine },
  sectionHeading: { fontSize: T.type.control, fontWeight: "700", marginTop: 8 },
  list: { gap: 12 },
  tile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  tileRow: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  tileLabel: { fontSize: T.type.control, fontWeight: "700", flexShrink: 1 },
  topicButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 18,
    borderWidth: 1.5,
    gap: 12,
  },
  skillCard: { padding: 18, borderRadius: 20, borderWidth: 1.5, gap: 12 },
  skillCopy: { gap: 6 },
  skillTitle: { fontSize: T.type.prompt, lineHeight: T.type.promptLine, fontWeight: "700" },
  skillSummary: { fontSize: T.type.control, lineHeight: T.type.controlLine },
});
