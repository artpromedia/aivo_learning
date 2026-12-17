import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useApp } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import type { AvailabilityResult } from "@/lib/api/effective-availability";
import { StageAction } from "./StageAction.native";
import { SubjectIconBox } from "./SubjectIconNative";
import { DirArrow } from "@mobile/components/DirArrow";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import {
  isPrimarySubjectForTutor,
  localizedSkillCopy,
  resolveSubjectSkillId,
  subjectToInternalTutorSlug,
  topicsForSubject,
  visibleSubjectsForLearner,
  type CanonicalSubjectId,
} from "@/components/learner/subjects/catalogue";

export interface SubjectsBrowserNativeProps {
  /** Optional subjects explicitly enabled by an adult preference (DV3-6). */
  enabledOptionalSubjects?: readonly string[];
  /** Learner grade or gradeBand string (e.g. "3", "3-5", "K") for grade-band filtering. */
  gradeBand?: string | null;
  /** Presentation ageBand fallback (e.g. "g35") when gradeBand is unset. */
  ageBand?: string | null;
  /** Optional per-tutor delivery band from BX04 levels. */
  deliveryBandByTutor?: ReadonlyMap<string, string | null>;
  /** Real entitlement list from `api.listTutorsForLearner(learnerId)`. */
  tutors?: readonly { id: string; unlocked: boolean }[];
  /** Real availability read from `useEffectiveAvailability`. */
  availability?: AvailabilityResult;
  /** True when embedded inside Tutors.tsx so header/padding are not duplicated. */
  embedded?: boolean;
  /** Opens TutorPreview for subject overview / entry check / path map. */
  onOpenPreview?: (tutorSlug: string) => void;
  onStartSkill?: (params: {
    subject: CanonicalSubjectId;
    topicId: string;
    skillId: string;
    graphSkillId?: string;
    tutorSlug: string;
  }) => void;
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
  enabledOptionalSubjects,
  gradeBand,
  ageBand,
  deliveryBandByTutor,
  tutors,
  availability,
  embedded = false,
  onOpenPreview,
  onStartSkill,
}: SubjectsBrowserNativeProps) {
  const { navigate } = useApp();
  const { locale } = useLocale();
  const t = useTranslations("learner.subjects");
  const tSubject = useTranslations("subjectNames");
  const palette = T.themes.light;

  const [selectedSubject, setSelectedSubject] = React.useState<CanonicalSubjectId | null>(null);
  const [selectedTopicId, setSelectedTopicId] = React.useState<string | null>(null);

  const visible = React.useMemo(
    () => visibleSubjectsForLearner(enabledOptionalSubjects, { tutors, availability }),
    [enabledOptionalSubjects, tutors, availability],
  );

  const effectiveGradeBand = gradeBand ?? (ageBand ? undefined : "g35");
  const selectedDeliveryBand = selectedSubject
    ? deliveryBandByTutor?.get(subjectToInternalTutorSlug(selectedSubject)) ?? null
    : null;

  const topics = React.useMemo(
    () =>
      selectedSubject
        ? topicsForSubject(selectedSubject, {
            gradeBand: effectiveGradeBand,
            ageBand,
            deliveryBand: selectedDeliveryBand,
          })
        : [],
    [selectedSubject, effectiveGradeBand, ageBand, selectedDeliveryBand],
  );

  const selectedTopic = React.useMemo(
    () => topics.find((topic) => topic.id === selectedTopicId) ?? null,
    [topics, selectedTopicId],
  );

  const subjectLabel = (id: CanonicalSubjectId) => subjectDisplayName(id, tSubject);

  const topicLabel = (topicId: string, fallback: string) => {
    const key = `topics.${topicId}`;
    const translated = t(key);
    return translated && translated !== key && !translated.endsWith(`.${topicId}`) ? translated : fallback;
  };

  const openSkill = (subject: CanonicalSubjectId, topicId: string, skillId: string) => {
    const tutorSlug = subjectToInternalTutorSlug(subject);
    const graphSkillId = resolveSubjectSkillId(tutorSlug, skillId);
    if (onStartSkill) {
      onStartSkill({ subject, topicId, skillId, graphSkillId, tutorSlug });
      return;
    }
    const canonicalPath = graphSkillId
      ? `/learner/stage/${tutorSlug}?graphSkillId=${encodeURIComponent(graphSkillId)}`
      : `/learner/stage/${tutorSlug}`;
    navigate("stage", {
      intent: navIntent({
        canonicalPath,
        role: "learner",
        screen: "stage",
        params: { tutorId: tutorSlug },
        ...(graphSkillId ? { query: { graphSkillId } } : {}),
        parentDestination: "tutors",
      }),
      stageTutor: tutorSlug,
    });
  };

  const renderTile = (id: CanonicalSubjectId) => {
    const label = subjectLabel(id);
    const tutorSlug = subjectToInternalTutorSlug(id);
    const primaryForTutor = isPrimarySubjectForTutor(id);
    const card = (
      <ScanTarget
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
            <Text
              testID={primaryForTutor ? `tutors-card-${tutorSlug}-unlocked` : undefined}
              style={[s.tileLabel, { color: palette.ink }]}
            >
              {label}
            </Text>
            <Text accessibilityElementsHidden style={{ color: palette.muted }}>
              <DirArrow dir="forward" />
            </Text>
          </View>
        </Pressable>
      </ScanTarget>
    );

    if (primaryForTutor) {
      return (
        <View key={id} testID={`tutors-card-${tutorSlug}`}>
          {card}
        </View>
      );
    }
    return <React.Fragment key={id}>{card}</React.Fragment>;
  };

  const selectedTopicDisplay = selectedTopic ? topicLabel(selectedTopic.id, selectedTopic.label) : null;
  const selectedSlug = selectedSubject ? subjectToInternalTutorSlug(selectedSubject) : null;

  return (
    <View
      style={[embedded ? s.rootEmbedded : s.root, { backgroundColor: palette.background }]}
      testID="subjects-browser-native"
    >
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
          {!selectedTopic && selectedSlug && onOpenPreview ? (
            <StageAction
              actionId={`subject-overview-${selectedSlug}`}
              label={t("subjectOverview")}
              minimumTarget={T.geometry.target}
              preferences={DEFAULT_PREFS}
              onPress={() => onOpenPreview(selectedSlug)}
            >
              {t("subjectOverview")}
            </StageAction>
          ) : null}
        </View>
      ) : null}

      <View style={s.header}>
        <Text accessibilityRole="header" style={[s.heading, { color: palette.ink }]}>
          {selectedTopicDisplay
            ? selectedTopicDisplay
            : selectedSubject
              ? subjectLabel(selectedSubject)
              : t("title")}
        </Text>
        <Text style={[s.subtitle, { color: palette.muted }]}>
          {selectedTopic ? t("chooseSkill") : selectedSubject ? t("chooseTopic") : t("subtitle")}
        </Text>
      </View>

      {selectedSubject && selectedTopic ? (
        <View style={s.list} testID="subjects-skill-list">
          {selectedTopic.skills.map((skill) => {
            const copy = localizedSkillCopy(skill, locale);
            return (
              <View
                key={skill.id}
                testID={`subject-skill-${skill.id}`}
                style={[s.skillCard, { backgroundColor: palette.card, borderColor: palette.border }]}
              >
                <View style={s.skillCopy}>
                  <Text style={[s.skillTitle, { color: palette.ink }]}>{copy.label}</Text>
                  {copy.summary ? <Text style={[s.skillSummary, { color: palette.muted }]}>{copy.summary}</Text> : null}
                </View>
                <StageAction
                  actionId={`start-skill-${skill.id}`}
                  label={t("startSkillAria", { skill: copy.label })}
                  primary
                  minimumTarget={T.geometry.target}
                  preferences={DEFAULT_PREFS}
                  onPress={() => openSkill(selectedSubject, selectedTopic.id, skill.id)}
                >
                  {t("startSkill")}
                </StageAction>
              </View>
            );
          })}
        </View>
      ) : selectedSubject ? (
        <View style={s.list} testID="subjects-topic-grid">
          {topics.map((topic) => {
            const display = topicLabel(topic.id, topic.label);
            return (
              <ScanTarget key={topic.id} onActivate={() => setSelectedTopicId(topic.id)} label={display} radius={18}>
                <Pressable
                  testID={`subject-topic-${topic.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={display}
                  onPress={() => setSelectedTopicId(topic.id)}
                  style={[
                    s.topicButton,
                    { backgroundColor: palette.card, borderColor: palette.border, minHeight: T.geometry.target },
                  ]}
                >
                  <Text style={[s.tileLabel, { color: palette.ink }]}>{display}</Text>
                  <Text accessibilityElementsHidden style={{ color: palette.muted }}>
                    <DirArrow dir="forward" />
                  </Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      ) : (
        <View style={s.list}>
          {visible.academic.length > 0 ? (
            <>
              <Text style={[s.sectionHeading, { color: palette.muted }]}>{t("coreHeading")}</Text>
              <View style={s.list} testID="subjects-core-grid">
                {visible.academic.map(renderTile)}
              </View>
            </>
          ) : null}

          {visible.support.length > 0 ? (
            <>
              <Text style={[s.sectionHeading, { color: palette.muted }]}>{t("supportHeading")}</Text>
              <View style={s.list} testID="subjects-support-grid">
                {visible.support.map(renderTile)}
              </View>
            </>
          ) : null}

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
  rootEmbedded: { gap: T.geometry.gap },
  backRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 },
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
