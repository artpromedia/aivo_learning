import { killSwitchEnvVar, readBooleanFromSource } from "@aivo/feature-flags";
import {
  NOVA_CANONICAL_SKILLS,
  NOVA_PROPOSED_TOPICS,
  NOVA_TOPIC_FAMILY_DEFINITIONS,
  getTutorShell,
  generateTeachingSegment,
  proposedTopicTeachingSpec,
  resolveMathTopic,
  topicTeachingSpec,
} from "@aivo/lesson-shell";
import type { TeachingSegment } from "@aivo/lesson-shell/client";
import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { TeacherPageHeader, TeacherStatePanel } from "@/components/teacher/ui/TeacherPage";
import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { TeachingPreviewClient, type PreviewTopic } from "@/components/teacher/teaching-preview/TeachingPreviewClient";
import { resolveWebTenantFlags } from "@/server/services/tenant-flags";

/**
 * Static Teacher Teaching Preview (`/teacher/teaching-preview`).
 *
 * Security & rollout guarantees:
 *   - Requires authenticated `teacher` role (`requireRole(["teacher"])` redirects
 *     anonymous callers to `/signin` and renders `RoleDenied` for non-teachers).
 *   - Honors tenant-resolved `flags.teacherTeachingPreview` (`AIVO_FEATURE_TEACHER_TEACHING_PREVIEW`)
 *     and live break-glass `AIVO_KILL_TEACHER_TEACHING_PREVIEW` kill switch.
 *   - Completely independent of `teacherWillTeachPreview` (`AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW`).
 *   - Renders strictly from deterministic `@aivo/lesson-shell` static fixtures
 *     with ZERO live learner PII, roster, or database reads.
 */
export default async function TeacherTeachingPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string }>;
}) {
  const { user, allowed } = await requireRole(["teacher"]);
  if (!allowed) return <RoleDenied user={user} />;

  const killed = readBooleanFromSource(
    process.env as Record<string, string | undefined>,
    killSwitchEnvVar("teacherTeachingPreview"),
    false,
  );
  const flags = await resolveWebTenantFlags(user.tenantId);
  const t = await getTranslations("teacher.teachingPreview");

  if (!flags.teacherTeachingPreview || killed) {
    return (
      <TeacherSurface className="max-w-5xl space-y-5">
        <TeacherPageHeader title={t("title")} description={t("subtitle")} />
        <TeacherStatePanel kind="denied" title={t("disabledTitle")} body={t("disabledBody")} />
      </TeacherSurface>
    );
  }

  const topics: PreviewTopic[] = [
    ...NOVA_CANONICAL_SKILLS.map((skill) => ({
      id: skill.canonicalSkillId,
      code: `${skill.canonicalSkillId} ${skill.mapKey}`,
      label: skill.label,
      grade: skill.grade,
      family: skill.family,
      kind: skill.kind,
      proposed: false,
      evidence: {
        mapped: skill.mapped,
        compiled: skill.compiled,
        semanticallyValidated: skill.semanticallyValidated,
        renderedWeb: skill.renderedWeb,
        renderedNative: skill.renderedNative,
        previewJourney: skill.previewJourney,
        learnerJourney: skill.learnerJourney,
      },
    })),
    ...NOVA_PROPOSED_TOPICS.map((topic) => ({
      id: topic.id,
      code: topic.id,
      label: topic.focus.replaceAll("_", " "),
      grade: "Proposed",
      family: topic.family,
      kind: topic.kind,
      proposed: true,
      evidence: {
        mapped: false,
        compiled: true,
        semanticallyValidated: true,
        renderedWeb: true,
        renderedNative: true,
        previewJourney: "passed" as const,
        learnerJourney: "blocked_backend" as const,
      },
    })),
  ];
  const { topic: selectedId } = await searchParams;
  const selected = topics.find((topic) => topic.id === selectedId) ?? null;
  let segment: TeachingSegment | null = null;
  if (selected) {
    const spec = selected.proposed
      ? proposedTopicTeachingSpec(NOVA_PROPOSED_TOPICS.find((topic) => topic.id === selected.id)!)
      : (() => {
          const skill = NOVA_CANONICAL_SKILLS.find((item) => item.canonicalSkillId === selected.id);
          const row = skill ? resolveMathTopic([skill.mapKey]) : null;
          return row ? topicTeachingSpec(row) : null;
        })();
    if (spec) segment = generateTeachingSegment(spec, { segmentId: `nova-preview:${selected.id}` });
  }
  const tutor = getTutorShell("nova");
  if (!tutor) throw new Error("Nova tutor shell is not registered");

  return <TeacherSurface className="max-w-7xl space-y-5">
    <TeacherPageHeader title={t("title")} description={t("subtitle")} />
    <TeachingPreviewClient topics={topics} families={NOVA_TOPIC_FAMILY_DEFINITIONS} selected={selected} segment={segment} tutor={tutor} />
  </TeacherSurface>;
}
