/**
 * BX06 — jurisdiction-aware standards validation (coverage defect 2).
 *
 * Only POST …/validate-standards can mark a syllabus code `valid` (and so
 * make its objective mapping `confirmed`). curriculum-svc's
 * POST /api/curriculum/validate resolves an authority from the evidence it
 * is sent (country / region / postalCode / districtId — routes/validate.py →
 * resolve_lookup_scope); a bare {country:"US"} names no district and answers
 * 409 selection_required, so before this module nothing was ever validated.
 *
 * Two parts:
 *
 *   resolveVersionJurisdiction — the pins the teacher's world ACTUALLY has,
 *     read from rows family-svc already owns, strongest first:
 *       1. the version's own assignment scopes (DISTRICT scope id = the NCES
 *          LEAID since BX10 phase 1; SCHOOL / CLASSROOM → the school's
 *          state + ZIP; LEARNER → the learner's district / ZIP / region);
 *       2. the teacher's schools (classrooms they teach, live staff
 *          assignments) → state + ZIP;
 *       3. the tenant's DISTRICT-scope curriculum assignments → LEAID.
 *     The jurisdiction is ONE tier's, never a per-field mix: the strongest
 *     tier with any locating pin (district, ZIP or state) supplies every pin;
 *     two different values in that tier are a conflict and the field is left
 *     out (never a pick). A weaker tier's district is added only when the
 *     NCES rows confirm it is that tier's place (same state; the ZIP lies in
 *     it) — otherwise it is left out and reported. Nothing comes from the
 *     request body and no state is guessed.
 *
 *   validateVersionStandards — sends each code in the catalogue notations
 *     curriculum-svc matches EXACTLY ("4.NBT.B.5" is also sent as
 *     "ccss.math.4.nbt.b.5", the catalogue id), at EVERY grade band the code
 *     names itself (a range / HS code is filed under one band of its range;
 *     `invalid` only when every band answered resolved and none matched; a
 *     grade-less fragment only at a K–8 class grade), and
 *     records a verdict ONLY from an answer whose authority resolution is
 *     `resolved`. 409 selection_required, 404, an `unresolved` resolution,
 *     network or 5xx → the code stays `pending` (its mapping stays at most
 *     `proposed`) — never treated as valid, never as invalid.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  classrooms,
  curriculumAssignments,
  curriculumObjectiveStandards,
  learners,
  ncesDistricts,
  schools,
  staffAssignments,
  zipNcesDistrict,
} from "@aivo/db";
import { graphGradeBand, isFragmentOf, normalizeStandardCode, standardCodeGrades } from "./objective-mapping.js";

type FetchLike = typeof fetch;

export interface JurisdictionPins {
  country: string;
  region?: string;
  postalCode?: string;
  districtId?: string;
}

export type JurisdictionTier = "version_assignment" | "teacher_school" | "tenant_district";

export interface VersionJurisdiction {
  pins: JurisdictionPins;
  /** Which tier supplied each pin. */
  sources: Partial<Record<keyof JurisdictionPins, JurisdictionTier>>;
  /**
   * Fields left out because the evidence disagreed: the deciding tier with
   * itself, or a weaker tier's district with the deciding tier's state/ZIP.
   */
  conflicts: Array<keyof JurisdictionPins>;
  /** Evidence deliberately NOT sent, and why (never silently mixed in). */
  ignored: Array<{
    field: keyof JurisdictionPins;
    value: string | null;
    tier: JurisdictionTier;
    reason: "contradicts_region" | "contradicts_postal_code" | "contradicts_stronger_tier" | "weaker_tier_conflict" | "unverified";
  }>;
  /** The class grade the version's own scope evidences (single value only). */
  scopeGrade: string | null;
}

interface Evidence {
  tier: JurisdictionTier;
  country?: string | null;
  region?: string | null;
  postalCode?: string | null;
  districtId?: string | null;
  grade?: string | null;
}

const LIVE_ASSIGNMENT = ["active", "scheduled"];
const TIERS: JurisdictionTier[] = ["version_assignment", "teacher_school", "tenant_district"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clean(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

function cleanPostal(v: unknown): string | null {
  const t = clean(v, 12);
  if (!t) return null;
  const m = /^(\d{5})(?:-\d{4})?$/.exec(t);
  return m ? m[1]! : null;
}

function schoolEvidence(tier: JurisdictionTier, s: any, grade?: string | null): Evidence {
  return { tier, region: clean(s?.state, 64), postalCode: cleanPostal(s?.zip), grade: grade ?? null };
}

/** See the module comment. Never throws: a failed read is simply no evidence. */
export async function resolveVersionJurisdiction(
  db: any,
  input: { versionId: string; teacherId: string; tenantId: string | null },
): Promise<VersionJurisdiction> {
  const ev: Evidence[] = [];
  const tenantOk = (row: { tenantId?: unknown }) => !input.tenantId || !row.tenantId || row.tenantId === input.tenantId;
  try {
    // 1. The version's own assignment scopes.
    const assignments = await db
      .select()
      .from(curriculumAssignments)
      .where(
        and(
          eq(curriculumAssignments.curriculumVersionId, input.versionId),
          inArray(curriculumAssignments.status, LIVE_ASSIGNMENT),
        ),
      );
    for (const a of assignments) {
      const id = String(a.scopeId ?? "");
      if (a.scopeType === "DISTRICT") {
        ev.push({ tier: "version_assignment", districtId: clean(id, 128), grade: a.gradeLevel ?? null });
      } else if (a.scopeType === "SCHOOL" && UUID_RE.test(id)) {
        const [s] = await db.select().from(schools).where(eq(schools.id, id)).limit(1);
        if (s && tenantOk(s)) ev.push(schoolEvidence("version_assignment", s, a.gradeLevel));
      } else if (a.scopeType === "CLASSROOM" && UUID_RE.test(id)) {
        const [row] = await db
          .select({ classroom: classrooms, school: schools })
          .from(classrooms)
          .innerJoin(schools, eq(classrooms.schoolId, schools.id))
          .where(eq(classrooms.id, id))
          .limit(1);
        if (row && tenantOk(row.school)) {
          ev.push(schoolEvidence("version_assignment", row.school, row.classroom.gradeLevel ?? a.gradeLevel));
        }
      } else if (a.scopeType === "LEARNER" && UUID_RE.test(id)) {
        const [l] = await db.select().from(learners).where(eq(learners.id, id)).limit(1);
        if (l) {
          ev.push({
            tier: "version_assignment",
            country: clean(l.country, 8),
            region: clean(l.region, 64),
            postalCode: cleanPostal(l.zipCode),
            districtId: clean(l.districtId, 128),
            grade: l.gradeLevel ?? a.gradeLevel ?? null,
          });
          if (l.schoolId) {
            const [s] = await db.select().from(schools).where(eq(schools.id, l.schoolId)).limit(1);
            if (s && tenantOk(s)) ev.push(schoolEvidence("version_assignment", s));
          }
        }
      }
    }
  } catch {
    /* no assignment evidence */
  }
  try {
    // 2. The teacher's schools: classrooms they teach + live staff assignments.
    const rooms = await db
      .select({ school: schools })
      .from(classrooms)
      .innerJoin(schools, eq(classrooms.schoolId, schools.id))
      .where(eq(classrooms.teacherId, input.teacherId));
    const staff = await db
      .select({ school: schools })
      .from(staffAssignments)
      .innerJoin(schools, eq(staffAssignments.schoolId, schools.id))
      .where(and(eq(staffAssignments.userId, input.teacherId), isNull(staffAssignments.removedAt)));
    const seen = new Set<string>();
    for (const r of [...rooms, ...staff]) {
      if (!r?.school || seen.has(r.school.id) || !tenantOk(r.school)) continue;
      seen.add(r.school.id);
      ev.push(schoolEvidence("teacher_school", r.school));
    }
  } catch {
    /* no school evidence */
  }
  if (input.tenantId) {
    try {
      // 3. The tenant's district rows (DISTRICT-scope assignments, LEAID).
      const rows = await db
        .select({ scopeId: curriculumAssignments.scopeId })
        .from(curriculumAssignments)
        .where(
          and(
            eq(curriculumAssignments.tenantId, input.tenantId),
            eq(curriculumAssignments.scopeType, "DISTRICT"),
            inArray(curriculumAssignments.status, LIVE_ASSIGNMENT),
          ),
        );
      for (const r of rows) ev.push({ tier: "tenant_district", districtId: clean(r.scopeId, 128) });
    } catch {
      /* no district evidence */
    }
  }

  const pins: JurisdictionPins = { country: "US" };
  const sources: VersionJurisdiction["sources"] = {};
  const conflicts: VersionJurisdiction["conflicts"] = [];
  const ignored: VersionJurisdiction["ignored"] = [];
  type Field = "country" | "region" | "postalCode" | "districtId";
  /** One tier's value for a field: null = none, "conflict" = two different values. */
  const tierValue = (tier: JurisdictionTier, field: Field): string | null | "conflict" => {
    // Compared case-insensitively ("ca" ≡ "CA"); the first spelling is sent.
    const values = new Map<string, string>();
    for (const e of ev) {
      const v = e.tier === tier ? e[field] : null;
      if (typeof v !== "string" || !v) continue;
      const key = v.toUpperCase();
      if (!values.has(key)) values.set(key, v);
    }
    if (values.size === 0) return null;
    if (values.size > 1) return "conflict";
    return [...values.values()][0]!;
  };
  const LOCATING: Field[] = ["districtId", "postalCode", "region"];
  // The jurisdiction is ONE tier's, never a per-field mix: the strongest tier
  // that has any locating evidence (district, ZIP or state) — even when that
  // evidence conflicts with itself — supplies every pin.
  const tier = TIERS.find((t) => LOCATING.some((f) => tierValue(t, f) !== null)) ?? null;
  if (tier) {
    for (const field of ["country", ...LOCATING] as Field[]) {
      const v = tierValue(tier, field);
      if (v === null) continue;
      if (v === "conflict") {
        conflicts.push(field);
        continue;
      }
      (pins as any)[field] = field === "country" ? v.toUpperCase() : v;
      sources[field] = tier;
    }
  }
  if (!pins.country) pins.country = "US";
  if (pins.districtId) {
    // Same tier: a district the NCES rows place in another state than the
    // tier's own state contradicts it — neither is picked over the other's
    // tier-mate by guesswork, so the district is left out (the state stays).
    const state = await ncesDistrictState(db, pins.districtId);
    const zipOk = pins.postalCode ? await zipInDistrict(db, pins.postalCode, pins.districtId) : null;
    if (state && pins.region && state.toUpperCase() !== pins.region.toUpperCase()) {
      ignored.push({ field: "districtId", value: pins.districtId, tier: tier!, reason: "contradicts_region" });
      conflicts.push("districtId");
      delete pins.districtId;
      delete sources.districtId;
    } else if (zipOk === false) {
      ignored.push({ field: "districtId", value: pins.districtId, tier: tier!, reason: "contradicts_postal_code" });
      conflicts.push("districtId");
      delete pins.districtId;
      delete sources.districtId;
    } else if (pins.postalCode) {
      // Same tier: the district is the stronger pin of the two (curriculum-svc
      // ignores a ZIP next to a district anyway).
      delete pins.postalCode;
      delete sources.postalCode;
    }
  }
  // A weaker tier's district is never mixed in on its own say-so (the
  // reviewer's case: a TX school + a CA LEAID resolved to the CA district).
  // It is added only when the NCES rows CONFIRM it is the stronger tier's
  // place: its state is that tier's state and, when that tier has a ZIP, the
  // ZIP lies in that district. Anything else is left out and reported.
  if (tier && !pins.districtId && !conflicts.includes("districtId") && (pins.region || pins.postalCode)) {
    for (const weaker of TIERS.slice(TIERS.indexOf(tier) + 1)) {
      const d = tierValue(weaker, "districtId");
      if (d === null) continue;
      if (d === "conflict") {
        ignored.push({ field: "districtId", value: null, tier: weaker, reason: "weaker_tier_conflict" });
        break;
      }
      const state = await ncesDistrictState(db, d);
      const zipOk = pins.postalCode ? await zipInDistrict(db, pins.postalCode, d) : true;
      const stateMismatch = Boolean(state && pins.region && state.toUpperCase() !== pins.region.toUpperCase());
      if (stateMismatch || zipOk === false) {
        // Known to be somewhere else: never sent.
        ignored.push({ field: "districtId", value: d, tier: weaker, reason: "contradicts_stronger_tier" });
        conflicts.push("districtId");
      } else if (state === null || zipOk === null) {
        // Not provably the stronger tier's place (no NCES row / ZIP rows): left out.
        ignored.push({ field: "districtId", value: d, tier: weaker, reason: "unverified" });
      } else {
        // Confirmed: added next to the stronger tier's own pins (its ZIP is
        // kept — a ZIP is dropped for a district only within one tier).
        pins.districtId = d;
        sources.districtId = weaker;
      }
      break;
    }
  }
  const grades = new Set(
    ev
      .filter((e) => e.tier === "version_assignment")
      .map((e) => graphGradeBand(e.grade ?? null))
      .filter((g): g is string => Boolean(g)),
  );
  return { pins, sources, conflicts, ignored, scopeGrade: grades.size === 1 ? [...grades][0]! : null };
}

/** The NCES state of a district LEAID; null when unknown or unreadable. */
async function ncesDistrictState(db: any, districtId: string): Promise<string | null> {
  try {
    const [row] = await db
      .select({ state: ncesDistricts.state })
      .from(ncesDistricts)
      .where(eq(ncesDistricts.ncesId, districtId))
      .limit(1);
    return typeof row?.state === "string" && row.state ? row.state : null;
  } catch {
    return null;
  }
}

/**
 * Whether a ZIP overlaps a district per zip_nces_district: true / false, or
 * null when the ZIP has no rows (unknown — never read as "not in it").
 */
async function zipInDistrict(db: any, zip: string, districtId: string): Promise<boolean | null> {
  try {
    const rows = await db
      .select({ ncesId: zipNcesDistrict.ncesId })
      .from(zipNcesDistrict)
      .where(eq(zipNcesDistrict.zip, zip));
    if (rows.length === 0) return null;
    return rows.some((r: any) => r.ncesId === districtId);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Catalogue notation + grade band per code
// ---------------------------------------------------------------------------

const ELA_STRANDS = "RL|RI|RF|RH|RST|WHST|W|SL|L";

/**
 * The exact notations curriculum-svc's catalogue matches for one code (its
 * code index is the catalogue id "ccss.math.4.nbt.b.5" or the recorded
 * official notation) — the raw code first. Same standard, other spelling;
 * never a neighbouring standard.
 */
export function catalogueNotations(code: string): string[] {
  const raw = String(code ?? "").trim();
  const c = normalizeStandardCode(raw);
  const out = new Set<string>([raw]);
  if (c && c !== raw) out.add(c);
  let m: RegExpExecArray | null;
  if ((m = new RegExp(`^(K|\\d{1,2})\\.(${ELA_STRANDS})\\.(\\d+[a-z]?)$`, "i").exec(c))) {
    out.add(`ccss.ela.${m[1]}.${m[2]}.${m[3]}`.toLowerCase());
    out.add(`ccss.ela.${m[2]}.${m[1]}.${m[3]}`.toLowerCase());
  } else if (/^(?:K|\d{1,2})\.[A-Z]{1,5}\./i.test(c)) {
    out.add(`ccss.math.${c}`.toLowerCase());
  } else if ((m = /^HS([A-Z])[-.]([A-Z]{1,4})\.(.+)$/i.exec(c))) {
    out.add(`ccss.math.hs${m[1]}.${m[2]}.${m[3]}`.toLowerCase());
  } else if ((m = new RegExp(`^(${ELA_STRANDS})\\.(K|\\d{1,2}(?:-\\d{1,2})?)\\.(\\d+[a-z]?)$`, "i").exec(c))) {
    out.add(`ccss.ela.${m[1]}.${m[2]}.${m[3]}`.toLowerCase());
    out.add(`ccss.ela.${m[2]}.${m[1]}.${m[3]}`.toLowerCase());
  }
  return [...out];
}

/** High-school bands: their codes are not "<grade>.<domain>…" (HSx-, RL.9-10.x). */
const HS_BANDS = new Set(["9", "10", "11", "12"]);

/**
 * A grade-less fragment written at the class grade ("NBT.A.1" @3 → "3.NBT.A.1",
 * "RL.1" @3 → "RL.3.1"). Only K–8: a high-school class grade has no such
 * spelling (HS math is "HSA-SSE.A.2", HS ELA is "RL.9-10.1"), so "SSE.A.2" @10
 * would become the non-existent "10.SSE.A.2" — such a fragment stays
 * uncheckable (pending), never invalid.
 */
function fragmentAtGrade(code: string, band: string): string | null {
  const c = normalizeStandardCode(code);
  const g = band === "PRE_K" || HS_BANDS.has(band) ? null : band;
  if (!c || !g) return null;
  const ela = new RegExp(`^(${ELA_STRANDS})\\.(\\d+[a-z]?)$`, "i").exec(c);
  if (ela) return `${ela[1]}.${g}.${ela[2]}`;
  if (/^[A-Z]{1,5}\.(?:[A-Z]\.)?\d{1,2}[a-z]?$/i.test(c)) return `${g}.${c}`;
  return null;
}

export interface CodeQuery {
  /** Grade bands to ask curriculum-svc at. */
  bands: string[];
  /** Notations sent for this code (any exact match → valid). */
  inputs: string[];
  /** For a fragment: the grade-prefixed form it was checked as. */
  resolvedAs?: string;
}

/**
 * How one code is checked: at EVERY grade band it names itself — never
 * narrowed to the class grade, because the catalogue files a range / HS
 * standard under ONE band (ccss.math.hsa.sse.a.2 sits at band 9, so a grade-10
 * class asking only at 10 would get a real standard marked invalid). The
 * verdict is `valid` when any band matches and `invalid` only when every band
 * answered resolved and none matched. A grade-less fragment is checked only
 * at a K–8 class grade, written in its full form — and not at all otherwise.
 */
export function catalogueQuery(code: string, classBand: string | null): CodeQuery | null {
  const own = standardCodeGrades(code);
  if (own) {
    // The class grade's band first (its evidence is the most relevant).
    const bands = classBand && own.includes(classBand) ? [classBand, ...own.filter((b) => b !== classBand)] : own;
    return { bands, inputs: catalogueNotations(code) };
  }
  if (!classBand) return null;
  const full = fragmentAtGrade(code, classBand);
  if (!full) return null;
  return {
    bands: [classBand],
    inputs: [...new Set([String(code).trim(), ...catalogueNotations(full)])],
    resolvedAs: full,
  };
}

// ---------------------------------------------------------------------------
// The validation pass
// ---------------------------------------------------------------------------

export interface StandardRow {
  id: string;
  objectiveId: string;
  code: string;
  validationStatus?: string | null;
  /** The row's stored evidence: its parse attribution survives a verdict. */
  validationEvidence?: unknown;
}

/** Evidence keys a verdict must keep (the parser's unit-level marker). */
function keptEvidence(raw: unknown): Record<string, unknown> {
  const ev = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return ev.attribution === "unit" ? { attribution: "unit" } : {};
}

export type BandState = "resolved" | "unresolved" | "unavailable";

export interface BandOutcome {
  band: string;
  state: BandState;
  httpStatus: number | null;
  /** curriculum-svc's unresolved reason (selection_required, district_unknown, …). */
  reason: string | null;
  districtId: string | null;
}

export interface StandardsValidationOutcome {
  /** Rows given a catalogue verdict (valid + invalid). */
  validated: number;
  valid: number;
  invalid: number;
  /** Rows left `pending`: no resolved answer covered them. */
  pending: number;
  /** True when at least one resolved catalogue answer was used. */
  catalogueAvailable: boolean;
  jurisdiction: {
    status: "resolved" | "unresolved" | "unavailable";
    reason: string | null;
    pins: JurisdictionPins;
    sources: VersionJurisdiction["sources"];
    conflicts: VersionJurisdiction["conflicts"];
    ignored: VersionJurisdiction["ignored"];
    bands: BandOutcome[];
  };
  verdicts: Array<{ id: string; code: string; status: "valid" | "invalid" | "pending"; reason?: string }>;
}

async function askCatalogue(
  fetchImpl: FetchLike,
  input: { baseUrl: string; token: string; pins: JurisdictionPins; subject: string; band: string; inputs: string[] },
): Promise<{ outcome: BandOutcome; matched: Map<string, string>; unmatched: Map<string, string>; suggestions: Map<string, string[]> }> {
  const matched = new Map<string, string>();
  const unmatched = new Map<string, string>();
  const suggestions = new Map<string, string[]>();
  const outcome: BandOutcome = { band: input.band, state: "unavailable", httpStatus: null, reason: null, districtId: null };
  let res: Response;
  try {
    res = await fetchImpl(`${input.baseUrl}/api/curriculum/validate`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-service-token": input.token },
      body: JSON.stringify({
        ...input.pins,
        subject: input.subject,
        gradeBand: input.band,
        standards: input.inputs,
        topics: [],
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    outcome.reason = "network_error";
    return { outcome, matched, unmatched, suggestions };
  }
  outcome.httpStatus = res.status;
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok || !body || !Array.isArray(body.matched)) {
    // FastAPI puts the resolver's unresolved body under `detail`.
    const detail = body?.detail && typeof body.detail === "object" ? body.detail : body;
    const reason = typeof detail?.reason === "string" ? detail.reason : null;
    outcome.state = res.status === 409 || reason ? "unresolved" : "unavailable";
    outcome.reason = reason ?? (res.ok ? "bad_response" : `http_${res.status}`);
    return { outcome, matched, unmatched, suggestions };
  }
  // A 200 can still carry an unresolved authority (district scope served
  // while the authority needs a selection) — no exact pin, no verdict.
  const resolution = body.resolution;
  if (resolution && typeof resolution === "object" && resolution.status && resolution.status !== "resolved") {
    outcome.state = "unresolved";
    outcome.reason = typeof resolution.reason === "string" ? resolution.reason : "unresolved";
    outcome.districtId = typeof body.jurisdictionDistrictId === "string" ? body.jurisdictionDistrictId : null;
    return { outcome, matched, unmatched, suggestions };
  }
  outcome.state = "resolved";
  outcome.districtId = typeof body.jurisdictionDistrictId === "string" ? body.jurisdictionDistrictId : null;
  for (const m of body.matched) {
    if (m?.kind === "standard" && typeof m.input === "string") matched.set(m.input, String(m.skillId ?? ""));
  }
  for (const u of Array.isArray(body.unmatched) ? body.unmatched : []) {
    if (u?.kind === "standard" && typeof u.input === "string") unmatched.set(u.input, String(u.reason || "off_curriculum"));
  }
  for (const s of Array.isArray(body.suggestions) ? body.suggestions : []) {
    if (typeof s?.input === "string" && Array.isArray(s.candidates)) suggestions.set(s.input, s.candidates.map(String));
  }
  return { outcome, matched, unmatched, suggestions };
}

/**
 * Validate every standard row of a version against curriculum-svc with the
 * version's jurisdiction pins and persist the verdicts. Rows with no
 * resolved answer are left exactly as they were.
 */
export async function validateVersionStandards(
  db: any,
  input: {
    versionId: string;
    teacherId: string;
    tenantId: string | null;
    subject: string;
    gradeLevel: string | null;
    standards: ReadonlyArray<StandardRow>;
  },
  opts: {
    fetchImpl?: FetchLike;
    baseUrl?: string;
    token?: string;
    now?: Date;
    /**
     * Runs the verdict writes (all of them, after every catalogue call has
     * returned). The caller decides where: e.g. in a transaction holding the
     * version row, and not at all when the draft changed while the catalogue
     * was answering. Default: write on `db` directly.
     */
    persist?: (write: (target: any) => Promise<void>) => Promise<void>;
  } = {},
): Promise<StandardsValidationOutcome> {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const baseUrl = opts.baseUrl ?? (process.env.CURRICULUM_SVC_URL || "http://localhost:3013");
  const token = opts.token ?? (internalSenderSecret("INTERNAL_SERVICE_TOKEN"));
  const now = opts.now ?? new Date();
  const jur = await resolveVersionJurisdiction(db, input);
  const classBand = graphGradeBand(input.gradeLevel) ?? jur.scopeGrade;

  // A grade-less fragment next to its grade-prefixed form on the same
  // objective is the same standard: it takes that code's verdict.
  const byObjective = new Map<string, StandardRow[]>();
  for (const s of input.standards) byObjective.set(s.objectiveId, [...(byObjective.get(s.objectiveId) ?? []), s]);
  const siblingOf = new Map<string, StandardRow>();
  for (const rows of byObjective.values()) {
    for (const r of rows) {
      const full = rows.find((o) => o.id !== r.id && isFragmentOf(r.code, o.code));
      if (full) siblingOf.set(r.id, full);
    }
  }

  const queries = new Map<string, CodeQuery | null>();
  const bandInputs = new Map<string, Set<string>>();
  for (const s of input.standards) {
    if (siblingOf.has(s.id) || queries.has(s.code)) continue;
    const q = catalogueQuery(s.code, classBand);
    queries.set(s.code, q);
    if (!q) continue;
    for (const b of q.bands) {
      const set = bandInputs.get(b) ?? new Set<string>();
      for (const i of q.inputs) set.add(i);
      bandInputs.set(b, set);
    }
  }

  const answers = new Map<string, Awaited<ReturnType<typeof askCatalogue>>>();
  for (const [band, inputs] of bandInputs) {
    answers.set(
      band,
      await askCatalogue(fetchImpl, { baseUrl, token, pins: jur.pins, subject: input.subject, band, inputs: [...inputs] }),
    );
  }

  type Verdict = { status: "valid" | "invalid" | "pending"; reason?: string; evidence?: Record<string, unknown> };
  const verdictFor = (code: string): Verdict => {
    const q = queries.get(code);
    if (!q) return { status: "pending", reason: classBand ? "code_not_checkable" : "grade_unknown" };
    let allResolved = true;
    let reason: string | undefined;
    const suggestions: string[] = [];
    for (const band of q.bands) {
      const a = answers.get(band);
      if (!a || a.outcome.state !== "resolved") {
        allResolved = false;
        continue;
      }
      const hit = q.inputs.find((i) => a.matched.has(i));
      if (hit) {
        return {
          status: "valid",
          evidence: {
            checkedAt: now.toISOString(),
            source: "curriculum_svc",
            matchedInput: hit,
            skillId: a.matched.get(hit) || null,
            gradeBand: band,
            districtId: a.outcome.districtId,
            pins: jur.pins,
            ...(q.resolvedAs ? { resolvedAs: q.resolvedAs } : {}),
          },
        };
      }
      reason = reason ?? q.inputs.map((i) => a.unmatched.get(i)).find(Boolean);
      for (const i of q.inputs) suggestions.push(...(a.suggestions.get(i) ?? []));
    }
    if (!allResolved) return { status: "pending", reason: "jurisdiction_unresolved" };
    return {
      status: "invalid",
      reason: reason ?? "off_curriculum",
      evidence: {
        checkedAt: now.toISOString(),
        source: "curriculum_svc",
        reason: reason ?? "off_curriculum",
        suggestions: [...new Set(suggestions)],
        gradeBands: q.bands,
        pins: jur.pins,
        ...(q.resolvedAs ? { resolvedAs: q.resolvedAs } : {}),
      },
    };
  };

  const verdicts: StandardsValidationOutcome["verdicts"] = [];
  let valid = 0;
  let invalid = 0;
  let pending = 0;
  const cache = new Map<string, Verdict>();
  const writes: Array<{ id: string; validationStatus: "valid" | "invalid"; validationEvidence: Record<string, unknown> }> = [];
  for (const s of input.standards) {
    const sibling = siblingOf.get(s.id);
    const key = sibling ? sibling.code : s.code;
    const base = cache.get(key) ?? verdictFor(key);
    cache.set(key, base);
    const v: Verdict =
      sibling && base.evidence ? { ...base, evidence: { ...base.evidence, sameStandardAs: sibling.code } } : base;
    verdicts.push({ id: s.id, code: s.code, status: v.status, ...(v.reason ? { reason: v.reason } : {}) });
    if (v.status === "pending") {
      pending++;
      continue;
    }
    if (v.status === "valid") valid++;
    else invalid++;
    writes.push({
      id: s.id,
      validationStatus: v.status,
      validationEvidence: { ...(v.evidence ?? {}), ...keptEvidence(s.validationEvidence) },
    });
  }
  const write = async (target: any) => {
    for (const w of writes) {
      await target
        .update(curriculumObjectiveStandards)
        .set({ validationStatus: w.validationStatus, validationEvidence: w.validationEvidence })
        .where(eq(curriculumObjectiveStandards.id, w.id));
    }
  };
  if (opts.persist) await opts.persist(write);
  else await write(db);

  const bands = [...answers.values()].map((a) => a.outcome);
  const catalogueAvailable = bands.some((b) => b.state === "resolved");
  const firstBad = bands.find((b) => b.state !== "resolved");
  return {
    validated: valid + invalid,
    valid,
    invalid,
    pending,
    catalogueAvailable,
    jurisdiction: {
      status: bands.length === 0 ? "unavailable" : catalogueAvailable && !firstBad ? "resolved" : firstBad?.state ?? "resolved",
      reason: firstBad?.reason ?? (bands.length === 0 ? "nothing_to_check" : null),
      pins: jur.pins,
      sources: jur.sources,
      conflicts: jur.conflicts,
      ignored: jur.ignored,
      bands,
    },
    verdicts,
  };
}
