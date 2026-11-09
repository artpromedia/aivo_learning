/**
 * Curriculum-mapping preview verdict (CC-12) — pure, isomorphic pieces so
 * the client island and the vitest suite share one rendering rule.
 *
 * curriculum-svc's resolver answers EXACT pins (`status: "resolved"` with
 * `authority` id / edition / language and the server-derived
 * `coverage.state`; `districtId` is nullable — a resolved authority with no
 * seeded district scope is a real answer) or an explicit `status:
 * "unresolved"` verdict with its `reason`, `message`, `availableLanguages`
 * and `candidates`. admin-svc unwraps the latter (a 409 / 404 upstream) to a
 * 200 keeping `upstreamStatus`, so the console renders the verdict as itself
 * instead of a generic "nothing resolved". Every field is optional: an older
 * curriculum-svc answers district + framework only.
 */
export interface JurisdictionPreview {
  status?: "resolved" | "unresolved" | string;
  districtId?: string | null;
  districtName?: string | null;
  frameworkCode?: string | null;
  frameworkName?: string | null;
  authority?: {
    authorityId?: string;
    authorityDisplayName?: string;
    edition?: string;
    language?: string;
    availableLanguages?: string[];
  } | null;
  coverage?: { state?: string; contentServed?: boolean } | null;
  reason?: string;
  message?: string | null;
  availableLanguages?: string[];
  candidates?: { authorityId?: string; displayName?: string }[];
  upstreamStatus?: number;
}

/**
 * One line for the preview panel. A resolved authority is shown even when no
 * seeded district scope exists — with its edition, language and the
 * server-derived coverage state (never a claimed default: absent coverage
 * reads "unknown") — and an unresolved verdict names its explicit reason and
 * the languages a human must choose from.
 */
export function describeJurisdictionPreview(
  data: JurisdictionPreview | undefined,
): { result: string } | { error: string } {
  if (data?.status === "resolved" && data.authority?.authorityId) {
    const scope = data.districtId ? `${data.districtName ?? data.districtId} → ` : "no seeded district scope → ";
    const a = data.authority;
    return {
      result: `${scope}${a.authorityId} (${a.edition ?? "?"}, ${a.language ?? "?"}) · coverage ${data.coverage?.state ?? "unknown"}`,
    };
  }
  if (data?.status === "unresolved" && data.reason) {
    const languages = data.availableLanguages?.length ? ` (languages: ${data.availableLanguages.join(", ")})` : "";
    return { error: `Unresolved: ${data.reason}${languages}${data.message ? ` — ${data.message}` : ""}` };
  }
  if (data?.districtId) {
    // Pre-CC-12 curriculum-svc: district + framework only, no authority pins.
    return {
      result: `${data.districtName ?? data.districtId} → ${data.frameworkName ?? data.frameworkCode ?? "—"} (${data.frameworkCode ?? "?"})`,
    };
  }
  return { error: "No jurisdiction resolved for that location." };
}
