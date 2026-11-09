/**
 * Education-context projection (CTX program) — assessment answers → the ONE
 * canonical learner-context command.
 *
 * The Parent Assessment owns the INITIAL capture of the structured education
 * context (schooling mode, academic year, schedule rhythm, framework, school
 * identity, hybrid subject sources, explicit confirmation). The assessment
 * draft is EVIDENCE, never authority: on submit the answers are projected
 * into identity-svc's existing affiliation command
 * (PATCH /api/users/learners/:learnerId/affiliation) — the exact same
 * validation + persistence plane the Curriculum Hub editor uses — inside the
 * submit request, BEFORE the assessment is marked submitted. A projection
 * failure therefore blocks the submit (typed CONTEXT_PROJECTION_FAILED);
 * "assessment submitted but canonical context missing" is structurally
 * impossible. Runtime services then read the context ONLY through the
 * canonical resolver (family-svc education-context), never by re-parsing
 * assessment answers.
 *
 * `buildEducationContextProjection` is PURE (unit-tested directly). It
 * accepts BOTH ConstructAnswer cells ({v,k}) and plain values so the mobile
 * legacy answer track projects identically through the same BFF submit
 * route. All vocabularies are CLOSED — free text can never populate a
 * structured context field; unknown values surface as 422 problems, not
 * silent writes.
 */
import { serviceBaseUrl } from "@/lib/services/registry";
import { mintServiceToken } from "@/lib/services/auth";
import type { SessionData } from "@/lib/auth/session";
import {
  EDUCATION_CURRICULUM_FRAMEWORKS,
  EDUCATION_SCHEDULE_RHYTHMS,
  EDUCATION_SCHOOLING_MODES,
  EDUCATION_SCHOOL_BOUND_MODES,
  ROLE_INSTRUMENT_VERSION,
} from "@/lib/assessment/constructs";

const SECTION = "educationContext";
const ACADEMIC_YEAR_RE = /^\d{4}-\d{4}$/;
const SUBJECT_RE = /^[a-z][a-z0-9_]{0,63}$/;
const PROVIDER_KINDS = new Set(["school", "home", "co_op", "virtual_program", "private_tutor", "other"]);
const AUTHORITIES = new Set([
  "school",
  "district",
  "parent",
  "co_op",
  "virtual_program",
  "private_tutor",
  "jurisdiction",
]);

/** Unwrap a ConstructAnswer cell ({v,k,…}) or pass a legacy plain value through. */
function unwrap(raw: unknown): { value: unknown; knowledge: string | null } {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const cell = raw as { v?: unknown; k?: unknown };
    if ("v" in cell || "k" in cell) {
      return {
        value: cell.k ? undefined : cell.v,
        knowledge: typeof cell.k === "string" && cell.k ? cell.k : null,
      };
    }
  }
  return { value: raw, knowledge: null };
}

function trimmed(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  return s ? s.slice(0, max) : null;
}

/** Parse a JSON-string (or already-parsed) structured cell value. */
function parseStructured(value: unknown): unknown {
  if (typeof value === "string") {
    const s = value.trim();
    if (!s) return null;
    try {
      return JSON.parse(s);
    } catch {
      return undefined; // present but unparseable — a problem, not a skip
    }
  }
  if (value && typeof value === "object") return value;
  return null;
}

export interface EducationSchoolBinding {
  districtId?: string;
  districtName?: string;
  schoolId?: string;
  externalSchool?: { name: string; type?: string; city?: string; state?: string };
  gradeLevel?: string;
  classroomHint?: string;
  evidence?: Record<string, unknown>;
}

/**
 * Sanitize the EDU-SCHOOL structured cell. Whitelist-only: unknown keys are
 * dropped, so a street address (never collected, never accepted) cannot ride
 * through the cell even if a client fabricated one.
 */
function sanitizeSchoolBinding(raw: unknown): EducationSchoolBinding | null | undefined {
  const parsed = parseStructured(raw);
  if (parsed === undefined) return undefined;
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const rec = parsed as Record<string, unknown>;
  const out: EducationSchoolBinding = {};
  const districtId = trimmed(rec.districtId, 100);
  const districtName = trimmed(rec.districtName, 255);
  if (districtId) {
    out.districtId = districtId;
    if (districtName) out.districtName = districtName;
  }
  const schoolId = trimmed(rec.schoolId, 64);
  if (schoolId) out.schoolId = schoolId;
  const ext = rec.externalSchool;
  if (ext && typeof ext === "object" && !Array.isArray(ext)) {
    const e = ext as Record<string, unknown>;
    const name = trimmed(e.name, 255);
    if (name) {
      out.externalSchool = { name };
      const type = trimmed(e.type, 32);
      const city = trimmed(e.city, 100);
      const state = trimmed(e.state, 100);
      if (type) out.externalSchool.type = type;
      if (city) out.externalSchool.city = city;
      if (state) out.externalSchool.state = state;
    }
  }
  const gradeLevel = trimmed(rec.gradeLevel, 20);
  if (gradeLevel) out.gradeLevel = gradeLevel;
  const classroomHint = trimmed(rec.classroomHint, 255);
  if (classroomHint) out.classroomHint = classroomHint;
  if (rec.evidence && typeof rec.evidence === "object" && !Array.isArray(rec.evidence)) {
    const ev = rec.evidence as Record<string, unknown>;
    const evidence: Record<string, unknown> = {};
    if (typeof ev.candidates === "number") evidence.candidates = ev.candidates;
    if (typeof ev.pickedRank === "number" || ev.pickedRank === null) evidence.pickedRank = ev.pickedRank;
    if (typeof ev.queryKind === "string" || ev.queryKind === null) evidence.queryKind = ev.queryKind;
    if (typeof ev.dataSource === "string") evidence.dataSource = ev.dataSource;
    if (Object.keys(evidence).length) out.evidence = evidence;
  }
  return out;
}

interface SubjectEntry {
  subject: string;
  source: "school" | "home";
  providerKind: string;
  providerName: string | null;
  curriculumAuthority: string;
  authorityRole: "primary" | "supplemental";
}

/** Sanitize the EDU-SUBJECTS structured cell (closed vocabularies only). */
function sanitizeSubjects(raw: unknown): SubjectEntry[] | null | undefined {
  const parsed = parseStructured(raw);
  if (parsed === undefined) return undefined;
  if (parsed === null) return null;
  if (!Array.isArray(parsed)) return undefined;
  const out: SubjectEntry[] = [];
  for (const item of parsed.slice(0, 24)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return undefined;
    const rec = item as Record<string, unknown>;
    const subject = String(rec.subject ?? "").trim().toLowerCase();
    if (!SUBJECT_RE.test(subject)) return undefined;
    const source = rec.source === "home" ? "home" : rec.source === "school" ? "school" : null;
    const providerKind =
      typeof rec.providerKind === "string" && PROVIDER_KINDS.has(rec.providerKind)
        ? rec.providerKind
        : source
          ? source
          : null;
    if (!providerKind) return undefined;
    const curriculumAuthority =
      typeof rec.curriculumAuthority === "string" && AUTHORITIES.has(rec.curriculumAuthority)
        ? rec.curriculumAuthority
        : providerKind === "school"
          ? "school"
          : providerKind === "home"
            ? "parent"
            : PROVIDER_KINDS.has(providerKind) && AUTHORITIES.has(providerKind)
              ? providerKind
              : "parent";
    out.push({
      subject,
      source: source ?? (providerKind === "school" ? "school" : "home"),
      providerKind,
      providerName: trimmed(rec.providerName, 255),
      curriculumAuthority,
      authorityRole: rec.authorityRole === "supplemental" ? "supplemental" : "primary",
    });
  }
  return out;
}

export interface EducationContextProjection {
  /** True when the answers carry the education-context section at all. */
  present: boolean;
  /** `${section}.${questionId}` problem keys for the 422 INCOMPLETE contract. */
  problems: string[];
  /** The identity affiliation-command body (sans sourceRef), or null. */
  payload: Record<string, unknown> | null;
  /** Whether the parent explicitly confirmed the context. */
  confirmed: boolean;
}

/**
 * PURE projection: education-context answers → the identity affiliation
 * command body + the mode-dependent completeness problems. Absent section →
 * `present: false` (legacy drafts and non-context tracks submit unchanged).
 */
export function buildEducationContextProjection(
  answers: Record<string, unknown>,
): EducationContextProjection {
  const cell = (id: string) => unwrap(answers[`${SECTION}.${id}`]);
  const problems: string[] = [];
  const problem = (id: string) => {
    const key = `${SECTION}.${id}`;
    if (!problems.includes(key)) problems.push(key);
  };

  const modeCell = cell("EDU-MODE");
  const hasSection = Object.keys(answers).some((k) => k.startsWith(`${SECTION}.`));
  if (!hasSection) return { present: false, problems: [], payload: null, confirmed: false };

  // A knowledge-marked mode ("I'm not sure") is the honest `unknown` mode.
  const rawMode = trimmed(modeCell.value, 24)?.toLowerCase() ?? (modeCell.knowledge ? "unknown" : null);
  if (!rawMode || !(EDUCATION_SCHOOLING_MODES as readonly string[]).includes(rawMode)) {
    problem("EDU-MODE");
  }
  const mode = rawMode && (EDUCATION_SCHOOLING_MODES as readonly string[]).includes(rawMode) ? rawMode : null;
  const schoolBound = mode != null && EDUCATION_SCHOOL_BOUND_MODES.has(mode);

  const confirmCell = cell("EDU-CONFIRM");
  const confirmed = confirmCell.value === "confirm_accurate";

  const yearCell = cell("EDU-YEAR");
  const year = trimmed(yearCell.value, 20);
  if (year && !ACADEMIC_YEAR_RE.test(year)) problem("EDU-YEAR");

  const rhythmCell = cell("EDU-RHYTHM");
  const rhythm = trimmed(rhythmCell.value, 24);
  if (rhythm && !(EDUCATION_SCHEDULE_RHYTHMS as readonly string[]).includes(rhythm)) {
    problem("EDU-RHYTHM");
  }

  const frameCell = cell("EDU-FRAME");
  const frameRaw = trimmed(frameCell.value, 40);
  // Optional + closed: an off-vocabulary value is dropped, never projected.
  const framework =
    frameRaw && (EDUCATION_CURRICULUM_FRAMEWORKS as readonly string[]).includes(frameRaw)
      ? frameRaw
      : null;

  const binding = sanitizeSchoolBinding(cell("EDU-SCHOOL").value);
  if (binding === undefined) problem("EDU-SCHOOL");

  const subjects = sanitizeSubjects(cell("EDU-SUBJECTS").value);
  if (subjects === undefined) problem("EDU-SUBJECTS");

  // Mode-dependent requirements — mirrors identity-svc's own invariants so
  // the parent sees ONE 422 with everything at once instead of a late 502:
  //  • a CONFIRMED school-bound context must bind to a district, tenant
  //    school, or external school;
  //  • a CONFIRMED hybrid context must carry ≥1 subject-source mapping;
  //  • no subject may carry two primary sources (explicit conflict).
  const hasBinding =
    !!binding && (!!binding.districtId || !!binding.schoolId || !!binding.externalSchool);
  if (schoolBound && confirmed && !hasBinding) problem("EDU-SCHOOL");
  if (mode === "hybrid" && confirmed && (!subjects || subjects.length === 0)) {
    problem("EDU-SUBJECTS");
  }
  if (subjects) {
    const primaries = new Set<string>();
    for (const s of subjects) {
      if (s.authorityRole !== "primary") continue;
      if (primaries.has(s.subject)) problem("EDU-SUBJECTS");
      primaries.add(s.subject);
    }
  }

  if (problems.length > 0 || !mode) {
    return { present: true, problems, payload: null, confirmed };
  }

  // subjectSourcePolicies: the coarse per-subject school/home split every
  // resolver consumer reads. Normalized subjectPrograms rows ride along ONLY
  // where the coarse map can't express the arrangement (non-school/home
  // providers, supplemental sources, named programs) — DB non-duplication.
  const subjectSourcePolicies: Record<string, string> = {};
  const subjectPrograms: Array<Record<string, unknown>> = [];
  for (const s of subjects ?? []) {
    if (s.authorityRole === "primary") subjectSourcePolicies[s.subject] = s.source;
    const needsProgramRow =
      (s.providerKind !== "school" && s.providerKind !== "home") ||
      s.authorityRole === "supplemental" ||
      !!s.providerName;
    if (needsProgramRow) {
      subjectPrograms.push({
        subject: s.subject,
        providerKind: s.providerKind,
        ...(s.providerName ? { providerName: s.providerName } : {}),
        curriculumAuthority: s.curriculumAuthority,
        authorityRole: s.authorityRole,
        confirmed,
      });
    }
  }

  const payload: Record<string, unknown> = {
    schoolingMode: mode, // "unknown" → identity maps to null (needs review)
    confirmed,
    ...(confirmed ? { confirmationSource: "parent_selection" } : {}),
    ...(year ? { academicYear: year } : {}),
    ...(rhythm ? { scheduleRhythm: rhythm } : {}),
    ...(framework ? { curriculumFramework: framework } : {}),
    ...(schoolBound && binding?.districtId
      ? { districtId: binding.districtId, districtName: binding.districtName ?? "" }
      : {}),
    ...(schoolBound && binding?.schoolId ? { schoolId: binding.schoolId } : {}),
    ...(schoolBound && binding?.externalSchool ? { externalSchool: binding.externalSchool } : {}),
    ...(binding?.gradeLevel ? { gradeLevel: binding.gradeLevel } : {}),
    ...(schoolBound && binding?.classroomHint ? { classroomHint: binding.classroomHint } : {}),
    ...(Object.keys(subjectSourcePolicies).length ? { subjectSourcePolicies } : {}),
    ...(subjectPrograms.length ? { subjectPrograms } : {}),
    evidence: {
      capturedVia: "parent_assessment",
      instrument: ROLE_INSTRUMENT_VERSION,
      ...(binding?.evidence ?? {}),
    },
  };

  return { present: true, problems: [], payload, confirmed };
}

export type EducationContextProjectionOutcome =
  | { kind: "projected"; idempotent: boolean }
  | { kind: "skipped"; reason: "no_section" | "not_parent" | "service_unconfigured" }
  | { kind: "failed"; reason: string; status?: number };

/**
 * Execute the projection against identity-svc's affiliation command with the
 * submitting parent's OWN authority (identity re-checks the parent-learner
 * relationship; this can never do more than the parent could by hand).
 * `sourceRef` doubles as the Idempotency-Key, so a submit retry after a
 * partial failure replays instead of re-writing history.
 *
 * `service_unconfigured` (standalone/PGlite deployments with no identity
 * plane) is a SKIP, not a failure — there is no canonical store to diverge
 * from. Any failure on a configured plane blocks the submit upstream.
 */
export async function projectEducationContext(args: {
  session: SessionData;
  learnerId: string;
  payload: Record<string, unknown>;
  sourceRef: string;
}): Promise<EducationContextProjectionOutcome> {
  const base = serviceBaseUrl("identity");
  if (!base) return { kind: "skipped", reason: "service_unconfigured" };

  const token = (await mintServiceToken(args.session)) ?? args.session.accessToken ?? null;
  if (!token) return { kind: "failed", reason: "no_token" };

  try {
    const res = await fetch(
      `${base}/api/users/learners/${encodeURIComponent(args.learnerId)}/affiliation`,
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
          "idempotency-key": args.sourceRef,
        },
        body: JSON.stringify({ ...args.payload, sourceRef: args.sourceRef }),
      },
    );
    if (res.ok) {
      let idempotent = false;
      try {
        idempotent = ((await res.json()) as { idempotent?: boolean }).idempotent === true;
      } catch {
        /* body shape is identity's; absence of the flag just means "written" */
      }
      return { kind: "projected", idempotent };
    }
    let reason = `status_${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) reason = String(body.error).slice(0, 80);
    } catch {
      /* keep the status reason */
    }
    return { kind: "failed", reason, status: res.status };
  } catch {
    return { kind: "failed", reason: "unreachable" };
  }
}
