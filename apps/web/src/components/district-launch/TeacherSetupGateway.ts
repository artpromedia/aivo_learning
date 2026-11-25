// B12 read and write contracts are prospective. The existing BFF fails closed on
// unpublished routes. The client never substitutes roster membership for readiness.
export type TeachingScreen = "SA1" | "T1" | "T2" | "T3";
export type ClassWindow =
  | "School schedule"
  | "Morning instruction"
  | "Afternoon instruction";
export const windows: readonly ClassWindow[] = [
  "School schedule",
  "Morning instruction",
  "Afternoon instruction",
];
export type Discrepancy =
  | "missing_enrollment"
  | "extra_enrollment"
  | "assignment_mismatch";
export type EntryStatus = "unknown" | "pending" | "verified";

export interface Section {
  id: string;
  name: string;
  learners: { id: string; name: string }[];
}
export interface Campus {
  id: string;
  name: string;
}
export interface SchoolSetup {
  terms: string;
  rosterSource: string;
  revision: string;
  confirmed: boolean;
}
export interface DiscoveryWindow {
  start: string;
  end: string;
  timeZone: string;
}
export interface LearnerAuthority {
  learnerId: string;
  consent: EntryStatus;
  preparation: EntryStatus;
  discovery: "held" | "eligible" | "started";
  parentPolicy: "disabled" | "review" | "allowed" | "unknown";
  canRequestGuardian: boolean;
  canManageSupport: boolean;
  canReviewProfile: boolean;
}
export interface Readback {
  classId: string;
  termId: string;
  revision: string;
  preferenceRevision: string;
  label: string;
  window: ClassWindow;
  // These choices come from the school calendar. The client doesn't pick dates.
  scheduledWindows: Partial<Record<ClassWindow, DiscoveryWindow>>;
  status: "partial" | "mismatch" | "verified";
  openIssue: boolean;
  reviewerName: string | null;
  learners: LearnerAuthority[];
}
export interface Stage {
  current: string;
  run: string;
}
export interface TeacherSetupGateway {
  campuses(signal: AbortSignal): Promise<Campus[]>;
  schoolSetup(campus: string, signal: AbortSignal): Promise<SchoolSetup>;
  confirmSchool(campus: string, revision: string, key: string): Promise<void>;
  sections(signal: AbortSignal): Promise<Section[]>;
  readiness(classId: string, signal: AbortSignal): Promise<Readback>;
  savePreferences(
    snapshot: Readback,
    label: string,
    window: ClassWindow,
    key: string,
  ): Promise<void>;
  reportDiscrepancy(
    snapshot: Readback,
    category: Discrepancy,
    key: string,
  ): Promise<void>;
  stage(learnerId: string, signal: AbortSignal): Promise<Stage | null>;
}
export class TeachingServiceError extends Error {
  constructor(
    public readonly type:
      | "unavailable"
      | "denied"
      | "signin"
      | "changed"
      | "invalid"
      | "error",
    message: string,
  ) {
    super(message);
  }
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const text = (s: unknown): s is string =>
  typeof s === "string" && s.trim().length > 0;
const invalid = () =>
  new TeachingServiceError(
    "unavailable",
    "The service could not verify this record. Refresh to try again.",
  );
const slug = (v: string) => {
  if (!text(v) || v === "." || v === ".." || /[/\\?#\u0000-\u001f]/.test(v))
    throw invalid();
  return encodeURIComponent(v);
};
const b12 = (id: string) =>
  "/api/bff/family/api/family/teacher/classes/" + slug(id);
export function parseSections(raw: unknown): Section[] {
  if (!Array.isArray(raw)) throw invalid();
  const sections = new Map<string, Section>();
  const seen = new Map<string, Set<string>>();
  for (const row of raw) {
    if (
      !object(row) ||
      !["parent_invite", "classroom", "both"].includes(String(row.source))
    )
      throw invalid();
    if (row.source === "parent_invite") continue;
    if (
      !text(row.classroomId) ||
      !text(row.learnerId) ||
      !text(row.learnerName)
    )
      throw invalid();
    const id = row.classroomId;
    if (!sections.has(id)) {
      sections.set(id, {
        id,
        name: text(row.classroomName) ? row.classroomName : "Assigned section",
        learners: [],
      });
      seen.set(id, new Set());
    }
    const ids = seen.get(id)!;
    if (!ids.has(row.learnerId)) {
      sections
        .get(id)!
        .learners.push({ id: row.learnerId, name: row.learnerName });
      ids.add(row.learnerId);
    }
  }
  return [...sections.values()];
}
function level(v: unknown): EntryStatus {
  return v === "pending" || v === "verified" ? v : "unknown";
}
function parseReadback(raw: unknown, id: string): Readback {
  if (
    !object(raw) ||
    raw.classId !== id ||
    !text(raw.termId) ||
    !text(raw.revision) ||
    !text(raw.preferenceRevision) ||
    !["verified", "mismatch", "partial"].includes(String(raw.status)) ||
    typeof raw.openIssue !== "boolean" ||
    !Array.isArray(raw.learners)
  )
    throw invalid();
  const choices: Readback["scheduledWindows"] = {};
  if (object(raw.scheduledWindows))
    for (const key of windows) {
      const w = raw.scheduledWindows[key];
      if (
        object(w) &&
        text(w.start) &&
        text(w.end) &&
        text(w.timeZone) &&
        Date.parse(w.start) < Date.parse(w.end)
      ) {
        choices[key] = { start: w.start, end: w.end, timeZone: w.timeZone };
      }
    }
  const learners = raw.learners.map((v): LearnerAuthority => {
    if (!object(v) || !text(v.learnerId)) throw invalid();
    return {
      learnerId: v.learnerId,
      consent: level(v.consent),
      preparation: level(v.preparation),
      discovery:
        v.discovery === "eligible" || v.discovery === "started"
          ? v.discovery
          : "held",
      parentPolicy:
        v.parentPolicy === "disabled" ||
        v.parentPolicy === "review" ||
        v.parentPolicy === "allowed"
          ? v.parentPolicy
          : "unknown",
      canRequestGuardian: v.canRequestGuardian === true,
      canManageSupport: v.canManageSupport === true,
      canReviewProfile: v.canReviewProfile === true,
    };
  });
  if (new Set(learners.map((l) => l.learnerId)).size !== learners.length)
    throw invalid();
  return {
    classId: id,
    termId: raw.termId,
    revision: raw.revision,
    preferenceRevision: raw.preferenceRevision,
    label: text(raw.label) ? raw.label : "",
    window: windows.includes(raw.window as ClassWindow)
      ? (raw.window as ClassWindow)
      : "School schedule",
    scheduledWindows: choices,
    status: raw.status as Readback["status"],
    openIssue: raw.openIssue,
    reviewerName: text(raw.reviewerName) ? raw.reviewerName : null,
    learners,
  };
}
async function request(
  fetcher: typeof fetch,
  path: string,
  init: RequestInit = {},
): Promise<unknown> {
  const response = await fetcher(path, {
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    ...init,
  });
  switch (response.status) {
    case 401:
      throw new TeachingServiceError(
        "signin",
        "Sign in with the staff account assigned to this school.",
      );
    case 403:
      throw new TeachingServiceError(
        "denied",
        "Your account does not have access to this workspace.",
      );
    case 404:
    case 405:
    case 501:
    case 503:
      throw new TeachingServiceError(
        "unavailable",
        "This record or service is currently unavailable.",
      );
    case 409:
    case 410:
      throw new TeachingServiceError(
        "changed",
        "The assignment or term changed. Refresh before continuing.",
      );
    case 400:
    case 422:
      throw new TeachingServiceError(
        "invalid",
        "Check the selected section and values, then try again.",
      );
  }
  if (!response.ok)
    throw new TeachingServiceError(
      "error",
      "The service could not complete the request. Try again.",
    );
  return response.json();
}
const mutation = (method: string, body: object, key?: string): RequestInit => ({
  method,
  headers: {
    "Content-Type": "application/json",
    ...(key ? { "Idempotency-Key": key } : {}),
  },
  body: JSON.stringify(body),
});
export function createTeacherGateway(
  fetcher: typeof fetch,
): TeacherSetupGateway {
  return {
    async campuses(signal) {
      const raw = await request(
        fetcher,
        "/api/bff/identity/api/school/assignments",
        { signal },
      );
      if (!object(raw) || !Array.isArray(raw.assignments)) throw invalid();
      return raw.assignments.map((a) => {
        if (!object(a) || !text(a.schoolId)) throw invalid();
        return {
          id: a.schoolId,
          name: text(a.schoolName) ? a.schoolName : "Assigned school",
        };
      });
    },
    async schoolSetup(campus, signal) {
      const raw = await request(
        fetcher,
        "/api/bff/identity/api/school/launch/setup?schoolId=" + slug(campus),
        { signal },
      );
      if (
        !object(raw) ||
        !text(raw.terms) ||
        !text(raw.rosterSource) ||
        !text(raw.revision) ||
        typeof raw.confirmed !== "boolean"
      ) {
        throw invalid();
      }
      return {
        terms: raw.terms,
        rosterSource: raw.rosterSource,
        revision: raw.revision,
        confirmed: raw.confirmed,
      };
    },
    async confirmSchool(campus, revision, key) {
      const raw = await request(
        fetcher,
        "/api/bff/identity/api/school/launch/setup/confirm?schoolId=" + slug(campus),
        mutation("POST", { expectedRevision: revision }, key),
      );
      if (!object(raw) || !text(raw.revision) || raw.confirmed !== true) {
        throw invalid();
      }
    },
    async sections(signal) {
      return parseSections(
        await request(fetcher, "/api/bff/family/api/teacher/roster", {
          signal,
        }),
      );
    },
    async readiness(id, signal) {
      const path = b12(id) + "/readiness";
      const first = await request(fetcher, path, { signal });
      const result = parseReadback(first, id);
      let cursor = object(first) ? first.nextCursor : null;
      const cursors = new Set<string>();
      const ids = new Set(result.learners.map((l) => l.learnerId));
      while (cursor != null) {
        if (!text(cursor) || cursors.has(cursor) || cursors.size >= 100)
          throw invalid();
        cursors.add(cursor);
        const page = await request(
          fetcher,
          path + "?" + new URLSearchParams({ termId: result.termId, cursor }),
          { signal },
        );
        const next = parseReadback(page, id);
        if (
          next.termId !== result.termId ||
          next.revision !== result.revision ||
          next.status !== result.status ||
          next.openIssue !== result.openIssue
        ) {
          throw new TeachingServiceError(
            "changed",
            "The class changed while loading. Refresh its current roster.",
          );
        }
        for (const learner of next.learners) {
          if (ids.has(learner.learnerId)) throw invalid();
          ids.add(learner.learnerId);
          result.learners.push(learner);
        }
        cursor = object(page) ? page.nextCursor : null;
      }
      return result;
    },
    async savePreferences(s, label, window, key) {
      const displayLabel = label.trim();
      if (
        !displayLabel ||
        displayLabel.length > 60 ||
        !windows.includes(window) ||
        (window !== "School schedule" && !s.scheduledWindows[window])
      )
        throw new TeachingServiceError(
          "invalid",
          "Enter a 1–60 character name and select an available discovery window.",
        );
      const result = await request(
        fetcher,
        b12(s.classId) + "/setup-preferences",
        mutation(
          "PATCH",
          {
            termId: s.termId,
            expectedRevision: s.preferenceRevision,
            idempotencyKey: key,
            displayLabel,
            proposedDiscoveryWindow:
              window === "School schedule" ? null : s.scheduledWindows[window],
          },
          key,
        ),
      );
      if (
        !object(result) ||
        !text(result.preferenceId) ||
        !text(result.revision)
      )
        throw invalid();
    },
    async reportDiscrepancy(s, category, key) {
      if (
        s.openIssue ||
        ![
          "missing_enrollment",
          "extra_enrollment",
          "assignment_mismatch",
        ].includes(category)
      )
        throw new TeachingServiceError(
          "changed",
          "Refresh to see the current school review.",
        );
      const result = await request(
        fetcher,
        b12(s.classId) + "/roster-discrepancies",
        mutation(
          "POST",
          {
            termId: s.termId,
            category,
            observedRosterRevision: s.revision,
            idempotencyKey: key,
          },
          key,
        ),
      );
      if (
        !object(result) ||
        !text(result.receiptId) ||
        result.classId !== s.classId ||
        result.status !== "open"
      )
        throw invalid();
    },
    async stage(id, signal) {
      const raw = await request(
        fetcher,
        "/api/bff/assessment/api/assessments/onboarding/stages",
        {
          ...mutation("POST", { learnerIds: [id] }),
          signal,
        },
      );
      if (
        !object(raw) ||
        !Array.isArray(raw.stages) ||
        !Array.isArray(raw.unavailable)
      )
        throw invalid();
      if (raw.unavailable.includes(id)) return null;
      const matches = raw.stages.filter((r) => object(r) && r.learnerId === id);
      if (
        matches.length !== 1 ||
        !text(matches[0].onboardingStage) ||
        !text(matches[0].baselineRunState)
      )
        throw invalid();
      return {
        current: matches[0].onboardingStage,
        run: matches[0].baselineRunState,
      };
    },
  };
}
export const defaultTeachingGateway = createTeacherGateway((...args) =>
  fetch(...args),
);
