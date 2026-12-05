/**
 * Teacher curriculum workspace — revision-bound authoring client
 * (docs/curriculum-classroom-alignment/CONTRACT.md §1–§3, §6).
 *
 * Split module (like planning-assistant.ts): the workspace components import
 * these functions DIRECTLY. Every wire field the contract adds is optional on
 * the wire, so each parser is capability-gated: an absent field becomes
 * `null` / `undefined` ("the server did not say"), never a default that reads
 * as success. Unknown enum values are passed through as strings — the UI
 * renders them neutral.
 */
import type { Result } from "../contracts/types";
import { apiUrl, authHeaders } from "./wire/base";
import { fetchWithDeadline, READ_TIMEOUT_MS, timeoutError } from "./wire/timeout";
import { viaService, viaServiceWrite } from "./wire/transport";

const FAMILY = "family";

async function down<T>(message: string): Promise<Result<T>> {
  return {
    status: "error",
    error: { code: "FAMILY_SERVICE_UNAVAILABLE", message, ref: "AIVO-CURR-503" },
  };
}

type Wire = Record<string, unknown>;
const isObj = (v: unknown): v is Wire => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/* ------------------------------ §1 revisions ----------------------------- */

export interface DraftRevision {
  id: string;
  number: number;
  hash: string;
  savedAt: string;
}

export interface FieldDiff {
  path: string;
  label: string;
  mine: string | null;
  theirs: string | null;
}

/** null when the server sent no usable revision (capability absent). */
export function parseDraftRevision(v: unknown): DraftRevision | null {
  if (!isObj(v)) return null;
  const number = num(v.number);
  if (number === null || !Number.isInteger(number)) return null;
  const hash = str(v.hash) ?? "";
  return {
    id: str(v.id) ?? (hash || `r${number}`),
    number,
    hash,
    savedAt: str(v.savedAt) ?? "",
  };
}

function parseFieldDiff(v: unknown): FieldDiff[] {
  if (!Array.isArray(v)) return [];
  const text = (x: unknown): string | null => (x === null || x === undefined ? null : String(x));
  return v.filter(isObj).map((d) => ({
    path: String(d.path ?? ""),
    label: String(d.label ?? d.path ?? ""),
    mine: text(d.mine),
    theirs: text(d.theirs),
  }));
}

/* --------------------------- §2 source fidelity -------------------------- */

/** Known values: "full" | "partial" | "unreadable" | "unknown" (forward-open). */
export type ExtractionStatus = string;

export interface ExtractionInfo {
  status: ExtractionStatus;
  /** "text" | "ocr" | "none" (forward-open) — a filename is never source text. */
  origin: string;
  coverage: { unitsRead: number | null; unitsTotal: number | null; unit: string } | null;
  omitted: Array<{ label: string; reason: string }>;
}

export interface SourceInfo {
  documentId: string | null;
  fileName: string | null;
  extraction: ExtractionInfo;
}

export interface SourceAnchor {
  label: string;
  page: number | null;
  locator: string | null;
}

export function parseExtraction(v: unknown): ExtractionInfo | null {
  if (!isObj(v)) return null;
  const coverage = isObj(v.coverage)
    ? {
        unitsRead: num(v.coverage.unitsRead),
        unitsTotal: num(v.coverage.unitsTotal),
        unit: str(v.coverage.unit) ?? "",
      }
    : null;
  return {
    status: str(v.status) ?? "unknown",
    origin: str(v.origin) ?? "",
    coverage,
    omitted: Array.isArray(v.omitted)
      ? v.omitted.filter(isObj).map((o) => ({ label: String(o.label ?? ""), reason: String(o.reason ?? "") }))
      : [],
  };
}

export function parseSourceInfo(v: unknown): SourceInfo | null {
  if (!isObj(v)) return null;
  const extraction = parseExtraction(v.extraction);
  if (!extraction) return null;
  return { documentId: str(v.documentId), fileName: str(v.fileName), extraction };
}

/** undefined = the field is absent (capability off); null = "no anchor". */
export function parseSourceAnchor(v: unknown): SourceAnchor | null | undefined {
  if (v === undefined) return undefined;
  if (!isObj(v)) return null;
  const label = str(v.label);
  if (!label) return null;
  return { label, page: num(v.page), locator: str(v.locator) };
}

/* ------------------------------ version detail --------------------------- */

export interface TeacherCurriculumStandard {
  id: string;
  code: string;
  framework: string | null;
  validationStatus: string;
  validationEvidence: Record<string, unknown>;
}

export interface TeacherCurriculumObjective {
  id: string;
  orderIndex: number;
  text: string;
  requirement: string;
  cognitiveLevel: string | null;
  confidence: number | null;
  standards: TeacherCurriculumStandard[];
  /** undefined = not reported by this backend. */
  sourceAnchor: SourceAnchor | null | undefined;
  /** "valid" | "invalid" | "pending" | "unknown" (forward-open); undefined = not reported. */
  catalogueStatus: string | undefined;
  /** "matched" | "needs_review" | "unmatched" | "unknown" (forward-open); undefined = not reported. */
  skillMatchStatus: string | undefined;
  /** undefined = not reported. */
  teacherConstraints: string[] | undefined;
}

export interface TeacherCurriculumUnit {
  id: string;
  termNumber: number;
  orderIndex: number;
  title: string;
  durationWeeks: number;
  topics: string[];
  vocabulary: string[];
  pacingStart: string | null;
  pacingEnd: string | null;
  confidence: number | null;
  /** Stated by the source; undefined = not reported. */
  termLabel: string | null | undefined;
  startDate: string | null | undefined;
  endDate: string | null | undefined;
  objectives: TeacherCurriculumObjective[];
}

export interface LineageAssignment {
  id: string;
  scopeType: string;
  scopeId: string;
  scopeName: string | null;
  status: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
}

export interface VersionLineage {
  supersedesVersionId: string | null;
  supersededByVersionId: string | null;
  publishedAt: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  assignments: LineageAssignment[];
}

export interface TeacherCurriculumVersion extends Record<string, unknown> {
  id: string;
  title: string;
  subject: string;
  gradeLevel: string | null;
  academicYear: string | null;
  status: string;
  versionNumber: number;
}

export interface MappingAttention {
  needsConfirmation: number;
  objectiveIds: string[];
}

export interface TeacherCurriculumDetail {
  version: TeacherCurriculumVersion;
  units: TeacherCurriculumUnit[];
  /** null = this backend does not expose draft revisions. */
  revision: DraftRevision | null;
  validatedRevision: number | null;
  /** null = not reported. */
  source: SourceInfo | null;
  readOnly: boolean;
  /** null = not reported. */
  lineage: VersionLineage | null;
  /** DV2 / AG3: null = not reported by this backend. */
  mappingAttention: MappingAttention | null;
  /** DV2 / AG3: standard codes not verified against the standards catalogue. */
  unverifiedStandards: string[];
}

export function parseMappingAttention(v: unknown): MappingAttention | null {
  if (!isObj(v)) return null;
  const needsConfirmation = num(v.needsConfirmation);
  if (needsConfirmation === null) return null;
  const objectiveIds = Array.isArray(v.objectiveIds)
    ? v.objectiveIds.map(String).filter((id) => id.length > 0)
    : [];
  return { needsConfirmation, objectiveIds };
}

function parseStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map(String).map((s) => s.trim()).filter((s) => s.length > 0);
}

const optString = (o: Wire, key: string): string | null | undefined =>
  key in o ? str(o[key]) : undefined;

export function parseUnits(v: unknown): TeacherCurriculumUnit[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).map((u, ui) => ({
    id: String(u.id ?? ""),
    termNumber: num(u.termNumber) ?? 1,
    orderIndex: num(u.orderIndex) ?? ui,
    title: String(u.title ?? ""),
    durationWeeks: num(u.durationWeeks) ?? 1,
    topics: Array.isArray(u.topics) ? u.topics.map(String) : [],
    vocabulary: Array.isArray(u.vocabulary) ? u.vocabulary.map(String) : [],
    pacingStart: str(u.pacingStart),
    pacingEnd: str(u.pacingEnd),
    confidence: num(u.confidence),
    termLabel: optString(u, "termLabel"),
    startDate: optString(u, "startDate"),
    endDate: optString(u, "endDate"),
    objectives: (Array.isArray(u.objectives) ? u.objectives : []).filter(isObj).map((o, oi) => ({
      id: String(o.id ?? ""),
      orderIndex: num(o.orderIndex) ?? oi,
      text: String(o.text ?? ""),
      requirement: String(o.requirement ?? "required"),
      cognitiveLevel: str(o.cognitiveLevel),
      confidence: num(o.confidence),
      standards: (Array.isArray(o.standards) ? o.standards : []).filter(isObj).map((s) => ({
        id: String(s.id ?? ""),
        code: String(s.code ?? ""),
        framework: str(s.framework),
        validationStatus: String(s.validationStatus ?? ""),
        validationEvidence: isObj(s.validationEvidence) ? s.validationEvidence : {},
      })),
      sourceAnchor: parseSourceAnchor(o.sourceAnchor),
      catalogueStatus: typeof o.catalogueStatus === "string" ? o.catalogueStatus : undefined,
      skillMatchStatus: typeof o.skillMatchStatus === "string" ? o.skillMatchStatus : undefined,
      teacherConstraints: Array.isArray(o.teacherConstraints)
        ? o.teacherConstraints.map(String).filter((line) => line.trim().length > 0)
        : undefined,
    })),
  }));
}

function parseLineage(v: unknown): VersionLineage | null {
  if (!isObj(v)) return null;
  return {
    supersedesVersionId: str(v.supersedesVersionId),
    supersededByVersionId: str(v.supersededByVersionId),
    publishedAt: str(v.publishedAt),
    effectiveFrom: str(v.effectiveFrom),
    effectiveTo: str(v.effectiveTo),
    assignments: (Array.isArray(v.assignments) ? v.assignments : []).filter(isObj).map((a) => ({
      id: String(a.id ?? ""),
      scopeType: String(a.scopeType ?? ""),
      scopeId: String(a.scopeId ?? ""),
      scopeName: str(a.scopeName),
      status: String(a.status ?? ""),
      effectiveFrom: str(a.effectiveFrom),
      effectiveTo: str(a.effectiveTo),
    })),
  };
}

function parseVersion(v: unknown): TeacherCurriculumVersion | null {
  if (!isObj(v) || !str(v.id)) return null;
  return {
    ...v,
    id: String(v.id),
    title: String(v.title ?? ""),
    subject: String(v.subject ?? ""),
    gradeLevel: str(v.gradeLevel),
    academicYear: str(v.academicYear),
    status: String(v.status ?? ""),
    versionNumber: num(v.versionNumber) ?? 1,
  };
}

export function parseVersionDetail(w: unknown): TeacherCurriculumDetail | null {
  if (!isObj(w)) return null;
  const version = parseVersion(w.version);
  if (!version) return null;
  return {
    version,
    units: parseUnits(w.units),
    revision: parseDraftRevision(w.revision),
    validatedRevision: num(w.validatedRevision),
    source: parseSourceInfo(w.source),
    readOnly: w.readOnly === true,
    lineage: parseLineage(w.lineage),
    mappingAttention: parseMappingAttention(w.mappingAttention),
    unverifiedStandards: parseStringArray(w.unverifiedStandards),
  };
}

const versionPath = (versionId: string) =>
  `/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}`;

export const getTeacherCurriculumDetail = (versionId: string) =>
  viaService<unknown, TeacherCurriculumDetail | null>(
    FAMILY,
    versionPath(versionId),
    parseVersionDetail,
    () => down<TeacherCurriculumDetail | null>("This version is unavailable right now."),
  );

/* ------------------------------- §1 conflict ----------------------------- */

export interface RevisionConflict {
  /** The server's own sentence. */
  message: string;
  currentRevision: DraftRevision;
  diff: FieldDiff[];
  /** The stored content, when the server included it. */
  stored: { version: TeacherCurriculumVersion; units: TeacherCurriculumUnit[]; validatedRevision: number | null } | null;
}

/**
 * A 409 `revision_conflict` carried on a write Result (the transport keeps
 * the body on `error.details`). null for every other failure — including a
 * 409 that names no current revision, which stays a plain error.
 */
export function revisionConflictOf(result: Result<unknown>): RevisionConflict | null {
  if (result.status !== "error") return null;
  const details = result.error?.details;
  if (!isObj(details) || details.code !== "revision_conflict") return null;
  const currentRevision = parseDraftRevision(details.currentRevision);
  if (!currentRevision) return null;
  const version = parseVersion(details.version);
  return {
    message: str(details.error) ?? result.error?.message ?? "",
    currentRevision,
    diff: parseFieldDiff(details.diff),
    stored:
      version && Array.isArray(details.units)
        ? { version, units: parseUnits(details.units), validatedRevision: num(details.validatedRevision) }
        : null,
  };
}

/* ------------------------------ §1 save content -------------------------- */

export interface CurriculumContentObjectiveInput {
  /** The stored objective this line came from (lets the server keep its source anchor). */
  id?: string;
  text: string;
  requirement: string;
  cognitiveLevel: string | null;
  standards: string[];
  teacherConstraints?: string[];
}

export interface CurriculumContentUnitInput {
  id?: string;
  termNumber: number;
  orderIndex: number;
  title: string;
  durationWeeks: number;
  topics: string[];
  vocabulary: string[];
  pacingStart: string | null;
  pacingEnd: string | null;
  confidence: number | null;
  termLabel?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  objectives: CurriculumContentObjectiveInput[];
}

export interface CurriculumContentInput {
  expectedRevision: number;
  title?: string;
  units: CurriculumContentUnitInput[];
}

export interface CurriculumContentSaved {
  revision: DraftRevision;
  validatedRevision: number | null;
  version: TeacherCurriculumVersion;
  units: TeacherCurriculumUnit[];
  standardsReopened: number | null;
}

/**
 * Title, metadata, units and objectives in ONE compare-and-set write. A 200
 * that names no revision is not an acknowledgement: it adapts to `null`, and
 * the caller keeps the edits unsaved.
 */
export const saveCurriculumContent = (versionId: string, input: CurriculumContentInput) =>
  viaServiceWrite<unknown, CurriculumContentSaved | null>(
    FAMILY,
    `${versionPath(versionId)}/content`,
    { method: "PUT", body: input },
    (w) => {
      if (!isObj(w) || w.ok !== true) return null;
      const revision = parseDraftRevision(w.revision);
      const version = parseVersion(w.version);
      if (!revision || !version || !Array.isArray(w.units)) return null;
      return {
        revision,
        validatedRevision: num(w.validatedRevision),
        version,
        units: parseUnits(w.units),
        standardsReopened: num(w.standardsReopened),
      };
    },
    () => down<CurriculumContentSaved | null>("The draft couldn't be saved."),
  );

/* ----------------------------- §1 validate/publish ----------------------- */

export interface StandardsValidation {
  validated: number;
  valid: number;
  invalid: number;
  catalogueAvailable: boolean;
  revision: DraftRevision | null;
  validatedRevision: number | null;
}

export const validateCurriculumRevision = (versionId: string, expectedRevision: number) =>
  viaServiceWrite<unknown, StandardsValidation | null>(
    FAMILY,
    `${versionPath(versionId)}/validate-standards`,
    { method: "POST", body: { expectedRevision } },
    (w) =>
      isObj(w) && typeof w.validated === "number"
        ? {
            validated: w.validated,
            valid: num(w.valid) ?? 0,
            invalid: num(w.invalid) ?? 0,
            catalogueAvailable: w.catalogueAvailable !== false,
            revision: parseDraftRevision(w.revision),
            validatedRevision: num(w.validatedRevision),
          }
        : null,
    () => down<StandardsValidation | null>("Standards couldn't be verified right now."),
  );

export interface PublishRevisionInput {
  expectedRevision: number;
  learnerIds?: string[];
  classroomId?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  changeSummary?: string;
  acceptUnverifiedStandards?: boolean;
}

export interface PublishReceipt {
  versionId: string;
  status: string;
  assignmentIds: string[];
  effectiveFrom: string;
}

export const publishCurriculumRevision = (versionId: string, input: PublishRevisionInput) =>
  viaServiceWrite<unknown, PublishReceipt | null>(
    FAMILY,
    `${versionPath(versionId)}/publish`,
    { method: "POST", body: input },
    (w) =>
      isObj(w) && w.published === true
        ? {
            versionId: str(w.versionId) ?? versionId,
            status: str(w.status) ?? "",
            assignmentIds: Array.isArray(w.assignmentIds) ? w.assignmentIds.map(String) : [],
            effectiveFrom: str(w.effectiveFrom) ?? "",
          }
        : null,
    () => down<PublishReceipt | null>("Publishing failed — nothing was changed."),
  );

/* ----------------------------- §3 source excerpt ------------------------- */

export const SOURCE_EXCERPT_MAX_CHARS = 2000;

export interface ObjectiveSource {
  anchor: SourceAnchor;
  /** Plain text. Render inert: never as markup, never as instructions. */
  excerpt: string;
  source: SourceInfo | null;
}

export type ObjectiveSourceRead =
  | { kind: "found"; value: ObjectiveSource }
  /** 404 `no_source_anchor`: the server says this goal has no recorded place in the file. */
  | { kind: "no_anchor" }
  /** 404 `source_text_unavailable`: there is an anchor, but the text there could not be read. */
  | { kind: "text_unavailable" }
  | { kind: "error"; ref: string | null };

/**
 * Reads the body on failure too: the generic read transport drops it, and
 * only the body's `code` tells "no anchor recorded" apart from any other 404.
 */
export async function getObjectiveSource(versionId: string, objectiveId: string): Promise<ObjectiveSourceRead> {
  const outcome = await fetchWithDeadline(
    apiUrl(`/api/bff/family/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}/objectives/${encodeURIComponent(objectiveId)}/source`),
    { headers: { accept: "application/json", ...authHeaders() } },
    { timeoutMs: READ_TIMEOUT_MS, retry: true },
  );
  if (outcome.kind !== "response") {
    return { kind: "error", ref: outcome.kind === "timeout" ? (timeoutError().ref ?? null) : "AIVO-SVC-502" };
  }
  const res = outcome.res;
  const body = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    if (res.status === 404 && isObj(body) && body.code === "no_source_anchor") return { kind: "no_anchor" };
    if (res.status === 404 && isObj(body) && body.code === "source_text_unavailable") return { kind: "text_unavailable" };
    return { kind: "error", ref: `AIVO-SVC-${res.status}` };
  }
  const anchor = isObj(body) ? parseSourceAnchor(body.anchor) : null;
  if (!isObj(body) || !anchor || typeof body.excerpt !== "string") {
    return { kind: "error", ref: "AIVO-SVC-PARSE" };
  }
  return {
    kind: "found",
    value: {
      anchor,
      excerpt: body.excerpt.slice(0, SOURCE_EXCERPT_MAX_CHARS),
      source: parseSourceInfo(body.source),
    },
  };
}

/* --------------------------- §6 application status ----------------------- */

export interface ApplicationStatus {
  versionId: string;
  pacing: {
    /** "applied" | "pending" | "failed" | "unknown" (forward-open). */
    status: string;
    receiptId: string | null;
    appliedAt: string | null;
  };
  scopes: Array<{ scopeType: string; scopeId: string; status: string; receiptId: string | null }>;
}

export const getCurriculumApplicationStatus = (versionId: string) =>
  viaService<unknown, ApplicationStatus | null>(
    FAMILY,
    `${versionPath(versionId)}/application-status`,
    (w) => {
      if (!isObj(w) || !isObj(w.pacing)) return null;
      return {
        versionId: str(w.versionId) ?? versionId,
        pacing: {
          status: str(w.pacing.status) ?? "unknown",
          receiptId: str(w.pacing.receiptId),
          appliedAt: str(w.pacing.appliedAt),
        },
        scopes: (Array.isArray(w.scopes) ? w.scopes : []).filter(isObj).map((s) => ({
          scopeType: String(s.scopeType ?? ""),
          scopeId: String(s.scopeId ?? ""),
          status: str(s.status) ?? "unknown",
          receiptId: str(s.receiptId),
        })),
      };
    },
    () => down<ApplicationStatus | null>("The pacing status is unavailable right now."),
  );

/* --------------------------- AG3 / DV2 mappings -------------------------- */

export interface ObjectiveMappingSkillRef {
  graph: string | null;
  skillId: string;
  title: string | null;
  gradeBand: string | null;
  standardCode: string | null;
}

export interface ObjectiveMappingRow {
  id: string;
  orderIndex: number;
  text: string;
  standards: Array<{ code: string; validationStatus: string }>;
  skillRefs: ObjectiveMappingSkillRef[];
  mappingSource: string | null;
  mappingStatus: string;
  mappingConfidence: number | null;
  steering: boolean;
  needsReview: boolean;
}

export interface CurriculumMappingReview {
  versionId: string;
  status: string;
  subject: string;
  gradeLevel: string | null;
  policy: { proposedMappingsSteer: boolean };
  summary: {
    total: number;
    confirmed: number;
    proposed: number;
    unmapped: number;
    noMatch: number;
    needsReview: number;
    reviewObjectiveIds: string[];
  };
  mappingAttention: MappingAttention;
  unverifiedStandards: string[];
  units: Array<{
    id: string;
    termNumber: number;
    orderIndex: number;
    title: string;
    objectives: ObjectiveMappingRow[];
  }>;
}

export interface BatchConfirmMappingsReceipt extends CurriculumMappingReview {
  confirmedObjectiveIds: string[];
  weeklyPlansUpdated: number;
}

export function parseCurriculumMappingReview(w: unknown): CurriculumMappingReview | null {
  if (!isObj(w) || !str(w.versionId)) return null;
  const units = (Array.isArray(w.units) ? w.units : []).filter(isObj).map((u, ui) => ({
    id: String(u.id ?? ""),
    termNumber: num(u.termNumber) ?? 1,
    orderIndex: num(u.orderIndex) ?? ui,
    title: String(u.title ?? ""),
    objectives: (Array.isArray(u.objectives) ? u.objectives : []).filter(isObj).map((o, oi) => ({
      id: String(o.id ?? ""),
      orderIndex: num(o.orderIndex) ?? oi,
      text: String(o.text ?? ""),
      standards: (Array.isArray(o.standards) ? o.standards : []).filter(isObj).map((s) => ({
        code: String(s.code ?? ""),
        validationStatus: String(s.validationStatus ?? ""),
      })),
      skillRefs: (Array.isArray(o.skillRefs) ? o.skillRefs : [])
        .filter(isObj)
        .map((r) => ({
          graph: str(r.graph),
          skillId: String(r.skillId ?? ""),
          title: str(r.title),
          gradeBand: str(r.gradeBand),
          standardCode: str(r.standardCode),
        }))
        .filter((r) => r.skillId.length > 0),
      mappingSource: str(o.mappingSource),
      mappingStatus: String(o.mappingStatus ?? ""),
      mappingConfidence: num(o.mappingConfidence),
      steering: o.steering === true,
      needsReview: o.needsReview === true,
    })),
  }));
  const rawSummary = isObj(w.summary) ? w.summary : {};
  const attention = parseMappingAttention(w.mappingAttention) ?? { needsConfirmation: 0, objectiveIds: [] };
  return {
    versionId: String(w.versionId),
    status: String(w.status ?? ""),
    subject: String(w.subject ?? ""),
    gradeLevel: str(w.gradeLevel),
    policy: { proposedMappingsSteer: isObj(w.policy) && w.policy.proposedMappingsSteer === true },
    summary: {
      total: num(rawSummary.total) ?? 0,
      confirmed: num(rawSummary.confirmed) ?? 0,
      proposed: num(rawSummary.proposed) ?? 0,
      unmapped: num(rawSummary.unmapped) ?? 0,
      noMatch: num(rawSummary.noMatch) ?? 0,
      needsReview: num(rawSummary.needsReview) ?? 0,
      reviewObjectiveIds: parseStringArray(rawSummary.reviewObjectiveIds),
    },
    mappingAttention: attention,
    unverifiedStandards: parseStringArray(w.unverifiedStandards),
    units,
  };
}

export const getCurriculumMappings = (versionId: string) =>
  viaService<unknown, CurriculumMappingReview | null>(
    FAMILY,
    `${versionPath(versionId)}/mappings`,
    parseCurriculumMappingReview,
    () => down<CurriculumMappingReview | null>("Objective mappings are unavailable right now."),
  );

export const confirmCurriculumMappingsBatch = (
  versionId: string,
  body: { all: true } | { objectiveIds: string[] },
) =>
  viaServiceWrite<unknown, BatchConfirmMappingsReceipt | null>(
    FAMILY,
    `${versionPath(versionId)}/mappings/confirm-batch`,
    { method: "POST", body },
    (w) => {
      const base = parseCurriculumMappingReview(w);
      if (!base || !isObj(w)) return null;
      return {
        ...base,
        confirmedObjectiveIds: parseStringArray(w.confirmedObjectiveIds),
        weeklyPlansUpdated: num(w.weeklyPlansUpdated) ?? 0,
      };
    },
    () => down<BatchConfirmMappingsReceipt | null>("Mappings couldn't be confirmed right now."),
  );
