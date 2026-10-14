import { and, desc, eq, sql } from "drizzle-orm";
import {
  assessmentAttempts,
  assessmentResponses,
  consents,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  curriculumSources,
  learners,
  lessonSessions,
  selectGoverningRevision,
} from "@aivo/db";
import {
  isPurposeActive,
  purposesForConsentType,
  type SubjectEntryDiagnostic,
} from "@aivo/aivo-intelligence-contracts";
import { canonicalSubjectKey } from "@aivo/scoring";
import { canAccessLearner } from "../lib/learner-access.js";

export const ENTRY_VERSION = "subject-entry/1";
const TYPE = "SUBJECT_ENTRY";

/** Work-sample prompts, NOT calibrated items or diagnostic instruments. */
export const ENTRY_CONSTRUCTS: Readonly<
  Record<string, { construct: string; task: string; rubric: string[] }>
> = {
  math: {
    construct: "mathematical reasoning",
    task: "Choose a problem related to today's objective. Write or dictate the problem and show one way you would start it. Explain a step in words or symbols.",
    rubric: ["strategy", "reasoning", "independence"],
  },
  reading: {
    construct: "text comprehension (not decoding or fluency)",
    task: "Choose a short text related to today's objective. Read it or have it read aloud, name the text, and tell one idea with evidence from it.",
    rubric: ["textual evidence", "meaning", "access method"],
  },
  writing: {
    construct: "composition (not handwriting or spelling)",
    task: "Write or dictate two connected ideas about this topic.",
    rubric: ["idea development", "organization", "expression"],
  },
  science: {
    construct: "scientific explanation",
    task: "Make a prediction about this topic and explain what observation could test it.",
    rubric: ["prediction", "observable evidence", "reasoning"],
  },
  "social-studies": {
    construct: "historical and civic reasoning",
    task: "Describe a viewpoint about this topic and one source you would check.",
    rubric: ["perspective", "source awareness", "reasoning"],
  },
  coding: {
    construct: "algorithmic reasoning (not executable-code correctness)",
    task: "Describe a short sequence of instructions for this goal and how you would check it.",
    rubric: ["sequencing", "test case", "debugging explanation"],
  },
  speech: {
    construct: "functional communication (not articulation or diagnosis)",
    task: "Use your usual communication method to express a need or idea about this activity. A partner may transcribe your message.",
    rubric: ["message intent", "communication mode", "support required"],
  },
  social: {
    construct: "SEL situation reasoning (not emotion correctness or diagnosis)",
    task: "Describe a possible feeling or choice in a situation about this topic. There is no wrong feeling.",
    rubric: ["perspective", "strategy options", "self-expression"],
  },
  geography: {
    construct: "spatial explanation",
    task: "Describe a place, location, or route related to this topic and a clue that helps you locate it.",
    rubric: ["spatial relationship", "location evidence", "representation"],
  },
  music: {
    construct:
      "musical pattern description (not pitch, hearing or motor performance)",
    task: "Describe or transcribe a simple musical pattern related to this topic, or describe a change you notice in it.",
    rubric: ["pattern representation", "contrast", "access mode"],
  },
  "physical-education": {
    construct: "safe movement planning (not physical capacity)",
    task: "Describe a safe seated or standing way to approach this activity. Do not try any movement that hurts or needs help you do not have.",
    rubric: ["safety awareness", "adaptation", "support required"],
  },
  "world-languages": {
    construct: "meaning expression in the target language (not accent)",
    task: "Write or dictate a short message in the lesson's target language and explain its intended meaning.",
    rubric: ["communicative meaning", "language context", "support required"],
  },
  engineering: {
    construct: "design reasoning",
    task: "Describe a design for this goal, one constraint, and how you would test the design.",
    rubric: ["design choice", "constraint", "test plan"],
  },
  "executive-function": {
    construct: "task planning (not clinical executive-function diagnosis)",
    task: "Break this activity into two small steps and name a support that could help you begin.",
    rubric: ["sequencing", "self-selected support", "start plan"],
  },
  art: {
    construct: "creative intention (not aesthetic correctness)",
    task: "Describe or transcribe an idea for something you would create about this topic and one choice you would make.",
    rubric: ["intention", "creative choice", "expression mode"],
  },
  life: {
    construct:
      "functional routine planning (not independent-living certification)",
    task: "Describe two steps in a safe everyday routine related to this goal and where you would ask for help.",
    rubric: ["routine sequence", "safety", "support awareness"],
  },
};

function refuse(code: string, statusCode = 409): never {
  throw Object.assign(new Error(code), { statusCode, code });
}

/** Check current relationship, consent and governing profile on EVERY write. */
export async function entryContext(
  db: any,
  caller: any,
  sessionId: string,
  now = new Date(),
) {
  const [session] = await db
    .select()
    .from(lessonSessions)
    .where(eq(lessonSessions.id, sessionId))
    .limit(1);
  if (!session) refuse("session_not_found", 404);
  const [learner] = await db
    .select()
    .from(learners)
    .where(
      and(
        eq(learners.id, session.learnerId),
        eq(learners.tenantId, session.tenantId),
      ),
    )
    .limit(1);
  if (!learner || !(await canAccessLearner(db, caller, learner)))
    refuse("session_not_found", 404);
  const revision = await selectGoverningRevision(db, {
    tenantId: learner.tenantId,
    learnerId: learner.id,
  });
  const [consent] = await db
    .select()
    .from(consents)
    .where(
      and(
        eq(consents.tenantId, learner.tenantId),
        eq(consents.subjectId, learner.id),
        eq(consents.consentType, "child_data_collection"),
      ),
    )
    .orderBy(desc(consents.createdAt), desc(consents.id))
    .limit(1);
  if (
    !consent ||
    !consent.granted ||
    consent.revokedAt ||
    !isPurposeActive(
      {
        purpose:
          consent.purpose ?? purposesForConsentType(consent.consentType)[0],
        granted: consent.granted,
        effectiveFrom: (
          consent.effectiveFrom ?? consent.createdAt
        ).toISOString(),
        ...(consent.effectiveUntil
          ? { effectiveUntil: consent.effectiveUntil.toISOString() }
          : {}),
      } as any,
      now.toISOString(),
    )
  )
    refuse("consent_required");
  if (
    (consent.purpose ?? purposesForConsentType(consent.consentType)[0]) !==
    "runtime-personalization"
  )
    refuse("consent_required");
  const contract = session.sessionData?.lessonShell?.instructionContract;
  if (
    !revision ||
    revision.guardianReviewStatus === "changes_requested" ||
    !contract ||
    revision.id !== contract.scope?.profileRevision?.id ||
    consent.id !== contract.scope?.consent?.id ||
    contract.learnerId !== learner.id ||
    contract.tenantId !== learner.tenantId
  )
    refuse("instruction_context_changed");
  const objectiveId = contract.scope.curriculum.objectiveId;
  const [objective] = await db
    .select()
    .from(curriculumUnitObjectives)
    .where(eq(curriculumUnitObjectives.id, objectiveId))
    .limit(1);
  const subject = canonicalSubjectKey(contract.subject);
  const [unit] = await db
    .select()
    .from(curriculumVersionUnits)
    .where(
      eq(
        curriculumVersionUnits.id,
        objective?.unitId ?? contract.scope.curriculum.unitId,
      ),
    )
    .limit(1);
  const [version] = await db
    .select()
    .from(curriculumVersions)
    .where(
      eq(
        curriculumVersions.id,
        unit?.versionId ?? contract.scope.curriculum.versionId,
      ),
    )
    .limit(1);
  const [source] = version
    ? await db
        .select()
        .from(curriculumSources)
        .where(eq(curriculumSources.id, version.sourceId))
        .limit(1)
    : [];
  if (
    !version ||
    !source ||
    version.status !== "PUBLISHED" ||
    source.verificationStatus !== "verified" ||
    (version.effectiveFrom &&
      version.effectiveFrom > now.toISOString().slice(0, 10)) ||
    (version.effectiveTo &&
      version.effectiveTo < now.toISOString().slice(0, 10)) ||
    (version.tenantId && version.tenantId !== learner.tenantId) ||
    (source.tenantId && source.tenantId !== learner.tenantId) ||
    objective?.unitId !== contract.scope.curriculum.unitId ||
    unit?.versionId !== contract.scope.curriculum.versionId ||
    canonicalSubjectKey(version.subject) !== subject ||
    canonicalSubjectKey(session.subject) !== subject
  )
    refuse("curriculum_context_changed");
  const specification = subject ? ENTRY_CONSTRUCTS[subject] : null;
  if (!objective || !specification) refuse("entry_construct_unavailable");
  return {
    session,
    learner,
    contract,
    objective,
    subject,
    specification,
    revision,
    consent,
  };
}

export function entryWire(attempt: any): SubjectEntryDiagnostic {
  const m = attempt.metadata;
  return {
    ...m.descriptor,
    attemptId: attempt.id,
    status: attempt.status,
    evidenceKind: m.submittedEvidenceKind ?? m.descriptor.evidenceKind,
    measurement:
      attempt.status === "COMPLETED" ? "provisional" : "not_assessed",
    pendingReview: attempt.status === "COMPLETED",
    exactGradeEquivalent: null,
  };
}

export async function startEntryDiagnostic(
  db: any,
  caller: any,
  sessionId: string,
) {
  return db.transaction(async (tx: any) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`entry:${sessionId}`}))`,
    );
    const c = await entryContext(tx, caller, sessionId);
    const prior = await tx
      .select()
      .from(assessmentAttempts)
      .where(
        and(
          eq(assessmentAttempts.tenantId, c.learner.tenantId),
          eq(assessmentAttempts.learnerId, c.learner.id),
          eq(assessmentAttempts.type, TYPE),
        ),
      )
      .orderBy(desc(assessmentAttempts.createdAt));
    const own = prior.find(
      (p: any) =>
        p.metadata?.lessonSessionId === sessionId &&
        p.metadata?.profileRevisionId === c.revision.id &&
        p.metadata?.consentId === c.consent.id,
    );
    if (own) return entryWire(own);
    const descriptor = {
      version: ENTRY_VERSION,
      subject: c.subject,
      construct: c.specification.construct,
      prompt: c.specification.task,
      objective: c.objective.objectiveText,
      evidenceKind: "direct_task_performance",
      responseMode: "text_or_partner_transcription",
      accommodationRule:
        "Read-aloud, AAC and partner transcription may preserve this construct. Record assistance; never infer decoding, pitch, motor or diagnostic scores from these responses.",
      rubric: c.specification.rubric,
      uncertainty: "unquantified",
      boundedInstruction: true,
    };
    const [attempt] = await tx
      .insert(assessmentAttempts)
      .values({
        tenantId: c.learner.tenantId,
        learnerId: c.learner.id,
        type: TYPE,
        mode: "OBSERVATIONAL",
        status: "IN_PROGRESS",
        startedAt: new Date(),
        metadata: {
          version: ENTRY_VERSION,
          lessonSessionId: sessionId,
          profileRevisionId: c.revision.id,
          consentId: c.consent.id,
          descriptor,
          submittedBy: caller.sub,
        },
        curriculumSource: "published_curriculum",
        curriculumVersionId: c.contract.scope.curriculum.versionId,
        curriculumObjectiveIds: [c.objective.id],
        curriculumProvenance: {
          contractDigest: c.contract.digest,
          construct: c.specification.construct,
          rubricVersion: ENTRY_VERSION,
        },
      })
      .returning();
    return entryWire(attempt);
  });
}

export async function respondEntryDiagnostic(
  db: any,
  caller: any,
  attemptId: string,
  input: {
    work: string;
    assistance: "independent" | "partner_transcribed" | "supported";
  },
) {
  return db.transaction(async (tx: any) => {
    const [attempt] = await tx
      .select()
      .from(assessmentAttempts)
      .where(
        and(
          eq(assessmentAttempts.id, attemptId),
          eq(assessmentAttempts.type, TYPE),
        ),
      )
      .for("update");
    if (!attempt) refuse("attempt_not_found", 404);
    const c = await entryContext(tx, caller, attempt.metadata.lessonSessionId);
    if (
      attempt.tenantId !== c.learner.tenantId ||
      attempt.learnerId !== c.learner.id ||
      attempt.metadata.profileRevisionId !== c.revision.id ||
      attempt.metadata.consentId !== c.consent.id
    )
      refuse("instruction_context_changed");
    if (attempt.status === "COMPLETED") return entryWire(attempt);
    // The API cannot verify independence; this remains an attributed observation.
    const learnerAuthored =
      caller.role === "LEARNER" &&
      (caller.sub === c.learner.userId || caller.sub === c.learner.id);
    const evidenceKind =
      learnerAuthored || input.assistance === "partner_transcribed"
        ? "direct_task_performance"
        : "adult_report";
    await tx
      .insert(assessmentResponses)
      .values({
        attemptId,
        questionId: `${ENTRY_VERSION}:${c.subject}`,
        domain: c.subject,
        response: {
          work: input.work,
          assistance:
            !learnerAuthored && input.assistance === "independent"
              ? "supported"
              : input.assistance,
          submittedBy: caller.sub,
          evidenceKind,
          responseSource: learnerAuthored
            ? "learner"
            : input.assistance === "partner_transcribed"
              ? "partner_transcription"
              : "adult_observation",
          independence: "unverified",
          reviewStatus: "pending",
          rubric: c.specification.rubric,
        },
        correct: null,
        confidence: null,
        curriculumObjectiveId: c.objective.id,
      });
    const [completed] = await tx
      .update(assessmentAttempts)
      .set({
        status: "COMPLETED",
        completedAt: new Date(),
        metadata: { ...attempt.metadata, submittedEvidenceKind: evidenceKind },
      })
      .where(eq(assessmentAttempts.id, attemptId))
      .returning();
    return entryWire(completed);
  });
}
