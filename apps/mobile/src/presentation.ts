/**
 * Presentation rules for incomplete learner records (design spec AIVO-DR-0021-C §09,
 * handoff §05). One module, used by both platforms: mobile imports it directly
 * (`@mobile/presentation`).
 *
 * Every function here is total: no throw, no "undefined" in output, no fabricated
 * value. Absence renders as absence: a missing age is null (render nothing or the
 * localized "Age not provided"), never `Age 0`; a grade never double-prefixes into
 * `Grade Grade 4`.
 *
 * i18n rule (redesign D9): nothing in this module returns English. Grade bands
 * come back as KEY descriptors ({@link GradeBandLabel}) that the render site
 * resolves through its translator (mobile.components.learnerMeta.grade.*), so
 * "Grades 3–5" exists in ten catalogs instead of one hardcoded string here.
 */

/** The closed grade-band label vocabulary the catalogs carry. */
export type GradeBandLabel =
  | { key: "range"; params: { from: string; to: string } }
  | { key: "single"; params: { grade: string } }
  | { key: "kindergarten" }
  | { key: "kToTwo" }
  | { key: "preK" }
  /**
   * Server-provided text that is already a human label this build has no key
   * for ("Transition"). Rendered as sent: honest passthrough, never guessed
   * into a neighbouring key.
   */
  | { key: "asIs"; text: string };

/**
 * g35 · 3-5 · "Grade 4" · 4 → a key descriptor for the render site's t().
 * Total: null in, null out; normalizes existing "Grade(s) " prefixes so a
 * "Grades 3–5" round trip resolves to the same key (no double prefixing).
 */
export function formatGradeBand(raw: string | number | null | undefined): GradeBandLabel | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const bare = s.replace(/^(grades?\s+)+/i, "").trim(); // strip existing prefix(es): "Grade Grade 4" normalizes too
  const gCode = bare.match(/^g(\d)(\d{1,2})$/i); // g35 · g68 · g912
  if (gCode) return { key: "range", params: { from: gCode[1]!, to: gCode[2]! } };
  const range = bare.match(/^(\d{1,2})\s*[-–]\s*(\d{1,2})$/); // 3-5
  if (range) return { key: "range", params: { from: range[1]!, to: range[2]! } };
  const single = bare.match(/^(\d{1,2})(st|nd|rd|th)?$/i); // 4 · 4th
  if (single) return { key: "single", params: { grade: single[1]! } };
  if (/^k$/i.test(bare)) return { key: "kindergarten" };
  if (/^k-?2$/i.test(bare)) return { key: "kToTwo" };
  if (/^pre-?k$/i.test(bare)) return { key: "preK" };
  return { key: "asIs", text: bare }; // already human ("Transition", "Kindergarten" spelled out)
}

/** age 0 / null / negative = UNKNOWN. Never rendered as an age. */
export function formatAge(age: number | null | undefined): string | null {
  return typeof age === "number" && Number.isFinite(age) && age > 0 ? String(age) : null;
}

/** Initials from present name parts only: single-name learner → one letter. */
export function initialsFor(...parts: Array<string | null | undefined>): string {
  return parts
    .flatMap((p) => (p ?? "").trim().split(/\s+/))
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** firstName wins; ids are never names. `fallback` is a localized stand-in. */
export function displayName(
  learner: { firstName?: string | null; lastName?: string | null } | null | undefined,
  fallback: string,
): string {
  const first = (learner?.firstName ?? "").trim();
  if (first) return first;
  const last = (learner?.lastName ?? "").trim();
  return last || fallback;
}

/**
 * Distinguishes a real 0 from a failed read: null = render no chip at all.
 * Returns a NUMBER (the caller's t() owns the words); the null-versus-zero
 * honesty is the contract here. Adult-facing surfaces only: the learner
 * recognition surface (D6) renders no streak at all.
 */
export function formatStreak(days: number | null | undefined, readFailed: boolean): number | null {
  if (readFailed) return null;
  return typeof days === "number" && Number.isFinite(days) && days >= 0 ? days : null;
}

/** Guard for any interpolation reaching the UI. */
export function safeText(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return s === "undefined" || s === "null" || s === "NaN" ? "" : s;
}

/**
 * Localized relative day for a REAL timestamp ("yesterday", "2 days ago"):
 * the W1 recency labels (recently-visited pills, homework "added {when}").
 * Total: an unparseable/absent timestamp renders as absence (null), never as
 * "today". A fabricated recency would be a truthfulness failure.
 */
export function relativeDay(iso: string | null | undefined, locale?: string): string | null {
  const at = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(at)) return null;
  const days = Math.round((Date.now() - at) / 86_400_000);
  try {
    return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-days, "day");
  } catch {
    return new Date(at).toLocaleDateString();
  }
}
