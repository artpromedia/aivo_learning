/**
 * Learner-scoped post-PIN `returnTo` validation.
 *
 * The parent-side handoff links (homework rows, learner-profile header, the
 * sessions ready-hero) deep-link the PIN gate with a `returnTo` destination
 * (e.g. `/learner/stage/nova`), which the gate forwards into `signInLearner`'s
 * FormData. Anything a form field carries is attacker-controllable, so the
 * server action never redirects to it raw — it goes through this validator,
 * which fails closed to the learner home.
 *
 * Lives in its own module (NOT in lib/auth/actions.ts) deliberately: that file
 * is `"use server"`, where Next only allows async server-action exports — a
 * sync pure-function export would break the build. Keeping it pure and
 * framework-free also lets unit tests exercise it directly
 * (see learner-return-to.test.ts).
 */

/** Hard cap on accepted length — a legit learner path is a few dozen chars. */
const MAX_LEN = 400;

// Conservative allow-list for path + query characters. Anything outside it
// (whitespace, quotes, angle brackets, '#', '\', ':', control or non-ASCII
// chars, …) rejects the whole value.
const SAFE_CHARS = /^[A-Za-z0-9\-._~/?&=%+]*$/;

/**
 * Returns `raw` only when it is a same-site path pinned to the learner
 * surface; otherwise returns the safe default `"/learner"`.
 *
 * To pass, `raw` must satisfy ALL of:
 *   - starts with "/learner" at an exact segment boundary — "/learner",
 *     "/learner/…" or "/learner?…" (so "/learnerX" / "/learners" fail);
 *   - contains no "//" (protocol-relative jump), no backslash (browsers treat
 *     "/\" like "//"), and no ":" (no scheme smuggling);
 *   - is shorter than 400 chars and uses only URL-safe characters;
 *   - contains no dot segments, plain or %2e-encoded — browsers normalize
 *     "/learner/../parent" (and "/learner/%2e%2e/parent") ABOVE the /learner
 *     scope before navigating, which would defeat the prefix pin.
 *
 * A query string is allowed (e.g. "/learner?mode=homework").
 */
export function safeLearnerReturnTo(raw: string | null): string {
  const FALLBACK = "/learner";
  if (typeof raw !== "string" || raw.length === 0) return FALLBACK;
  if (raw.length >= MAX_LEN) return FALLBACK;
  if (raw !== "/learner" && !raw.startsWith("/learner/") && !raw.startsWith("/learner?")) {
    return FALLBACK;
  }
  if (raw.includes("//") || raw.includes("\\") || raw.includes(":")) return FALLBACK;
  if (!SAFE_CHARS.test(raw)) return FALLBACK;
  const path = raw.split("?", 1)[0];
  for (const segment of path.split("/")) {
    const normalized = segment.replace(/%2e/gi, ".");
    if (normalized === "." || normalized === "..") return FALLBACK;
  }
  return raw;
}
