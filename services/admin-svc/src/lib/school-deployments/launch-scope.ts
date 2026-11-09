/**
 * Typed launch-scope configuration for a school deployment (addendum C6).
 *
 * `school_deployments.launch_scope` was free JSON: the console edited it in
 * a raw-JSON textarea and the route stored any object. This module is the
 * contract (`launch-scope.v1`):
 *
 *   subjects?        string[]            curriculum subjects in scope
 *   gradeBands?      string[]            grade bands in scope
 *   grades?          string[] | "all"    explicit grades, or every grade
 *   learnersPlanned? integer 0–1,000,000 planned learner count
 *   language?        BCP 47-style tag    instruction language ("en", "es-MX")
 *   accommodations?  string[]            accommodation keys in scope
 *   contentScopeKey? string              content scope reference
 *
 * WRITE: `validateLaunchScope` refuses unknown keys and wrong types with one
 * field issue per problem (400 VALIDATION, `fields[]`), so nothing untyped is
 * stored from now on. READ: `projectLaunchScope` returns the typed view of
 * whatever is stored and lists any keys a pre-contract row carries that the
 * schema does not know (`unrecognizedKeys`) instead of dropping them; the raw
 * `launchScope` stays on the wire unchanged for current clients.
 */

export const LAUNCH_SCOPE_SCHEMA = "launch-scope.v1";

export interface LaunchScopeV1 {
  subjects?: string[];
  gradeBands?: string[];
  grades?: string[] | "all";
  learnersPlanned?: number;
  language?: string;
  accommodations?: string[];
  contentScopeKey?: string;
}

export interface LaunchScopeIssue {
  field: string;
  message: string;
}

const KEYS = ["subjects", "gradeBands", "grades", "learnersPlanned", "language", "accommodations", "contentScopeKey"] as const;
const TOKEN_RE = /^[A-Za-z0-9 _.:+-]{1,64}$/;
const LANGUAGE_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/;
const MAX_LIST = 50;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function tokenList(v: unknown, field: string, issues: LaunchScopeIssue[]): string[] | undefined {
  if (!Array.isArray(v) || v.length > MAX_LIST || !v.every((x) => typeof x === "string" && TOKEN_RE.test(x.trim()))) {
    issues.push({ field, message: `must be an array of up to ${MAX_LIST} short strings` });
    return undefined;
  }
  return [...new Set(v.map((x) => (x as string).trim()))];
}

/** Validate a launch scope for storage. `value` is set only when there are no issues. */
export function validateLaunchScope(input: unknown): { value?: LaunchScopeV1; issues: LaunchScopeIssue[] } {
  const issues: LaunchScopeIssue[] = [];
  if (!isRecord(input)) return { issues: [{ field: "launchScope", message: "launchScope object is required" }] };
  const out: LaunchScopeV1 = {};
  for (const key of Object.keys(input)) {
    if (!(KEYS as readonly string[]).includes(key)) {
      issues.push({ field: `launchScope.${key}`, message: `unknown key; ${LAUNCH_SCOPE_SCHEMA} accepts ${KEYS.join(", ")}` });
    }
  }
  const v = input;
  if (v.subjects !== undefined) out.subjects = tokenList(v.subjects, "launchScope.subjects", issues);
  if (v.gradeBands !== undefined) out.gradeBands = tokenList(v.gradeBands, "launchScope.gradeBands", issues);
  if (v.accommodations !== undefined) out.accommodations = tokenList(v.accommodations, "launchScope.accommodations", issues);
  if (v.grades !== undefined) {
    if (v.grades === "all") out.grades = "all";
    else out.grades = tokenList(v.grades, "launchScope.grades", issues);
  }
  if (v.learnersPlanned !== undefined) {
    if (!Number.isInteger(v.learnersPlanned) || (v.learnersPlanned as number) < 0 || (v.learnersPlanned as number) > 1_000_000) {
      issues.push({ field: "launchScope.learnersPlanned", message: "must be an integer from 0 to 1,000,000" });
    } else out.learnersPlanned = v.learnersPlanned as number;
  }
  if (v.language !== undefined) {
    if (typeof v.language !== "string" || !LANGUAGE_RE.test(v.language)) {
      issues.push({ field: "launchScope.language", message: "must be a language tag such as en or es-MX" });
    } else out.language = v.language;
  }
  if (v.contentScopeKey !== undefined) {
    if (typeof v.contentScopeKey !== "string" || !TOKEN_RE.test(v.contentScopeKey)) {
      issues.push({ field: "launchScope.contentScopeKey", message: "must be a short string" });
    } else out.contentScopeKey = v.contentScopeKey;
  }
  if (issues.length > 0) return { issues };
  // Drop undefined entries so the stored JSON carries only what was sent.
  for (const k of Object.keys(out) as (keyof LaunchScopeV1)[]) if (out[k] === undefined) delete out[k];
  return { value: out, issues };
}

export interface LaunchScopeProjection {
  schema: typeof LAUNCH_SCOPE_SCHEMA;
  subjects: string[];
  gradeBands: string[];
  grades: string[] | "all" | null;
  learnersPlanned: number | null;
  language: string | null;
  accommodations: string[];
  contentScopeKey: string | null;
  /** Keys a pre-contract row stores that launch-scope.v1 does not define. */
  unrecognizedKeys: string[];
  /** Typed fields whose stored value failed validation (left null/empty here). */
  invalidFields: string[];
}

/** Typed read projection of a stored launch scope (never throws). */
export function projectLaunchScope(stored: unknown): LaunchScopeProjection {
  const raw = isRecord(stored) ? stored : {};
  const unrecognizedKeys = Object.keys(raw).filter((k) => !(KEYS as readonly string[]).includes(k)).sort();
  const known: Record<string, unknown> = {};
  for (const k of KEYS) if (raw[k] !== undefined) known[k] = raw[k];
  const invalidFields: string[] = [];
  let typed: LaunchScopeV1 = {};
  const checked = validateLaunchScope(known);
  if (checked.value) typed = checked.value;
  else {
    // Validate field by field so one bad field does not hide the others.
    for (const k of KEYS) {
      if (known[k] === undefined) continue;
      const one = validateLaunchScope({ [k]: known[k] });
      if (one.value) Object.assign(typed, one.value);
      else invalidFields.push(k);
    }
  }
  return {
    schema: LAUNCH_SCOPE_SCHEMA,
    subjects: typed.subjects ?? [],
    gradeBands: typed.gradeBands ?? [],
    grades: typed.grades ?? null,
    learnersPlanned: typed.learnersPlanned ?? null,
    language: typed.language ?? null,
    accommodations: typed.accommodations ?? [],
    contentScopeKey: typed.contentScopeKey ?? null,
    unrecognizedKeys,
    invalidFields,
  };
}
