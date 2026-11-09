/**
 * BK-F2: paging, filtering and search for the adult skill lists
 * (mastery-evidence rows and the per-domain skill tiles). Pure — the routes
 * hand in the raw query, the catalogue and the rows.
 *
 * Conventions (docs/adaptive-learning/bk-f2-readable-skills-design.md §3–4):
 *   - `limit` defaults to 50 (also for 0 or junk) and is CLAMPED to 1..200
 *     (the mastery-evidence route's existing rule), never rejected;
 *   - `cursor` is opaque base64url JSON (admin-svc console-reads keyset
 *     convention); a cursor that does not decode is 422 `invalid_cursor`;
 *   - every filter takes a comma-separated list; values within a filter are
 *     OR-ed, filters are AND-ed; a malformed new filter is 422
 *     `invalid_<field>`; `subject` keeps accepting any spelling.
 */
import { LEGACY_SUBJECT_ALIASES, canonicalizeSubject, TUTOR_SUBJECTS, type TutorKey } from "@aivo/aivo-intelligence-contracts";
import { canonicalSubjectKey } from "@aivo/scoring";
import type { CatalogueSkill, SkillCatalogue, SkillCatalogueFields } from "./skill-catalogue.js";
import { normalizeSkillId } from "./skill-catalogue.js";

export const SKILL_LIST_DEFAULT_LIMIT = 50;
export const SKILL_LIST_MAX_LIMIT = 200;
const MAX_LIST_VALUES = 32;
const MAX_CURSOR_LENGTH = 1024;

export const SIX_STATES = [
  "mastered_independent",
  "mastered_with_support",
  "emerging",
  "prerequisite_gap",
  "access_barrier",
  "not_assessed",
] as const;
export type SixStateValue = (typeof SIX_STATES)[number];

export const GRADE_BANDS = ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT"] as const;

export const SKILL_SORTS = ["subdomain", "recent"] as const;
export type SkillSort = (typeof SKILL_SORTS)[number];

/** The filters as applied (normalized), echoed back to the client. */
export interface SkillListFilters {
  /** Canonical subject ids (or, for an unrecognised spelling, its slug). */
  subject: string[] | null;
  subDomain: string[] | null;
  grade: string[] | null;
  state: SixStateValue[] | null;
  q: string | null;
  skill: string | null;
}

export interface SkillListQuery {
  limit: number;
  cursor: string | null;
  filters: SkillListFilters;
  sort: SkillSort;
  /** Row `subject_key` values that stand for the requested subjects when a
   *  row's skill is not in the catalogue (the pre-catalogue behaviour). */
  subjectRowKeys: string[] | null;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; code: string; allowed?: readonly string[] };

/** `limit`: absent, 0 or junk → 50; otherwise clamped to [1, 200] — the
 *  mastery-evidence route's pre-BK-F2 rule (`Number(limit) || 50`), kept
 *  exactly so old clients get the same page size. */
export function clampListLimit(raw: unknown): number {
  if (raw === undefined || raw === null || raw === "") return SKILL_LIST_DEFAULT_LIMIT;
  const n = Math.trunc(Number(raw));
  if (!Number.isFinite(n) || n === 0) return SKILL_LIST_DEFAULT_LIMIT;
  return Math.min(SKILL_LIST_MAX_LIMIT, Math.max(1, n));
}

function listOf(raw: unknown): string[] | null | false {
  if (raw === undefined || raw === null) return null;
  const parts = (Array.isArray(raw) ? raw : [raw]).flatMap((v) => String(v).split(","));
  const values = [...new Set(parts.map((v) => v.trim()).filter((v) => v.length > 0))];
  if (values.length === 0) return null;
  if (values.length > MAX_LIST_VALUES) return false;
  return values;
}

/** A grade token → catalogue grade band, or null when unrecognised. */
export function normalizeGradeToken(raw: string): string | null {
  const v = raw.trim().toUpperCase().replace(/\s+/g, " ");
  if (["PRE_K", "PRE-K", "PREK", "PK", "PRE K"].includes(v)) return "PRE_K";
  if (["K", "KG", "KINDERGARTEN"].includes(v)) return "K";
  if (v === "ADULT") return "ADULT";
  const m = /^(?:GRADE\s?)?0*(\d{1,2})$/.exec(v);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 12) return String(n);
  }
  return null;
}

/** Any subject spelling → its canonical id (null when unrecognised). */
export function canonicalSubjectId(raw: string): string | null {
  return canonicalizeSubject(raw) ?? canonicalizeSubject(canonicalSubjectKey(raw) ?? "") ?? null;
}

/** The row `subject_key` values (scoring vocabulary and legacy spellings)
 *  that stand for one canonical subject id. */
function rowKeysFor(subjectId: string): string[] {
  const keys = new Set<string>([subjectId]);
  const scoring = canonicalSubjectKey(subjectId);
  if (scoring) keys.add(scoring);
  for (const [legacy, target] of Object.entries(LEGACY_SUBJECT_ALIASES)) {
    if (target === subjectId) {
      keys.add(legacy);
      const k = canonicalSubjectKey(legacy);
      if (k) keys.add(k);
    }
  }
  return [...keys];
}

const SUBDOMAIN_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Parse the shared list query. `withSort` enables the tile-list `sort`. */
export function parseSkillListQuery(query: Record<string, unknown>, opts: { withSort?: boolean } = {}): Parsed<SkillListQuery> {
  const limit = clampListLimit(query.limit);

  let cursor: string | null = null;
  if (query.cursor !== undefined && query.cursor !== null && query.cursor !== "") {
    if (typeof query.cursor !== "string" || query.cursor.length > MAX_CURSOR_LENGTH) return { ok: false, code: "invalid_cursor" };
    cursor = query.cursor;
  }

  const subjects = listOf(query.subject);
  if (subjects === false) return { ok: false, code: "invalid_subject" };
  let subject: string[] | null = null;
  let subjectRowKeys: string[] | null = null;
  if (subjects) {
    const ids = new Set<string>();
    const rowKeys = new Set<string>();
    for (const raw of subjects) {
      const id = canonicalSubjectId(raw);
      // The pre-catalogue key (`canonicalSubjectKey(subject) ?? subject`)
      // always stays a row match, so old spellings keep their old rows.
      rowKeys.add(canonicalSubjectKey(raw) ?? raw);
      if (id) {
        ids.add(id);
        for (const k of rowKeysFor(id)) rowKeys.add(k);
      } else {
        ids.add(canonicalSubjectKey(raw) ?? raw);
      }
    }
    subject = [...ids];
    subjectRowKeys = [...rowKeys];
  }

  const subDomains = listOf(query.subDomain);
  if (subDomains === false) return { ok: false, code: "invalid_subDomain" };
  if (subDomains && subDomains.some((s) => !SUBDOMAIN_RE.test(s.toLowerCase()))) return { ok: false, code: "invalid_subDomain" };

  const grades = listOf(query.grade);
  if (grades === false) return { ok: false, code: "invalid_grade", allowed: GRADE_BANDS };
  let grade: string[] | null = null;
  if (grades) {
    const out = new Set<string>();
    for (const g of grades) {
      const n = normalizeGradeToken(g);
      if (!n) return { ok: false, code: "invalid_grade", allowed: GRADE_BANDS };
      out.add(n);
    }
    grade = [...out];
  }

  const states = listOf(query.state);
  if (states === false) return { ok: false, code: "invalid_state", allowed: SIX_STATES };
  let state: SixStateValue[] | null = null;
  if (states) {
    const out = new Set<SixStateValue>();
    for (const s of states) {
      const v = s.toLowerCase();
      if (!(SIX_STATES as readonly string[]).includes(v)) return { ok: false, code: "invalid_state", allowed: SIX_STATES };
      out.add(v as SixStateValue);
    }
    state = [...out];
  }

  let q: string | null = null;
  if (query.q !== undefined && query.q !== null && query.q !== "") {
    if (typeof query.q !== "string") return { ok: false, code: "invalid_q" };
    const v = query.q.trim();
    if (v.length > 200) return { ok: false, code: "invalid_q" };
    q = v.length > 0 ? v : null;
  }

  const skill = typeof query.skill === "string" && query.skill.length > 0 ? query.skill : null;

  let sort: SkillSort = "subdomain";
  if (opts.withSort && query.sort !== undefined && query.sort !== null && query.sort !== "") {
    const v = String(query.sort).toLowerCase();
    if (!(SKILL_SORTS as readonly string[]).includes(v)) return { ok: false, code: "invalid_sort", allowed: SKILL_SORTS };
    sort = v as SkillSort;
  }

  return {
    ok: true,
    value: {
      limit,
      cursor,
      sort,
      subjectRowKeys,
      filters: {
        subject,
        subDomain: subDomains ? subDomains.map((s) => s.toLowerCase()) : null,
        grade,
        state,
        q,
        skill,
      },
    },
  };
}

/** True when any filter (not paging) narrows the list. */
export function hasFilters(f: SkillListFilters): boolean {
  return Boolean(f.subject || f.subDomain || f.grade || f.state || f.q || f.skill);
}

/** True when a filter can only be answered with the catalogue loaded. */
export function needsCatalogue(f: SkillListFilters): boolean {
  return Boolean(f.subDomain || f.grade || f.q);
}

/* ------------------------------ cursors --------------------------------- */

export function encodeCursor(payload: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeCursor(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Mastery-evidence keyset: `{ t: ISO ms createdAt, id: uuid }`. */
export function decodeEvidenceCursor(raw: string): { t: string; id: string } | null {
  const v = decodeCursor(raw);
  if (!v || typeof v.t !== "string" || typeof v.id !== "string") return null;
  if (v.t.length > 40 || Number.isNaN(Date.parse(v.t)) || !UUID_RE.test(v.id)) return null;
  return { t: new Date(v.t).toISOString(), id: v.id };
}

/* ----------------------- catalogue-side matching ------------------------ */

function textHit(haystack: string | null | undefined, needle: string): boolean {
  return typeof haystack === "string" && haystack.toLowerCase().includes(needle);
}

/** The catalogue records a search needle matches (label, framework code, id). */
export function catalogueMatchesQuery(rec: CatalogueSkill, q: string): boolean {
  const needle = q.toLowerCase();
  return (
    textHit(rec.label, needle) ||
    textHit(rec.id, needle) ||
    rec.frameworkRefs.some((ref) => textHit(ref.code, needle))
  );
}

/** Normalized catalogue ids whose record satisfies `pred`. */
export function catalogueIds(catalogue: SkillCatalogue, pred: (rec: CatalogueSkill) => boolean): string[] {
  const out: string[] = [];
  for (const rec of catalogue.skills) if (pred(rec)) out.push(normalizeSkillId(rec.id));
  return out;
}

/* --------------------------- tile list (D) ------------------------------ */

/** What the tile list needs from a tile (SkillTile + its catalogue fields). */
export interface ListableTile extends SkillCatalogueFields {
  skillId: string;
  standardCode: string | null;
  state: string;
  lastAt: string | null;
}

/** Does one tile satisfy the filters? `domainSubjectKey` is the domain's
 *  row subject key — the fallback subject of a skill not in the catalogue. */
export function tileMatches(
  tile: ListableTile,
  query: Pick<SkillListQuery, "filters" | "subjectRowKeys">,
  ctx: { domainSubjectKey: string | null },
  opts: { ignoreState?: boolean } = {},
): boolean {
  const f = query.filters;
  if (f.skill && tile.skillId !== f.skill) return false;
  if (f.subject) {
    const hit = tile.subject !== null
      ? f.subject.includes(tile.subject)
      : ctx.domainSubjectKey !== null && (query.subjectRowKeys ?? []).includes(ctx.domainSubjectKey);
    if (!hit) return false;
  }
  if (f.subDomain && (tile.subDomain === null || !f.subDomain.includes(tile.subDomain))) return false;
  if (f.grade && (tile.gradeBand === null || !f.grade.includes(tile.gradeBand))) return false;
  if (!opts.ignoreState && f.state && !(f.state as readonly string[]).includes(tile.state)) return false;
  if (f.q) {
    const needle = f.q.toLowerCase();
    const hit =
      textHit(tile.label, needle) ||
      textHit(tile.standardCode, needle) ||
      textHit(tile.skillId, needle) ||
      (tile.frameworkRefs ?? []).some((ref) => textHit(ref.code, needle));
    if (!hit) return false;
  }
  return true;
}

type SortKey = Array<string | number>;

function sortKeyOf(tile: ListableTile, sort: SkillSort): SortKey {
  if (sort === "recent") return [tile.lastAt ?? "", tile.skillId];
  return [
    tile.subDomain === null ? 1 : 0,
    tile.subDomain ?? "",
    tile.label === null ? 1 : 0,
    (tile.label ?? "").toLowerCase(),
    tile.skillId,
  ];
}

function cmp(a: string | number, b: string | number): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Order of two sort keys under `sort` (recent: newest lastAt first). */
function compareKeys(a: SortKey, b: SortKey, sort: SkillSort): number {
  if (sort === "recent") {
    const byTime = cmp(String(b[0]), String(a[0]));
    return byTime !== 0 ? byTime : cmp(String(a[1]), String(b[1]));
  }
  for (let i = 0; i < a.length; i += 1) {
    const c = cmp(a[i]!, b[i]!);
    if (c !== 0) return c;
  }
  return 0;
}

function decodeTileCursor(raw: string, sort: SkillSort): SortKey | null {
  const v = decodeCursor(raw);
  if (!v || v.s !== sort || !Array.isArray(v.k)) return null;
  const k = v.k as unknown[];
  const expected = sort === "recent" ? ["string", "string"] : ["number", "string", "number", "string", "string"];
  if (k.length !== expected.length || k.some((x, i) => typeof x !== expected[i])) return null;
  return k as SortKey;
}

export interface TileGroup {
  subDomain: string | null;
  skills: number;
  byState: Record<SixStateValue, number>;
  catalogueSkills: number | null;
}

export interface TilePage<T extends ListableTile> {
  items: T[];
  nextCursor: string | null;
  matched: number;
  groups: TileGroup[];
}

function emptyByState(): Record<SixStateValue, number> {
  return Object.fromEntries(SIX_STATES.map((s) => [s, 0])) as Record<SixStateValue, number>;
}

/**
 * Filter, sort and page one domain's tiles. `groups` count the tiles that
 * match every filter except `state` (so "X of Y" is stable under a state
 * chip); `catalogueSkills` is the catalogue's own count for that sub-domain
 * within the tutor's subjects (and the subject / grade filters).
 */
export function pageTiles<T extends ListableTile>(
  tiles: readonly T[],
  query: SkillListQuery,
  ctx: { domainSubjectKey: string | null; tutorKey: string; catalogue: SkillCatalogue },
): Parsed<TilePage<T>> {
  let after: SortKey | null = null;
  if (query.cursor) {
    after = decodeTileCursor(query.cursor, query.sort);
    if (!after) return { ok: false, code: "invalid_cursor" };
  }
  const sort = query.sort;
  const keyed = tiles.map((t) => ({ t, k: sortKeyOf(t, sort) }));
  keyed.sort((a, b) => compareKeys(a.k, b.k, sort));

  const forGroups = keyed.filter(({ t }) => tileMatches(t, query, ctx, { ignoreState: true }));
  const matching = forGroups.filter(({ t }) => tileMatches(t, query, ctx));
  const remaining = after ? matching.filter(({ k }) => compareKeys(k, after!, sort) > 0) : matching;
  const pageRows = remaining.slice(0, query.limit);
  const last = pageRows[pageRows.length - 1];
  const nextCursor = remaining.length > query.limit && last ? encodeCursor({ s: sort, k: last.k }) : null;

  const tutorSubjects = new Set<string>((TUTOR_SUBJECTS as Record<string, readonly string[]>)[ctx.tutorKey as TutorKey] ?? []);
  const subjectScope = query.filters.subject ? new Set(query.filters.subject.filter((s) => tutorSubjects.has(s))) : tutorSubjects;
  const groupMap = new Map<string | null, TileGroup>();
  for (const { t } of forGroups) {
    const g = groupMap.get(t.subDomain) ?? { subDomain: t.subDomain, skills: 0, byState: emptyByState(), catalogueSkills: null };
    g.skills += 1;
    if ((SIX_STATES as readonly string[]).includes(t.state)) g.byState[t.state as SixStateValue] += 1;
    groupMap.set(t.subDomain, g);
  }
  for (const g of groupMap.values()) {
    if (g.subDomain === null) continue;
    g.catalogueSkills = ctx.catalogue.skills.filter(
      (rec) =>
        rec.subDomain === g.subDomain &&
        subjectScope.has(rec.subject) &&
        (!query.filters.grade || query.filters.grade.includes(rec.gradeBand)),
    ).length;
  }
  const groups = [...groupMap.values()].sort((a, b) =>
    a.subDomain === b.subDomain ? 0 : a.subDomain === null ? 1 : b.subDomain === null ? -1 : cmp(a.subDomain, b.subDomain),
  );

  return { ok: true, value: { items: pageRows.map(({ t }) => t), nextCursor, matched: matching.length, groups } };
}
