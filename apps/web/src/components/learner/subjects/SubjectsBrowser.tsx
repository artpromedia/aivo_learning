"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { StageAction } from "@/components/learner/stage/StageAction";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { tutorAvailabilityState, type AvailabilityResult } from "@/lib/api/effective-availability";
import { effectiveReadiness, PREPARATION_STATUS_KEYS, type TutorReadiness } from "@/lib/api/tutor-readiness";
import {
  localizedSkillCopy,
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
   * When omitted and `tutors` is not passed, only the D12 default 6 academic + 4 support areas render.
   */
  enabledOptionalSubjects?: readonly string[];
  /** Learner grade or gradeBand string (e.g., "3", "3-5", "K") for grade-band filtering. */
  gradeBand?: string | null;
  /** Learner presentation ageBand fallback (e.g., "g35") when gradeBand is unset. */
  ageBand?: string | null;
  /** Optional per-tutor delivery band from BX04 levels so adjacent bands stay accessible. */
  deliveryBandByTutor?: ReadonlyMap<string, string | null>;
  /** Real entitlement list from `api.listTutorsForLearner(learnerId)`. */
  tutors?: readonly { id: string; unlocked: boolean }[];
  /** Real availability read from `useEffectiveAvailability`. */
  availability?: AvailabilityResult;
  /** Real readiness rows by tutor slug from `getTutorReadiness`. */
  readinessByTutor?: ReadonlyMap<string, TutorReadiness>;
  /**
   * When embedded inside `StagesClient`, renders inside the parent `<main>`
   * without duplicating `<main>`, `<h1>`, or the homework help link.
   */
  embedded?: boolean;
  /** Override lesson navigation (useful in tests and embedded shells). */
  onStartSkill?: (params: { subject: CanonicalSubjectId; topicId: string; skillId: string; href: string }) => void;
  theme?: "light" | "high-contrast";
}

export function SubjectsBrowser({
  enabledOptionalSubjects,
  gradeBand,
  ageBand,
  deliveryBandByTutor,
  tutors,
  availability,
  readinessByTutor,
  embedded = false,
  onStartSkill,
  theme = "light",
}: SubjectsBrowserProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("learner.subjects");
  const tSubject = useTranslations("subjectNames");
  const tr = useTranslations("learner.readiness");

  const [selectedSubject, setSelectedSubject] = React.useState<CanonicalSubjectId | null>(null);
  const [selectedTopicId, setSelectedTopicId] = React.useState<string | null>(null);
  const headingRef = React.useRef<HTMLHeadingElement | null>(null);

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

  React.useEffect(() => {
    if (selectedSubject || selectedTopicId) {
      headingRef.current?.focus?.({ preventScroll: true });
    }
  }, [selectedSubject, selectedTopicId]);

  const subjectLabel = (id: CanonicalSubjectId) => subjectDisplayName(id, tSubject);

  const topicLabel = (topicId: string, fallback: string) => {
    // i18n-dynamic: topic ids come from the generated skill catalogue; t.has guards new slugs.
    const key = `topics.${topicId}`;
    return t.has(key as never) ? t(key as never) : fallback;
  };

  const openSkill = (subject: CanonicalSubjectId, topicId: string, skillId: string) => {
    const internalSlug = subjectToInternalTutorSlug(subject);
    const href = `/learner/stage/${internalSlug}?skillId=${encodeURIComponent(skillId)}`;
    if (onStartSkill) {
      onStartSkill({ subject, topicId, skillId, href });
      return;
    }
    router.push(href);
  };

  const readinessLineFor = (slug: string): { state?: string; line: string | null } => {
    const readiness = readinessByTutor?.get(slug);
    if (!readiness) return { line: null };
    const state = effectiveReadiness(readiness);
    const preparation = readiness.readinessV2?.preparation;
    const notReady = state === "unavailable" || state === "preparing";
    const placementDeferred = !!readiness.readinessV2?.reasons.includes("placement_deferred");
    const line =
      state === "practice_only"
        ? tr("practiceOnly")
        : notReady
          ? preparation
            ? tr(PREPARATION_STATUS_KEYS[preparation.status])
            : tr("notReadyAtLevel")
          : placementDeferred
            ? tr("placementDeferred")
            : readiness.nextLessonTitle
              ? readiness.nextBasis === "learner_evidence"
                ? tr("nextLesson", { title: readiness.nextLessonTitle })
                : tr("startsWith", { title: readiness.nextLessonTitle })
              : null;
    return { state, line };
  };

  const renderSubjectTile = (id: CanonicalSubjectId) => {
    const label = subjectLabel(id);
    const slug = subjectToInternalTutorSlug(id);
    const availState = availability ? tutorAvailabilityState(availability, slug) : undefined;
    const { state: readinessState, line: readinessLine } = readinessLineFor(slug);
    return (
      <button
        key={id}
        type="button"
        data-testid={`subject-tile-${id}`}
        data-subject={id}
        data-tutor-slug={slug}
        data-entitlement="unlocked"
        data-readiness={readinessState}
        data-availability={availState}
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
        {readinessLine ? <span className={styles.readinessLine}>{readinessLine}</span> : null}
      </button>
    );
  };

  const Container = embedded ? "div" : "main";
  const HeadingTag = embedded ? "h2" : "h1";
  const selectedTopicDisplay = selectedTopic ? topicLabel(selectedTopic.id, selectedTopic.label) : null;
  const selectedSlug = selectedSubject ? subjectToInternalTutorSlug(selectedSubject) : null;

  return (
    <Container
      className={embedded ? styles.rootEmbedded : styles.root}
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
          {!selectedTopic && selectedSlug ? (
            <Link
              href={`/learner/stages/${selectedSlug}`}
              data-testid={`subject-overview-${selectedSlug}`}
              className={styles.overviewLink}
              style={{ minHeight: `${T.geometry.target}px` }}
            >
              {t("subjectOverview")}
            </Link>
          ) : null}
        </div>
      ) : null}

      <header className={styles.header}>
        <HeadingTag ref={headingRef} tabIndex={-1} className={styles.heading}>
          {selectedTopicDisplay
            ? selectedTopicDisplay
            : selectedSubject
              ? subjectLabel(selectedSubject)
              : t("title")}
        </HeadingTag>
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
          {selectedTopic.skills.map((skill) => {
            const copy = localizedSkillCopy(skill, locale);
            return (
              <li
                key={skill.id}
                className={styles.skillCard}
                data-testid={`subject-skill-${skill.id}`}
                data-grade-band={skill.gradeBand}
              >
                <div className={styles.skillCopy}>
                  <h2 className={styles.skillTitle}>{copy.label}</h2>
                  {copy.summary ? <p className={styles.skillSummary}>{copy.summary}</p> : null}
                </div>
                <StageAction
                  actionId={`start-skill-${skill.id}`}
                  label={t("startSkillAria", { skill: copy.label })}
                  primary
                  minimumTarget={T.geometry.target}
                  onPress={() => openSkill(selectedSubject, selectedTopic.id, skill.id)}
                >
                  {t("startSkill")}
                </StageAction>
              </li>
            );
          })}
        </ul>
      ) : selectedSubject ? (
        topics.length > 0 ? (
          <div className={styles.topicGrid} data-testid="subjects-topic-grid">
            {topics.map((topic) => {
              const display = topicLabel(topic.id, topic.label);
              return (
                <button
                  key={topic.id}
                  type="button"
                  data-testid={`subject-topic-${topic.id}`}
                  data-topic={topic.id}
                  className={styles.topicButton}
                  style={{ minHeight: `${T.geometry.target}px` }}
                  onClick={() => setSelectedTopicId(topic.id)}
                >
                  <span>{display}</span>
                  <ChevronRight size={20} aria-hidden />
                </button>
              );
            })}
          </div>
        ) : (
          <p className={styles.subtitle}>{t("emptyTopic")}</p>
        )
      ) : (
        <>
          {visible.academic.length > 0 ? (
            <section aria-labelledby="subjects-core-heading">
              <h2 id="subjects-core-heading" className={styles.sectionHeading}>
                {t("coreHeading")}
              </h2>
              <div className={styles.subjectGrid} data-testid="subjects-core-grid">
                {visible.academic.map(renderSubjectTile)}
              </div>
            </section>
          ) : null}

          {visible.support.length > 0 ? (
            <section aria-labelledby="subjects-support-heading">
              <h2 id="subjects-support-heading" className={styles.sectionHeading}>
                {t("supportHeading")}
              </h2>
              <div className={styles.subjectGrid} data-testid="subjects-support-grid">
                {visible.support.map(renderSubjectTile)}
              </div>
            </section>
          ) : null}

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

          {!embedded ? (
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
          ) : null}
        </>
      )}
    </Container>
  );
}
