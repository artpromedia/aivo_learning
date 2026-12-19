import styles from "@/app/learner/inner-pages.module.css";
import { learnerStageEnabled } from "@/server/services/learner-stage-config";
import { redirect } from "next/navigation";
import { getCurrentUser, getSession } from "@/lib/auth/session";
import { getDb } from "@/server/db/client";
import { hasSpeechCaptureConsent } from "@/server/services/compliance/consent";
import { isWebTenantFlagEnabled, resolveWebTenantFlags } from "@/server/services/tenant-flags";
import { canSeeInfrastructureDiagnostics } from "@/lib/lesson-shell/attemptSync";
import { readTodayStageTarget } from "@/lib/lesson-shell/today-launch";
import { LearnerStageHost } from "@/components/learner/stage/LearnerStageHost";
import { KStageClient } from "@/components/learner/kindergarten/KStageClient";
import { KStageSwitch } from "@/components/learner/kindergarten/KStageSwitch";
import { isPlainLessonEntry } from "@/components/learner/kindergarten/stageRouting";
import { resolveSubjectSkillId } from "@/components/learner/subjects/skill-id-resolver";

/**
 * The learner tutor stage — the Adaptive Lesson Shell (design handoff
 * specs/01). Tapping a tutor never lands on a bare chat input: the shell
 * prepares a structured six-stage lesson (or an explicit setup state)
 * through the lesson-shell runtime. `?mode=homework` opens the same tutor's
 * shell in homework mode (intake-first, guardrails on).
 *
 * K2: a learner whose planning band is K (tutor-svc's eligibility route —
 * the same canonical context / planning band the open resolves) gets the
 * kindergarten stage (`KStageClient`: server-projected steps, server-scored
 * answers, adult-reviewed summatives) instead; everyone else — and homework
 * mode — keeps the lesson shell unchanged.
 */
const RESUME_ID = /^[A-Za-z0-9_-]{8,80}$/;

export default async function TutorStagePage({
  params,
  searchParams,
}: {
  params: Promise<{ tutorId: string }>;
  searchParams: Promise<{ mode?: string; holidayItem?: string; intakeId?: string; assignmentId?: string; assignmentVersion?: string; topic?: string; graphSkillId?: string; skillId?: string; resume?: string; lessonId?: string; objectiveId?: string; taskOccurrenceId?: string; commandId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { tutorId } = await params;
  const query = await searchParams;
  const { mode, holidayItem, intakeId, assignmentId, assignmentVersion, topic, graphSkillId, skillId, resume } = query;
  const todayTarget = readTodayStageTarget(query, { learnerId: user.id, tenantId: user.tenantId });
  // ADR-003 §1 / AIVO-P1-14: real microphone capture on speak steps requires
  // BOTH the org flag AND a recorded per-learner speech-capture consent — the
  // general onboarding consent does not cover recording a child's voice.
  // Either missing → the honest practice mode (say it out loud + tap
  // attestation; nothing on screen pretends to record).
  const [flags, whyLessonPanel] = await Promise.all([
    resolveWebTenantFlags(user.tenantId),
    isWebTenantFlagEnabled(user.tenantId, "whyLessonPanel"),
  ]);
  let speechCaptureConsented = false;
  if (flags.stageRealSpeechCapture && user.tenantId) {
    const db = await getDb();
    speechCaptureConsented = await hasSpeechCaptureConsent(db, user.tenantId, user.id);
  }
  // D01 §1: infrastructure diagnostics (session / attempt / receipt / outbox
  // identifiers) render ONLY for SUPPORT / PLATFORM_ADMIN — decided here from
  // the session's own role and, under "View As", the impersonating admin's
  // role. A learner or family session never receives the flag.
  const session = await getSession();
  const infrastructureDiagnostics = canSeeInfrastructureDiagnostics({
    role: user.role,
    impersonatorRole: session?.impersonator?.role ?? null,
  });
  const resumeSessionId = todayTarget && !todayTarget.invalid ? resume : typeof resume === "string" && RESUME_ID.test(resume) ? resume : undefined;
  const openTopic = typeof topic === "string" && topic.trim() ? topic.trim().slice(0, 200) : undefined;
  const explicitGraphSkillId = typeof graphSkillId === "string" && graphSkillId.trim() ? graphSkillId.trim().slice(0, 200) : undefined;
  const targetGraphSkillId = explicitGraphSkillId
    ? (resolveSubjectSkillId(tutorId, explicitGraphSkillId) ?? explicitGraphSkillId)
    : resolveSubjectSkillId(tutorId, skillId);
  const lessonShell = (
    <LearnerStageHost
      learnerStageV1={await learnerStageEnabled(session)}
      learnerId={user.id}
      scoringActor={user.tenantId && session ? { actorId: session.impersonator?.userId ?? session.userId, actorRole: user.role, tenantId: user.tenantId } : undefined}
      tutorSlug={tutorId}
      mode={mode === "homework" ? "homework" : "lesson"}
      realSpeechCapture={flags.stageRealSpeechCapture && speechCaptureConsented}
      infrastructureDiagnostics={infrastructureDiagnostics}
      // Syllabus-sync S1: full "Same goal, different path" panel. Off (or no
      // server descriptor) → the legacy WhyLessonChip renders verbatim.
      whyLessonPanel={whyLessonPanel}
      classroomLiveSessions={flags.classroomLiveSessions}
      // Syllabus-sync WS11: a holiday-card launch pins the parent-approved
      // item; the SERVER validates plan state — a bad/paused id surfaces as
      // an honest error, never a silent normal lesson.
      holidayPlanItemId={flags.holidayPlans && holidayItem ? holidayItem : undefined}
      // D05: deep links carry the entry provenance — a confirmed homework
      // intake or a teacher assignment at the version the client showed.
      intakeId={intakeId}
      assignmentId={assignmentId}
      assignmentVersion={assignmentVersion ? Number(assignmentVersion) : undefined}
      entrySource={intakeId ? "homework_upload" : assignmentId ? "teacher_assigned" : undefined}
      openTopic={openTopic}
      graphSkillId={targetGraphSkillId}
      // The launcher's "keep going" deep link. Shape-checked here; the SERVER
      // decides whether it is this learner's resumable session for this tutor.
      resumeSessionId={resumeSessionId}
      todayTarget={todayTarget}
      unifiedStudioEnabled={process.env.NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO === "true"}
    />
  );
  // K2: only a plain lesson launch asks the K switch; homework mode, any
  // deep-linked assignment / intake / holiday item, an exact resume of a
  // saved lesson-shell session, and a targeted topic or graph-skill link
  // (O3) stay on the lesson shell, which teaches what the link names.
  const parsedAssignmentVersion =
    assignmentVersion && Number.isInteger(Number(assignmentVersion)) ? Number(assignmentVersion) : undefined;
  const plainLesson = !todayTarget && isPlainLessonEntry({
    mode,
    holidayItem,
    intakeId,
    assignmentId,
    resumeSessionId,
    openTopic,
    graphSkillId: targetGraphSkillId,
  });
  return (
    <div className={styles.page}>
      {plainLesson ? (
        <KStageSwitch
          learnerId={user.id}
          tutorKey={tutorId}
          assignmentId={assignmentId}
          assignmentVersion={parsedAssignmentVersion}
          kStage={
            <KStageClient
              learnerId={user.id}
              tutorKey={tutorId}
              assignmentId={assignmentId}
              assignmentVersion={parsedAssignmentVersion}
              learnerName={user.name ?? undefined}
              homeHref="/learner"
            />
          }
          fallback={lessonShell}
        />
      ) : (
        lessonShell
      )}
    </div>
  );
}
