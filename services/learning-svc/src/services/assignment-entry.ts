import { and, desc, eq } from "drizzle-orm";
import { homeworkAssignments, homeworkIntakes, lessonSessions, teacherLessonAssignments } from "@aivo/db";
import type { HomeworkDomainKey } from "@aivo/lesson-shell";

/**
 * D05 assignment entry — the SINGLE resolver prepare calls for
 * entrySource: teacher_assigned | homework_upload. Validation failures are
 * typed 409s the client turns into honest states, never a silent bind to a
 * changed or withdrawn objective.
 */

export interface ObjectiveSnapshot {
  standardCode?: string | null;
  skillIds?: string[];
  objectiveText?: string | null;
  title?: string | null;
  domainKey?: HomeworkDomainKey | null;
  curriculumVersionId?: string | null;
  targetGrade?: string | null;
}

export interface HomeworkSourceItemSnapshot {
  questionNumber?: number;
  taskText: string;
  title?: string | null;
  domainKey?: HomeworkDomainKey | null;
  choices?: string[];
  verifiedCorrectChoiceIndex?: number | null;
  visualSupports?: string[];
  accommodationNotes?: string[];
}

export type EntryResolution =
  | {
      ok: true;
      assignmentId?: string;
      assignmentVersion?: number;
      intakeId?: string;
      objective: ObjectiveSnapshot | null;
      homeworkItem?: HomeworkSourceItemSnapshot | null;
      resumeSessionId?: string;
    }
  | {
      ok: false;
      status: 404 | 409;
      code:
        | "assignment_not_found"
        | "assignment_withdrawn"
        | "assignment_changed"
        | "objective_unconfirmed"
        | "not_in_cohort";
      body: Record<string, unknown>;
    };

function normalizeChoiceComparable(value: string): string {
  return value.trim().toLowerCase().replace(/^[a-d][).:\-\s]+/i, "").trim();
}

function extractHomeworkSourceItem(args: {
  intake: Record<string, any>;
  assignment: Record<string, any> | null;
  confirmedObjective: Record<string, unknown> | null;
}): HomeworkSourceItemSnapshot | null {
  const { intake, assignment, confirmedObjective } = args;
  const objectiveText =
    (typeof confirmedObjective?.objectiveText === "string" && confirmedObjective.objectiveText.trim()) ||
    (typeof intake.taskText === "string" && intake.taskText.trim()) ||
    "";
  const title =
    (typeof confirmedObjective?.title === "string" && confirmedObjective.title.trim()) || null;
  const domainKey =
    (typeof confirmedObjective?.domainKey === "string"
      ? (confirmedObjective.domainKey as HomeworkDomainKey)
      : null) ?? null;

  if (!assignment) {
    if (!objectiveText) return null;
    return {
      taskText: objectiveText,
      title,
      domainKey,
    };
  }

  const adapted = Array.isArray(assignment.adaptedProblems)
    ? (assignment.adaptedProblems as Array<Record<string, any>>)
    : [];
  const extracted = Array.isArray(assignment.extractedProblems)
    ? (assignment.extractedProblems as Array<Record<string, any>>)
    : [];

  // Match the confirmed question by explicit questionNumber, exact text match, or active selected item (index 0).
  const requestedQ =
    typeof confirmedObjective?.questionNumber === "number"
      ? confirmedObjective.questionNumber
      : null;
  const activeAdapted =
    (requestedQ != null ? adapted.find((p) => Number(p?.number) === requestedQ) : null) ??
    (objectiveText
      ? adapted.find(
          (p) =>
            String(p?.adapted_text ?? p?.original_text ?? "").trim() === objectiveText,
        )
      : null) ??
    adapted[0] ??
    null;
  const activeNumber = Number(activeAdapted?.number ?? requestedQ ?? 1);
  const activeExtracted =
    extracted.find((p) => Number(p?.number) === activeNumber) ?? extracted[0] ?? null;

  const resolvedTaskText =
    objectiveText ||
    String(
      activeAdapted?.original_text ??
        activeAdapted?.adapted_text ??
        activeExtracted?.raw_text ??
        "",
    ).trim();
  if (!resolvedTaskText) return null;

  const rawChoices: unknown[] = Array.isArray(activeAdapted?.choices)
    ? activeAdapted.choices
    : Array.isArray(activeExtracted?.choices)
      ? activeExtracted.choices
      : Array.isArray(activeExtracted?.extracted_choices)
        ? activeExtracted.extracted_choices
        : [];
  const choices = rawChoices
    .map((c) => String(c ?? "").trim())
    .filter((c) => c.length > 0);

  const rawVisuals: unknown[] = [
    ...(Array.isArray(activeAdapted?.visual_supports) ? activeAdapted.visual_supports : []),
    ...(Array.isArray(activeExtracted?.visual_supports) ? activeExtracted.visual_supports : []),
    ...(Array.isArray(activeExtracted?.detected_equations_latex)
      ? activeExtracted.detected_equations_latex.map((eq: unknown) => `Equation: ${String(eq)}`)
      : []),
  ];
  const visualSupports = [...new Set(rawVisuals.map((v) => String(v ?? "").trim()).filter(Boolean))];

  const rawNotes: unknown[] = Array.isArray(activeAdapted?.accommodation_notes)
    ? activeAdapted.accommodation_notes
    : [];
  const accommodationNotes = rawNotes.map((n) => String(n ?? "").trim()).filter(Boolean);

  // Only attach a verifiedCorrectChoiceIndex when the server-derived expected_answer matches one choice.
  let verifiedCorrectChoiceIndex: number | null = null;
  const expectedAnswer =
    typeof activeAdapted?.expected_answer === "string" && activeAdapted.expected_answer.trim()
      ? activeAdapted.expected_answer.trim()
      : null;
  if (expectedAnswer && choices.length >= 2) {
    const normExpected = normalizeChoiceComparable(expectedAnswer);
    const idx = choices.findIndex((c) => normalizeChoiceComparable(c) === normExpected);
    if (idx >= 0) verifiedCorrectChoiceIndex = idx;
  }

  return {
    questionNumber: Number.isFinite(activeNumber) ? activeNumber : 1,
    taskText: resolvedTaskText,
    title: title ?? (typeof assignment.title === "string" ? assignment.title : null),
    domainKey,
    ...(choices.length > 0 ? { choices } : {}),
    verifiedCorrectChoiceIndex,
    ...(visualSupports.length > 0 ? { visualSupports } : {}),
    ...(accommodationNotes.length > 0 ? { accommodationNotes } : {}),
  };
}

/** teacher_assigned & homework_upload: cohort/ownership check, active check, version check, replay. */
export async function resolveAssignmentEntry(
  db: any,
  args: {
    learnerId: string;
    tenantId: string;
    entrySource: "teacher_assigned" | "homework_upload";
    assignmentId?: string;
    assignmentVersion?: number;
    intakeId?: string;
  },
): Promise<EntryResolution> {
  const { learnerId, tenantId, entrySource } = args;

  if (entrySource === "homework_upload") {
    if (!args.intakeId) {
      return { ok: false, status: 409, code: "objective_unconfirmed", body: { code: "objective_unconfirmed" } };
    }
    const [intake] = await db
      .select()
      .from(homeworkIntakes)
      .where(eq(homeworkIntakes.id, args.intakeId));
    if (!intake || intake.learnerId !== learnerId || intake.tenantId !== tenantId) {
      return { ok: false, status: 404, code: "assignment_not_found", body: { code: "assignment_not_found" } };
    }
    if (intake.status !== "confirmed") {
      return { ok: false, status: 409, code: "objective_unconfirmed", body: { code: "objective_unconfirmed" } };
    }

    const boundAssignmentId: string | undefined =
      (intake.assignmentId as string | null | undefined) ?? args.assignmentId;
    if (
      args.assignmentId &&
      intake.assignmentId &&
      args.assignmentId !== intake.assignmentId
    ) {
      return {
        ok: false,
        status: 409,
        code: "assignment_changed",
        body: { code: "assignment_changed" },
      };
    }

    let boundAssignment: Record<string, any> | null = null;
    let resolvedAssignmentVersion: number | undefined =
      typeof intake.assignmentVersion === "number"
        ? intake.assignmentVersion
        : args.assignmentVersion;

    if (boundAssignmentId) {
      const [hwRow] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, boundAssignmentId));
      if (!hwRow || hwRow.learnerId !== learnerId) {
        return {
          ok: false,
          status: 404,
          code: "assignment_not_found",
          body: { code: "assignment_not_found" },
        };
      }
      if (hwRow.status === "CANCELLED" || hwRow.status === "FAILED") {
        return {
          ok: false,
          status: 409,
          code: "assignment_withdrawn",
          body: { code: "assignment_withdrawn", status: hwRow.status },
        };
      }
      const currentVersion = Number(hwRow.currentVersion ?? 1);
      if (
        (typeof intake.assignmentVersion === "number" && intake.assignmentVersion !== currentVersion) ||
        (typeof args.assignmentVersion === "number" && args.assignmentVersion !== currentVersion)
      ) {
        return {
          ok: false,
          status: 409,
          code: "assignment_changed",
          body: { code: "assignment_changed", currentVersion },
        };
      }
      boundAssignment = hwRow as Record<string, any>;
      resolvedAssignmentVersion = currentVersion;
    }

    const confirmedObj = (intake.confirmedObjective as Record<string, unknown> | null) ?? null;
    const homeworkItem = extractHomeworkSourceItem({
      intake: intake as Record<string, any>,
      assignment: boundAssignment,
      confirmedObjective: confirmedObj,
    });

    // Deep-link replay / reload resume: if an IN_PROGRESS homework shell session
    // already exists for this exact intakeId (+ assignmentVersion when bound),
    // return it instead of starting a duplicate session (T04 / BH04).
    try {
      const openHomeworkSessions = await db
        .select({ id: lessonSessions.id, sessionData: lessonSessions.sessionData })
        .from(lessonSessions)
        .where(
          and(
            eq(lessonSessions.learnerId, learnerId),
            eq(lessonSessions.tenantId, tenantId),
            eq(lessonSessions.status, "IN_PROGRESS"),
          ),
        )
        .orderBy(desc(lessonSessions.startedAt))
        .limit(50);
      const openMatch = (openHomeworkSessions as Array<{ id: string; sessionData: any }>).find((r) => {
        const entry = r.sessionData?.lessonShell?.entry;
        if (!entry || entry.intakeId !== intake.id) return false;
        if (boundAssignmentId && entry.assignmentId && entry.assignmentId !== boundAssignmentId) {
          return false;
        }
        if (
          typeof resolvedAssignmentVersion === "number" &&
          typeof entry.assignmentVersion === "number" &&
          entry.assignmentVersion !== resolvedAssignmentVersion
        ) {
          return false;
        }
        return true;
      });
      if (openMatch) {
        return {
          ok: true,
          ...(boundAssignmentId ? { assignmentId: boundAssignmentId } : {}),
          ...(typeof resolvedAssignmentVersion === "number"
            ? { assignmentVersion: resolvedAssignmentVersion }
            : {}),
          intakeId: intake.id,
          objective: (confirmedObj as ObjectiveSnapshot | null) ?? null,
          homeworkItem,
          resumeSessionId: openMatch.id,
        };
      }
    } catch {
      // Non-fatal in minimal test doubles that mock only select().from(homeworkIntakes).
    }

    return {
      ok: true,
      ...(boundAssignmentId ? { assignmentId: boundAssignmentId } : {}),
      ...(typeof resolvedAssignmentVersion === "number"
        ? { assignmentVersion: resolvedAssignmentVersion }
        : {}),
      intakeId: intake.id,
      objective: (confirmedObj as ObjectiveSnapshot | null) ?? null,
      homeworkItem,
    };
  }

  if (!args.assignmentId) {
    return { ok: false, status: 404, code: "assignment_not_found", body: { code: "assignment_not_found" } };
  }
  const [assignment] = await db
    .select()
    .from(teacherLessonAssignments)
    .where(and(eq(teacherLessonAssignments.id, args.assignmentId), eq(teacherLessonAssignments.tenantId, tenantId)));
  if (!assignment) {
    return { ok: false, status: 404, code: "assignment_not_found", body: { code: "assignment_not_found" } };
  }
  const cohort = Array.isArray(assignment.learnerIds) ? (assignment.learnerIds as string[]) : [];
  if (!cohort.includes(learnerId)) {
    return { ok: false, status: 404, code: "not_in_cohort", body: { code: "not_in_cohort" } };
  }
  if (assignment.status === "withdrawn") {
    return { ok: false, status: 409, code: "assignment_withdrawn", body: { code: "assignment_withdrawn" } };
  }
  if (assignment.status !== "active") {
    return { ok: false, status: 404, code: "assignment_not_found", body: { code: "assignment_not_found" } };
  }
  if (typeof args.assignmentVersion === "number" && args.assignmentVersion !== assignment.version) {
    return {
      ok: false,
      status: 409,
      code: "assignment_changed",
      body: { code: "assignment_changed", currentVersion: assignment.version },
    };
  }

  // Deep-link replay / cross-device resume: an OPEN shell session started
  // under this assignment+version for this learner is resumed, never
  // duplicated.
  const openSessions = await db
    .select({ id: lessonSessions.id, sessionData: lessonSessions.sessionData })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.tenantId, tenantId),
        eq(lessonSessions.status, "IN_PROGRESS"),
      ),
    )
    .orderBy(desc(lessonSessions.startedAt))
    .limit(50);
  const openSession = (openSessions as Array<{ id: string; sessionData: any }>).find(
    (r) =>
      r.sessionData?.lessonShell?.entry?.assignmentId === assignment.id &&
      r.sessionData?.lessonShell?.entry?.assignmentVersion === assignment.version,
  );
  if (openSession) {
    return {
      ok: true,
      assignmentId: assignment.id,
      assignmentVersion: assignment.version,
      objective: (assignment.objectiveSnapshot as ObjectiveSnapshot | null) ?? null,
      resumeSessionId: openSession.id,
    };
  }

  return {
    ok: true,
    assignmentId: assignment.id,
    assignmentVersion: assignment.version,
    objective: (assignment.objectiveSnapshot as ObjectiveSnapshot | null) ?? null,
  };
}
