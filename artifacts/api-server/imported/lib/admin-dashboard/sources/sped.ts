import "server-only";

/**
 * SPED Lead source readers (redesign Phase 4/8). A DISTINCT authorized
 * subset of the school read model: review deadlines, active IEPs, caseload,
 * interventions, consent, and read-only staff context (classes with IEP
 * learners). Principal-only sources (imports, rostering, staff management)
 * are NOT in this module's vocabulary at all — a SPED session cannot
 * express fetching them. The service additionally narrows its projection
 * for SPED_LEAD tokens (no class mastery, no parent emails — P1-2), so
 * forbidden fields are never serialized to this session either.
 */
import type { AdminSourceResult } from "@aivo/admin-contracts";
import type { SessionData } from "@/lib/auth/session";
import { readSchoolSources, type SchoolSourceBag } from "./school";

import { SPED_SOURCE_KEYS, type SpedSourceKey } from "./keys";

export { SPED_SOURCE_KEYS };
export type { SpedSourceKey };

export interface SpedSourceBag {
  schoolSummary?: SchoolSourceBag["schoolSummary"];
  /** Review deadlines: window counts + the capped preview list. */
  reviewDeadlines?: SchoolSourceBag["schoolIep"];
  /** Active IEPs ride the same legal-obligation read model. */
  activeIeps?: SchoolSourceBag["schoolIep"];
  caseload?: SchoolSourceBag["caseload"];
  interventions?: SchoolSourceBag["interventions"];
  consent?: SchoolSourceBag["consent"];
  /** Read-only staff context: classes with IEP learners (mastery never present). */
  spedClasses?: SchoolSourceBag["classHealth"];
  /** Own audited actions (query-narrowed server-side for SPED sessions). */
  spedActivity?: SchoolSourceBag["auditActivity"];
  /** META (not a source): what window the endpoint actually applied. */
  periodResolution?: SchoolSourceBag["periodResolution"];
}

/** Which school-read keys back each SPED source. */
const BACKING: Record<
  SpedSourceKey,
  "schoolSummary" | "schoolIep" | "caseload" | "interventions" | "consent" | "classHealth" | "auditActivity"
> = {
  schoolSummary: "schoolSummary",
  reviewDeadlines: "schoolIep",
  activeIeps: "schoolIep",
  caseload: "caseload",
  interventions: "interventions",
  consent: "consent",
  spedClasses: "classHealth",
  spedActivity: "auditActivity",
};

export async function readSpedSources(
  session: SessionData,
  schoolId: string,
  keys: readonly SpedSourceKey[],
  period?: string,
): Promise<SpedSourceBag> {
  const want = new Set(keys);
  const schoolKeys = [...new Set([...want].map((k) => BACKING[k]))];
  const schoolBag = await readSchoolSources(session, schoolId, schoolKeys, "caseload", period);
  const bag: SpedSourceBag = {};
  if (want.has("schoolSummary")) bag.schoolSummary = schoolBag.schoolSummary;
  if (want.has("reviewDeadlines")) bag.reviewDeadlines = schoolBag.schoolIep;
  if (want.has("activeIeps")) bag.activeIeps = schoolBag.schoolIep;
  if (want.has("caseload")) bag.caseload = schoolBag.caseload;
  if (want.has("interventions")) bag.interventions = schoolBag.interventions;
  if (want.has("consent")) bag.consent = schoolBag.consent;
  if (want.has("spedClasses")) bag.spedClasses = schoolBag.classHealth;
  if (want.has("spedActivity")) bag.spedActivity = schoolBag.auditActivity;
  if (schoolBag.periodResolution) bag.periodResolution = schoolBag.periodResolution;
  return bag;
}

/** Every result in a SPED bag, for snapshot roll-up. Skips META entries
 *  (periodResolution) — only envelopes with a read state participate. */
export function spedBagResults(bag: SpedSourceBag): AdminSourceResult<unknown>[] {
  const seen = new Set<AdminSourceResult<unknown>>();
  for (const value of Object.values(bag)) {
    if (value && typeof (value as { state?: unknown }).state === "string") {
      seen.add(value as AdminSourceResult<unknown>);
    }
  }
  return [...seen];
}
