/**
 * @aivo/identity-display — one implementation of "how do we show a person".
 *
 * Every shell (web sidebar, web topbar, native tab header, native rail, native
 * More sheet) renders the AUTHENTICATED user: their real name, their real
 * avatar, initials generated from that name. Nothing here invents a persona,
 * and nothing here will ever return a raw identifier as a label — showing
 * `learnerId.slice(0, 8)…` to a parent is the defect this package exists to
 * make impossible.
 */

/** A name that has not resolved yet. Callers render a localized placeholder. */
export const UNRESOLVED = "";

const SEPARATORS = /[\s 　·,]+/;

/**
 * Split a string into grapheme clusters so emoji, combining marks and
 * surrogate pairs each count as one visible character. Falls back to code
 * points where Intl.Segmenter is unavailable (older RN runtimes).
 */
function graphemes(value: string): string[] {
  const Segmenter = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Segmenter) {
    return Array.from(new Segmenter(undefined, { granularity: "grapheme" }).segment(value), (s) => s.segment);
  }
  return Array.from(value);
}

/** True for scripts that read as whole words per character (CJK). */
function isIdeographic(char: string): boolean {
  return /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/.test(char);
}

/**
 * Generated initials: first grapheme of the first name token plus first
 * grapheme of the last token.
 *
 * - "Sarah Hill" → "SH"
 * - "Prince" → "P"                    (single-name users get one letter)
 * - "李明"   → "李"                    (CJK reads as one glyph, never "李明")
 * - "María del Carmen Ruiz" → "MR"    (first + last, particles skipped)
 * - ""       → ""                     (caller shows an avatar icon instead)
 */
export function initialsFrom(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return UNRESOLVED;

  const tokens = trimmed.split(SEPARATORS).filter(Boolean);
  if (tokens.length === 0) return UNRESOLVED;

  const first = graphemes(tokens[0])[0] ?? "";
  if (isIdeographic(first)) return first;
  if (tokens.length === 1) return first.toLocaleUpperCase();

  const last = graphemes(tokens[tokens.length - 1])[0] ?? "";
  if (isIdeographic(last)) return last;
  return (first + last).toLocaleUpperCase();
}

/** The name people call someone: their first token, or the whole name. */
export function shortNameFrom(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return UNRESOLVED;
  return trimmed.split(SEPARATORS).filter(Boolean)[0] ?? trimmed;
}

/**
 * Resolve a display name from whatever the caller managed to read, in
 * preference order, and return `null` when nothing real is available.
 *
 * Returning null is the point: a caller that gets null must render a localized
 * placeholder ("this learner", "Loading…", "Name unavailable") — it must NOT
 * fall back to an id. Ids are opaque database keys; they are not names, they
 * leak internal identifiers into screenshots and support tickets, and they tell
 * a parent nothing about which of their children a row refers to.
 */
export function displayName(...candidates: (string | null | undefined)[]): string | null {
  for (const candidate of candidates) {
    const trimmed = (candidate ?? "").trim();
    if (trimmed) return trimmed;
  }
  return null;
}

export function displayNameFor(input: {
  name?: string | null;
  email?: string | null;
  userId?: string | null;
}): string | null {
  const name = (input.name ?? "").trim();
  const userId = (input.userId ?? "").trim();
  const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
  const opaqueId = /^(ppl|usr|user|lrn|ten|stf|acct)[-_]/i;
  const opaqueHex = /^[\da-f]{8,}$/i;
  if (
    name &&
    name !== userId &&
    !opaqueId.test(name) &&
    !uuid.test(name) &&
    !opaqueHex.test(name) &&
    /\p{L}/u.test(name)
  ) {
    return name;
  }

  const localPart = (input.email ?? "").trim().split("@", 1)[0] ?? "";
  const firstToken = localPart.split(/[._+-]/, 1)[0] ?? "";
  return /\p{L}/u.test(firstToken)
    ? firstToken.charAt(0).toLocaleUpperCase() + firstToken.slice(1)
    : null;
}

/** Badge counts are capped so a runaway unread total can't break the chrome. */
export function badgeCount(count: number, cap = 99): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > cap ? `${cap}+` : String(Math.floor(count));
}
