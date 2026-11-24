/**
 * A scan for field names that must never appear in a document a learner's
 * client receives: answer keys, rubric internals, scoring thresholds,
 * learner and profile record ids, model prompts, review notes and
 * provenance. It checks NAMES; the strict schemas are what keep unknown
 * fields out, and this is the second lock.
 *
 * Client-safe: no imports.
 */

/** Names that are a server-held field outright (compared without case, `_` or `-`). */
export const SERVER_HELD_FIELD_NAMES = [
  "key",
  "keys",
  "answer",
  "answers",
  "correct",
  "iscorrect",
  "solution",
  "solutions",
  "expected",
  "rubric",
  "criteria",
  "lookfor",
  "misconception",
  "threshold",
  "thresholds",
  "score",
  "scores",
  "scoring",
  "masterydelta",
  "learnerid",
  "studentid",
  "userid",
  "tenantid",
  "profileid",
  "iep",
  "diagnosis",
  "prompt",
  "systemprompt",
  "reviewnotes",
  "reviewreceipt",
  "rationale",
  "teacherrationale",
  "modelversion",
  "providerrequestid",
  "inputfingerprint",
] as const;

/** Parts of a name that mark a server-held field wherever they occur. */
const SERVER_HELD_NAME_PARTS = ["answer", "rubric", "threshold", "scor", "prompt", "learnerid", "profileid", "studentid"] as const;

/**
 * Names this contract does carry that contain one of those parts. Each is
 * an opaque name or reference, not the thing itself:
 *   - `learnerKey`, `draftKey`, `stepKey`, `attemptKey`, `instanceKey`,
 *     `itemKey`: keys in the sense of names, not answer keys;
 *   - `rubricId`, `rubricVersion`: which rubric is bound, never its content.
 */
export const LEARNER_SAFE_NAME_EXCEPTIONS = ["learnerkey", "draftkey", "stepkey", "attemptkey", "instancekey", "itemkey", "rubricid", "rubricversion"] as const;

const normalize = (name: string) => name.toLowerCase().replace(/[_\-\s]/g, "");

/** True when a field name is one a learner's client must never be sent. */
export function isServerHeldFieldName(name: string): boolean {
  const flat = normalize(name);
  if ((LEARNER_SAFE_NAME_EXCEPTIONS as readonly string[]).includes(flat)) return false;
  if ((SERVER_HELD_FIELD_NAMES as readonly string[]).includes(flat)) return true;
  if (flat.endsWith("key") || flat.endsWith("keys")) return true;
  return SERVER_HELD_NAME_PARTS.some((part) => flat.includes(part));
}

/** Every path in `value` whose last field name is server-held. Empty = clean. */
export function findServerHeldFields(value: unknown, path = "$"): string[] {
  if (Array.isArray(value)) return value.flatMap((item, index) => findServerHeldFields(item, `${path}[${index}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([name, child]) => [...(isServerHeldFieldName(name) ? [`${path}.${name}`] : []), ...findServerHeldFields(child, `${path}.${name}`)]);
}
