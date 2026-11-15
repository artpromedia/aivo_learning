/**
 * The ONE attestation rule (O9) shared by the K12 bank validator
 * (scripts/curriculum/k12-3-validate-bank.mjs) and the studio checklist tests
 * (packages/lesson-shell/tests/studio-kind-checklist.test.ts,
 * services/learning-svc/tests/studio-practice-copy-attestation.test.ts and the
 * web twin apps/web/.../studioKindChecklist.test.ts).
 *
 * Owner-accepted default (2026-11-15): a review record names a human act in
 * exactly one of two forms:
 *
 *   owner-attested:<YYYY-MM-DD>
 *       the repository owner's dated attestation (the form every stored
 *       record uses today; its meaning is unchanged);
 *   reviewer:<name>; role:<role>; date:<YYYY-MM-DD>
 *       a named human reviewer with their role and the date of the review
 *       (for example the independent subject-specialist review O11 asks
 *       for).
 *
 * Refused in both validators: anything else (a bare name, a name without a
 * role or date), an impossible calendar date, placeholder text, and any AI or
 * system identity in the name or role ("an AI system can never record a
 * review": docs/learning-experience/content-review-packet.md). The rule only
 * checks the form; it records nothing and never refreshes a digest.
 */
import { PLACEHOLDER_RE } from "./k12-quality-check.mjs";

export const ATTESTATION_FORMS = "owner-attested:<YYYY-MM-DD> or reviewer:<name>; role:<role>; date:<YYYY-MM-DD>";

const OWNER_RE = /^owner-attested:(\d{4}-\d{2}-\d{2})$/;
const NAMED_RE = /^reviewer:([^;]*);[ ]?role:([^;]*);[ ]?date:([^;]*)$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A field that only stands in for a value. */
const BARE_PLACEHOLDER_RE =
  /^(?:n\/?a|none|null|nil|unknown|pending|anonymous|anon|someone|somebody|reviewer|name|role|date|x+|-+|_+|\?+|\.+|yyyy-mm-dd)$/i;
const TEMPLATE_RE = /[<>{}[\]]/;

/**
 * AI identities, matched as whole words, case-insensitively, in the name and
 * in the role. "assistant" alone is not here: a teaching assistant is a human
 * role; "AI assistant" is caught by "ai".
 */
const AI_IDENTITY_RE = new RegExp(
  "\\b(?:" +
    [
      "a\\.?i\\.?",
      "llms?",
      "(?:chat)?gpt[\\w.-]*",
      "claude[\\w.-]*",
      "anthropic",
      "open ?ai",
      "gemini",
      "bard",
      "copilot",
      "mistral",
      "llama[\\w.-]*",
      "(?:chat)?bots?",
      "language models?",
      "aivo-[\\w-]+",
    ].join("|") +
    ")\\b",
  "i",
);

/**
 * System identities: a process, account or tool rather than a person. Refused
 * anywhere in the reviewer's NAME; in the ROLE only when the whole role is one
 * of them (a "school system math coordinator" is a person's role).
 */
const SYSTEM_WORDS = [
  "system",
  "automated",
  "automation",
  "auto",
  "scripts?",
  "pipelines?",
  "ci",
  "github[ -]actions?",
  "workflows?",
  "generators?",
  "generated",
  "models?",
  "machines?",
  "agents?",
  "root",
  "service(?: account)?",
].join("|");
const SYSTEM_IDENTITY_RE = new RegExp(`\\b(?:${SYSTEM_WORDS})\\b`, "i");
const WHOLE_SYSTEM_ROLE_RE = new RegExp(`^(?:${SYSTEM_WORDS})$`, "i");

function realDate(text) {
  const m = DATE_RE.exec(text);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function fieldProblem(label, raw) {
  const value = raw.trim();
  if (!value) return `${label} is blank`;
  if (PLACEHOLDER_RE.test(value) || BARE_PLACEHOLDER_RE.test(value) || TEMPLATE_RE.test(value)) return "placeholder text";
  if (!/\p{L}/u.test(value)) return `${label} names no one`;
  if (AI_IDENTITY_RE.test(value)) return `${label} is an AI or system identity`;
  if (label === "name" ? SYSTEM_IDENTITY_RE.test(value) : WHOLE_SYSTEM_ROLE_RE.test(value)) return `${label} is an AI or system identity`;
  return null;
}

/**
 * Parse an accepted attestation, or return null.
 * @param {unknown} value
 * @returns {{ form: "owner", date: string } | { form: "named-reviewer", name: string, role: string, date: string } | null}
 */
export function parseAttestation(value) {
  return attestationProblem(value) === null ? parseUnchecked(value) : null;
}

function parseUnchecked(value) {
  const owner = OWNER_RE.exec(value);
  if (owner) return { form: "owner", date: owner[1] };
  const named = NAMED_RE.exec(value);
  return { form: "named-reviewer", name: named[1].trim(), role: named[2].trim(), date: named[3].trim() };
}

/**
 * Why `value` is not an accepted attestation, or null when it is one.
 * A placeholder always answers exactly "placeholder text".
 * @param {unknown} value
 * @returns {string | null}
 */
export function attestationProblem(value) {
  if (typeof value !== "string" || value.trim() === "") return "must name who attested";
  if (value !== value.trim() || /[\r\n\t]/.test(value)) return `must be ${ATTESTATION_FORMS}, with no surrounding whitespace`;
  if (PLACEHOLDER_RE.test(value) || BARE_PLACEHOLDER_RE.test(value) || TEMPLATE_RE.test(value)) return "placeholder text";
  if (value.startsWith("owner-attested")) {
    const owner = OWNER_RE.exec(value);
    if (!owner) return `must be ${ATTESTATION_FORMS}`;
    return realDate(owner[1]) ? null : `owner-attested date ${owner[1]} is not a calendar date`;
  }
  const named = NAMED_RE.exec(value);
  if (!named) {
    if (AI_IDENTITY_RE.test(value) || SYSTEM_IDENTITY_RE.test(value)) return "is an AI or system identity";
    return `must be ${ATTESTATION_FORMS}`;
  }
  const nameProblem = fieldProblem("name", named[1]);
  if (nameProblem) return nameProblem;
  const roleProblem = fieldProblem("role", named[2]);
  if (roleProblem) return roleProblem;
  const date = named[3].trim();
  if (BARE_PLACEHOLDER_RE.test(date) || PLACEHOLDER_RE.test(date)) return "placeholder text";
  if (!DATE_RE.test(date)) return "date must be YYYY-MM-DD";
  if (!realDate(date)) return `date ${date} is not a calendar date`;
  return null;
}

/** @param {unknown} value */
export const isAcceptedAttestation = (value) => attestationProblem(value) === null;
