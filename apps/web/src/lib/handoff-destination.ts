export const HANDOFF_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SYLLABUS_VERSION_QUERY = /^\?versionId=[A-Za-z0-9_-]{1,128}$/;

export function isHandoffDestination(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 512 || !value.startsWith("/") || value.startsWith("//") || /[\\#]|[a-z][a-z0-9+.-]*:/i.test(value)) return false;
  try {
    const url = new URL(value, "https://handoff.invalid");
    return url.origin === "https://handoff.invalid" && url.pathname + url.search === value &&
      ([/^\/teacher\/quizzes\/[^/?#]+\/submissions\/[^/?#]+$/, /^\/teacher\/access$/, /^\/therapist\/iep-input\/[^/?#]+$/, /^\/teacher\/review-queue$/].some((pattern) => pattern.test(url.pathname)) ||
        // Curriculum draft opened from the native review: exactly one version, nothing else in the query.
        (url.pathname === "/teacher/syllabus" && SYLLABUS_VERSION_QUERY.test(url.search)));
  } catch { return false; }
}
