/**
 * Mobile-local client for the revision-safe curriculum routes
 * (docs/curriculum-classroom-alignment/CONTRACT.md §1–§3).
 *
 * Same BFF transport as the shared `@/lib/api` layer; it lives here so the
 * native teacher screen can read the additive contract fields (`revision`,
 * `validatedRevision`, `source`, per-objective anchors and statuses) without
 * editing the web-owned teacher curriculum client. Every parser fails closed:
 * a response without a well-formed `revision` reports "no revision
 * capability", never a guessed one.
 */
import type { Result } from "@/lib/contracts/types";
import type { CurriculumVersionSummary, CurriculumVersionUnit } from "@/lib/api";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { fetchWithDeadline, READ_TIMEOUT_MS, timeoutError } from "@/lib/api/wire/timeout";
import { viaService, viaServiceWrite } from "@/lib/api/wire/transport";

export type DraftRevision = { id: string; number: number; hash: string; savedAt: string };
export type FieldDiff = { path: string; label: string; mine: string | null; theirs: string | null };

export type ExtractionStatus = "full" | "partial" | "unreadable" | "unknown";
export type SourceCoverage = { unitsRead: number | null; unitsTotal: number | null; unit: "page" | "sheet" | "char" };
export type SourceInfo = {
  documentId: string | null;
  fileName: string | null;
  extraction: {
    status: ExtractionStatus;
    origin: "text" | "ocr" | "none";
    coverage: SourceCoverage | null;
    omitted: Array<{ label: string; reason: string }>;
  };
};
export type SourceAnchor = { label: string; page: number | null; locator: string | null };

type WireObjective = CurriculumVersionUnit["objectives"][number];
export type RevisionObjective = WireObjective & {
  sourceAnchor?: SourceAnchor | null;
  catalogueStatus?: string;
  skillMatchStatus?: string;
  teacherConstraints?: string[];
};
export type RevisionUnit = Omit<CurriculumVersionUnit, "objectives"> & {
  termLabel?: string | null;
  sourceAnchor?: SourceAnchor | null;
  objectives: RevisionObjective[];
};

export type CurriculumVersionDetail = {
  version: CurriculumVersionSummary & Record<string, unknown>;
  units: RevisionUnit[];
  assignments: Array<Record<string, unknown>>;
  /** null = the backend has no revision capability (legacy behaviour applies). */
  revision: DraftRevision | null;
  validatedRevision: number | null;
  /** null = the backend sent no source-fidelity block. */
  source: SourceInfo | null;
};

export type RevisionConflict = {
  message: string;
  currentRevision: DraftRevision;
  /** null = the server sent no diff; the client computes one from `stored`. */
  diff: FieldDiff[] | null;
  /** The stored content, when the 409 carried it. */
  stored: { title: string | null; units: RevisionUnit[] } | null;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseRevision(v: unknown): DraftRevision | null {
  if (!isRecord(v)) return null;
  const id = str(v.id);
  const number = num(v.number);
  if (!id || number === null) return null;
  return { id, number, hash: str(v.hash) ?? "", savedAt: str(v.savedAt) ?? "" };
}

export function parseAnchor(v: unknown): SourceAnchor | null {
  if (!isRecord(v)) return null;
  const label = str(v.label);
  if (!label) return null;
  return { label, page: num(v.page), locator: str(v.locator) };
}

export function parseSourceInfo(v: unknown): SourceInfo | null {
  if (!isRecord(v) || !isRecord(v.extraction)) return null;
  const ex = v.extraction;
  const status = ex.status === "full" || ex.status === "partial" || ex.status === "unreadable" ? ex.status : "unknown";
  const origin = ex.origin === "text" || ex.origin === "ocr" ? ex.origin : "none";
  const cov = isRecord(ex.coverage) ? ex.coverage : null;
  const unit = cov && (cov.unit === "page" || cov.unit === "sheet" || cov.unit === "char") ? cov.unit : null;
  const omitted = Array.isArray(ex.omitted)
    ? ex.omitted.filter(isRecord).map((o) => ({ label: str(o.label) ?? "", reason: str(o.reason) ?? "" }))
    : [];
  return {
    documentId: str(v.documentId),
    fileName: str(v.fileName),
    extraction: {
      status,
      origin,
      coverage: cov && unit ? { unitsRead: num(cov.unitsRead), unitsTotal: num(cov.unitsTotal), unit } : null,
      omitted,
    },
  };
}

const unitsOf = (v: unknown): RevisionUnit[] => (Array.isArray(v) ? (v as RevisionUnit[]) : []);

type DetailWire = {
  version?: CurriculumVersionSummary & Record<string, unknown>;
  units?: unknown;
  assignments?: Array<Record<string, unknown>>;
  revision?: unknown;
  validatedRevision?: unknown;
  source?: unknown;
};

function adaptDetail(w: DetailWire | null): CurriculumVersionDetail | null {
  if (!w?.version) return null;
  return {
    version: w.version,
    units: unitsOf(w.units),
    assignments: Array.isArray(w.assignments) ? w.assignments : [],
    revision: parseRevision(w.revision),
    validatedRevision: num(w.validatedRevision),
    source: parseSourceInfo(w.source),
  };
}

const unavailable = <T,>(message: string): Promise<Result<T>> =>
  Promise.resolve({
    status: "error" as const,
    error: { code: "FAMILY_SERVICE_UNAVAILABLE", message, ref: "AIVO-CURR-503" },
  });

const versionPath = (versionId: string) => `/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}`;

/** Version detail WITH the contract's additive fields (same route as api.getCurriculumVersion). */
export const getCurriculumVersionDetail = (versionId: string) =>
  viaService<DetailWire, CurriculumVersionDetail | null>(
    "family",
    versionPath(versionId),
    adaptDetail,
    () => unavailable<CurriculumVersionDetail | null>("This version is unavailable right now."),
  );

export type SavedContent = {
  revision: DraftRevision;
  validatedRevision: number | null;
  version: (CurriculumVersionSummary & Record<string, unknown>) | null;
  units: RevisionUnit[];
};

/**
 * ONE atomic write (title + units + objectives), compare-and-set on
 * `expectedRevision`. A 200 that does not name the revision it wrote is an
 * error here: the client must never acknowledge a revision it was not told.
 */
export async function saveCurriculumVersionContent(
  versionId: string,
  body: { expectedRevision: number; title?: string; units: Array<Record<string, unknown>> },
): Promise<Result<SavedContent>> {
  const r = await viaServiceWrite<
    { ok?: boolean; revision?: unknown; validatedRevision?: unknown; version?: CurriculumVersionSummary & Record<string, unknown>; units?: unknown },
    SavedContent | null
  >(
    "family",
    `${versionPath(versionId)}/content`,
    { method: "PUT", body },
    (w) => {
      const revision = w?.ok ? parseRevision(w.revision) : null;
      if (!revision) return null;
      return { revision, validatedRevision: num(w?.validatedRevision), version: w?.version ?? null, units: unitsOf(w?.units) };
    },
    () => unavailable<SavedContent | null>("The draft couldn't be saved."),
  );
  if (r.status === "success" && !r.data) {
    return { status: "error", error: { code: "REVISION_MISSING", message: "The draft couldn't be saved.", ref: "AIVO-CURR-REV" } };
  }
  return r as Result<SavedContent>;
}

export type ValidatedStandards = {
  validated: number;
  valid: number;
  invalid: number;
  catalogueAvailable: boolean;
  revision: DraftRevision | null;
  validatedRevision: number | null;
};

export const validateCurriculumStandardsAtRevision = (versionId: string, expectedRevision: number) =>
  viaServiceWrite<
    { validated?: number; valid?: number; invalid?: number; catalogueAvailable?: boolean; revision?: unknown; validatedRevision?: unknown },
    ValidatedStandards | null
  >(
    "family",
    `${versionPath(versionId)}/validate-standards`,
    { method: "POST", body: { expectedRevision } },
    (w) =>
      typeof w?.validated === "number"
        ? {
            validated: w.validated,
            valid: w.valid ?? 0,
            invalid: w.invalid ?? 0,
            catalogueAvailable: w.catalogueAvailable !== false,
            revision: parseRevision(w.revision),
            validatedRevision: num(w.validatedRevision),
          }
        : null,
    () => unavailable<ValidatedStandards | null>("Standards couldn't be verified right now."),
  );

export type PublishInput = {
  expectedRevision: number;
  learnerIds?: string[];
  classroomId?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  changeSummary?: string;
  acceptUnverifiedStandards?: boolean;
};
export type PublishedVersion = { published: boolean; status: string; assignmentIds: string[]; effectiveFrom: string };

/** Publish bound to the revision the teacher acknowledged (409 on mismatch). */
export const publishCurriculumVersionAtRevision = (versionId: string, input: PublishInput) =>
  viaServiceWrite<
    { published?: boolean; status?: string; assignmentIds?: string[]; effectiveFrom?: string },
    PublishedVersion | null
  >(
    "family",
    `${versionPath(versionId)}/publish`,
    { method: "POST", body: input },
    (w) =>
      w?.published
        ? { published: true, status: w.status ?? "ACTIVE", assignmentIds: w.assignmentIds ?? [], effectiveFrom: w.effectiveFrom ?? "" }
        : null,
    () => unavailable<PublishedVersion | null>("Publishing failed — nothing was changed."),
  );

/** A 409 `revision_conflict` body, or null when the error is anything else. */
export function parseRevisionConflict(error: Result<unknown>["error"] | undefined): RevisionConflict | null {
  const d = error?.details;
  if (!isRecord(d) || d.code !== "revision_conflict") return null;
  const currentRevision = parseRevision(d.currentRevision);
  if (!currentRevision) return null;
  const diff = Array.isArray(d.diff)
    ? d.diff.filter(isRecord).map((row) => ({
        path: str(row.path) ?? "",
        label: str(row.label) ?? str(row.path) ?? "",
        mine: str(row.mine),
        theirs: str(row.theirs),
      }))
    : null;
  const stored = Array.isArray(d.units)
    ? { title: isRecord(d.version) ? str(d.version.title) : null, units: unitsOf(d.units) }
    : null;
  return { message: str(d.error) ?? error?.message ?? "", currentRevision, diff, stored };
}

export type ObjectiveSource = { anchor: SourceAnchor; excerpt: string; source: SourceInfo | null };
/** Stable code for "this goal has no recorded source passage" (the route's 404). */
export const NO_SOURCE_ANCHOR = "no_source_anchor";

/**
 * Source excerpt for one objective. Read directly (not through viaService) so
 * the 404 body's `code` survives: "no source anchor" is a server verdict and
 * must stay distinguishable from an outage. The excerpt is untrusted plain
 * text — callers render it inert.
 */
export async function getCurriculumObjectiveSource(versionId: string, objectiveId: string): Promise<Result<ObjectiveSource>> {
  const outcome = await fetchWithDeadline(
    apiUrl(`/api/bff/family${versionPath(versionId)}/objectives/${encodeURIComponent(objectiveId)}/source`),
    { headers: { accept: "application/json", ...authHeaders() } },
    { timeoutMs: READ_TIMEOUT_MS, retry: true },
  );
  if (outcome.kind === "timeout") return { status: "error", error: timeoutError() };
  if (outcome.kind !== "response") {
    return { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Could not reach the service.", ref: "AIVO-SVC-502" } };
  }
  const res = outcome.res;
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const code = res.status === 404 && body?.code === NO_SOURCE_ANCHOR ? NO_SOURCE_ANCHOR : `SVC_${res.status}`;
    return { status: "error", error: { code, message: str(body?.error) ?? "Source unavailable", ref: `AIVO-SVC-${res.status}` } };
  }
  const anchor = parseAnchor(body?.anchor);
  const excerpt = str(body?.excerpt);
  if (!anchor || excerpt === null) {
    return { status: "error", error: { code: "SVC_PARSE", message: "Source unavailable", ref: "AIVO-SVC-PARSE" } };
  }
  return { status: "success", data: { anchor, excerpt, source: parseSourceInfo(body?.source) } };
}
