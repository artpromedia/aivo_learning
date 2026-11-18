import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { validTimeZone } from "@aivo/aivo-intelligence-contracts";
export interface LearnerDayContext {
  version: "learner-day-context/v1";
  learnerId: string;
  timezone: string;
  timezoneSource: string;
  availableMinutes: number | null;
  restDays: string[];
  offlineDays: string[];
  truncated: boolean;
  assignments: Array<{
    id: string;
    assignmentId: string;
    version: number;
    title: string;
    subject: string;
    objectiveSnapshot?: Record<string, unknown> | null;
    dueAt: string | null;
    minutes: number | null;
    required: boolean;
  }>;
  completedAssignments?: Array<{
    id: string;
    assignmentId: string;
    version: number;
    title: string;
    subject: string;
    sessionId?: string | null;
    completionId?: string | null;
    completedAt: string;
  }>;
  completed: Array<{
    id: string;
    completedAt: string;
    minutes: number | null;
    taskOccurrenceId?: string | null;
    assignmentId?: string | null;
    assignmentVersion?: number | null;
    tutorSlug?: string | null;
    objectiveId?: string | null;
    completionId?: string | null;
  }>;
  /**
   * E2 project milestones (additive; absent from older family-svc builds →
   * treated as none). One next milestone per active project, never required.
   */
  projectWork: Array<{
    id: string;
    projectId: string;
    milestoneId: string;
    projectTitle: string;
    title: string;
    minutes: number | null;
    dueAt: string | null;
    required: false;
  }>;
}

const PROJECT_WORK_ID = /^project-milestone:[0-9a-f-]{36}:[0-9a-f-]{36}$/i;
/** Reuse the BFF's session-bound service auth; no supplied learner/parent id grants scope. */
export async function readDayContext(): Promise<LearnerDayContext | null> {
  const base = serviceBaseUrl("family");
  if (!base) return null;
  try {
    const { getSession } = await import("@/lib/auth/session");
    const { mintServiceToken } = await import("@/lib/services/auth");
    const session = await getSession();
    if (!session) return null;
    const token = session.accessToken ?? (await mintServiceToken(session));
    if (!token) return null;
    const response = await fetch(
      buildUpstreamUrl(base, ["api", "family", "learner", "day-context"], ""),
      {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const data = await response.json();
    if (
      data.version !== "learner-day-context/v1" ||
      !validTimeZone(data.timezone) ||
      !Array.isArray(data.assignments) ||
      !Array.isArray(data.completed) ||
      data.assignments.length > 100 ||
      data.completed.length > 200 ||
      !(
        data.availableMinutes === null ||
        (Number.isInteger(data.availableMinutes) &&
          data.availableMinutes >= 0 &&
          data.availableMinutes <= 1440)
      )
    )
      return null;
    if (
      !Array.isArray(data.restDays) ||
      !Array.isArray(data.offlineDays) ||
      [...data.restDays, ...data.offlineDays].some(
        (d: unknown) => typeof d !== "string" || d.length > 32,
      )
    )
      return null;
    const minutes = (m: unknown) =>
      m === null || (typeof m === "number" && Number.isFinite(m) && m > 0);
    if (
      data.assignments.some(
        (a: any) =>
          !a ||
          typeof a.id !== "string" ||
          typeof a.assignmentId !== "string" ||
          typeof a.title !== "string" ||
          typeof a.subject !== "string" ||
          !Number.isInteger(a.version) ||
          a.version < 1 ||
          !minutes(a.minutes) ||
          !(a.dueAt === null || Number.isFinite(Date.parse(a.dueAt))),
      )
    )
      return null;
    if (
      data.completed.some(
        (c: any) =>
          !c ||
          typeof c.id !== "string" ||
          !Number.isFinite(Date.parse(c.completedAt)) ||
          !minutes(c.minutes),
      )
    )
      return null;
    const completedAssignments = Array.isArray(data.completedAssignments)
      ? data.completedAssignments.filter(
          (a: any) =>
            a &&
            typeof a.id === "string" &&
            typeof a.assignmentId === "string" &&
            Number.isInteger(a.version) &&
            a.version >= 1 &&
            typeof a.title === "string" &&
            typeof a.subject === "string" &&
            Number.isFinite(Date.parse(a.completedAt)),
        )
      : [];
    const projectWork = data.projectWork ?? [];
    if (
      !Array.isArray(projectWork) ||
      projectWork.length > 50 ||
      projectWork.some(
        (w: any) =>
          !w ||
          typeof w.id !== "string" ||
          !PROJECT_WORK_ID.test(w.id) ||
          w.id !== `project-milestone:${w.projectId}:${w.milestoneId}` ||
          typeof w.title !== "string" ||
          typeof w.projectTitle !== "string" ||
          w.required !== false ||
          !minutes(w.minutes) ||
          !(w.dueAt === null || Number.isFinite(Date.parse(w.dueAt))),
      )
    )
      return null;
    return { ...data, completedAssignments, projectWork };
  } catch {
    return null;
  }
}
