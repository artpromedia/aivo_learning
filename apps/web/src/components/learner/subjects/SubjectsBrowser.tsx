"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { StageAction } from "@/components/learner/stage/StageAction";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import {
  subjectToInternalTutorSlug,
  topicsForSubject,
  visibleSubjectsForLearner,
  type CanonicalSubjectId,
} from "./catalogue";
import styles from "./SubjectsBrowser.module.css";

export interface SubjectsBrowserProps {
  learnerId: string;
  /**
   * Optional subjects explicitly enabled by an adult preference (DV3-6).
   * When omitted or empty, only the D12 default 6 academic + 4 support areas render.
   */
  enabledOptionalSubjects?: readonly string[];
  /** Override lesson navigation (useful in tests and embedded shells). */
  onStartSkill?: (params: { subject: CanonicalSubjectId; topicId: string; skillId: string; href: string }) => void;
  theme?: "light" | "high-contrast";
}

export function SubjectsBrowser({
  enabledOptionalSubjects = [],
  onStartSkill,
  theme = "light",
}: SubjectsBrowserProps) {
  const router = useRouter();
  const t = useTranslations("learner.subjects");
  const tSubject = useTranslations("subjectNames");
  const topicLabel = (topic: { id: string; label: string }) => {
    // i18n-dynamic: topic ids come from the generated skill catalogue; t.has guards new slugs.
    const key = `topics.${topic.id}`;
    return t.has(key) ? t(key) : topic.label;
  };

  const [selectedSubject, setSelectedSubject] = React.useState<CanonicalSubjectId | null>(null);
  const [selectedTopicId, setSelectedTopicId] = React.useState<string | null>(null);
  const headingRef = React.useRef<HTMLHeadingElement | null>(null);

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

  React.useEffect(() => {
    headingRef.current?.focus?.({ preventScroll: true });
  }, [selectedSubject, selectedTopicId]);

  const subjectLabel = (id: CanonicalSubjectId) => subjectDisplayName(id, tSubject);

  const openSkill = (subject: CanonicalSubjectId, topicId: string, skillId: string) => {
    const internalSlug = subjectToInternalTutorSlug(subject);
    const href = `/learner/stage/${internalSlug}?skillId=${encodeURIComponent(skillId)}`;
    if (onStartSkill) {
      onStartSkill({ subject, topicId, skillId, href });
      return;
    }
    router.push(href);
  };

  const renderSubjectTile = (id: CanonicalSubjectId) => {
    const label = subjectLabel(id);
    return (
      <button
        key={id}
        type="button"
        data-testid={`subject-tile-${id}`}
        data-subject={id}
        className={styles.tileButton}
        style={{ minHeight: `${T.geometry.target}px` }}
        onClick={() => {
          setSelectedSubject(id);
          setSelectedTopicId(null);
        }}
      >
        <span className={styles.iconBadge} aria-hidden>
          <SubjectIcon subjectKey={id} className="size-7" />
        </span>
        <span className={styles.tileLabelRow}>
          <span>{label}</span>
          <ChevronRight size={20} aria-hidden />
        </span>
      </button>
    );
  };

  return (
    <main
      className={styles.root}
      data-learner-stage=""
      data-theme={theme}
      data-testid="subjects-browser"
    >
      {selectedSubject ? (
        <div className={styles.backRow}>
          <StageAction
            actionId="subjects-back"
            label={selectedTopic ? subjectLabel(selectedSubject) : t("allSubjects")}
            minimumTarget={T.geometry.target}
            onPress={() => {
              if (selectedTopic) setSelectedTopicId(null);
              else setSelectedSubject(null);
            }}
          >
            {selectedTopic ? subjectLabel(selectedSubject) : t("allSubjects")}
          </StageAction>
        </div>
      ) : null}

      <header className={styles.header}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>
          {selectedTopic
            ? topicLabel(selectedTopic)
            : selectedSubject
              ? subjectLabel(selectedSubject)
              : t("title")}
        </h1>
        <p className={styles.subtitle}>
          {selectedTopic
            ? t("chooseSkill")
            : selectedSubject
              ? t("chooseTopic")
              : t("subtitle")}
        </p>
      </header>

      {selectedSubject && selectedTopic ? (
        <ul className={styles.skillList} data-testid="subjects-skill-list">
          {selectedTopic.skills.map((skill) => (
            <li key={skill.id} className={styles.skillCard} data-testid={`subject-skill-${skill.id}`}>
              <div className={styles.skillCopy}>
                <h2 className={styles.skillTitle}>{skill.label}</h2>
                {skill.summary ? <p className={styles.skillSummary}>{skill.summary}</p> : null}
              </div>
              <StageAction
                actionId={`start-skill-${skill.id}`}
                label={t("startSkillAria", { skill: skill.label })}
                primary
                minimumTarget={T.geometry.target}
                onPress={() => openSkill(selectedSubject, selectedTopic.id, skill.id)}
              >
                {t("startSkill")}
              </StageAction>
            </li>
          ))}
        </ul>
      ) : selectedSubject ? (
        topics.length > 0 ? (
          <div className={styles.topicGrid} data-testid="subjects-topic-grid">
            {topics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                data-testid={`subject-topic-${topic.id}`}
                data-topic={topic.id}
                className={styles.topicButton}
                style={{ minHeight: `${T.geometry.target}px` }}
                onClick={() => setSelectedTopicId(topic.id)}
              >
                <span>{topicLabel(topic)}</span>
                <ChevronRight size={20} aria-hidden />
              </button>
            ))}
          </div>
        ) : (
          <p className={styles.subtitle}>{t("emptyTopic")}</p>
        )
      ) : (
        <>
          <section aria-labelledby="subjects-core-heading">
            <h2 id="subjects-core-heading" className={styles.sectionHeading}>
              {t("coreHeading")}
            </h2>
            <div className={styles.subjectGrid} data-testid="subjects-core-grid">
              {visible.academic.map(renderSubjectTile)}
            </div>
          </section>

          <section aria-labelledby="subjects-support-heading">
            <h2 id="subjects-support-heading" className={styles.sectionHeading}>
              {t("supportHeading")}
            </h2>
            <div className={styles.subjectGrid} data-testid="subjects-support-grid">
              {visible.support.map(renderSubjectTile)}
            </div>
          </section>

          {visible.optional.length > 0 ? (
            <section aria-labelledby="subjects-optional-heading">
              <h2 id="subjects-optional-heading" className={styles.sectionHeading}>
                {t("optionalHeading")}
              </h2>
              <div className={styles.subjectGrid} data-testid="subjects-optional-grid">
                {visible.optional.map(renderSubjectTile)}
              </div>
            </section>
          ) : null}

          <Link
            href="/learner/homework"
            data-testid="subjects-homework-link"
            className={styles.homeworkLink}
            style={{ minHeight: `${T.geometry.target}px` }}
          >
            <span>
              <span className={styles.homeworkTitle}>{t("homeworkLinkTitle")}</span>
              <span className={styles.homeworkBody}>{t("homeworkLinkBody")}</span>
            </span>
          </Link>
        </>
      )}
    </main>
  );
}
