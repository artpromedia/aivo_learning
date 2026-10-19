/**
 * Governing-profile lookup with typed outcomes (Child-Profile Adaptive
 * Teaching pack, Oct 2026 — finding A07, prompt B2).
 *
 * The lesson shell used to catch an approved-profile read failure, log
 * "planning without access-profile evidence", and continue — so a database
 * hiccup was indistinguishable from "this learner has no approved profile",
 * and REQUIRED accommodations recorded on the approved revision could be
 * silently lost from the lesson. This module keeps the cases apart:
 *
 *   approved                — the governing revision (shared selector,
 *                             tenant-scoped) plus its required accommodations;
 *   none_on_file            — truthfully no approved revision: planning
 *                             proceeds from brain/baseline evidence only;
 *   authority_withdrawn     — positive evidence the revision may not govern
 *                             new processing (guardian requested changes;
 *                             child_data_collection consent withdrawn or
 *                             expired). Never revived as "last known good";
 *   temporarily_unavailable — the reads failed (after one retry): the caller
 *                             returns a recoverable state instead of serving
 *                             a lesson that may be missing accommodations.
 */
import { and, desc, eq } from "drizzle-orm";
import { consents, selectGoverningRevision, type LearnerAdaptiveProfileRevision } from "@aivo/db";

export type GoverningProfileLookup =
  | { status: "approved"; revision: LearnerAdaptiveProfileRevision; requiredAccommodations: string[] }
  | { status: "none_on_file" }
  | {
      status: "authority_withdrawn";
      reason: "guardian_changes_requested" | "consent_withdrawn" | "consent_expired";
      revisionId: string | null;
    }
  | { status: "temporarily_unavailable"; error: string };

export type GoverningProfileStatus = GoverningProfileLookup["status"];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

/** Required (never-fade) accommodations recorded on a revision. */
export function requiredAccommodationsOf(revision: { accommodations?: unknown } | null): string[] {
  const entries = Array.isArray(revision?.accommodations)
    ? (revision!.accommodations as Array<{ accommodation?: unknown; required?: unknown }>)
    : [];
  return entries
    .filter((a) => a && a.required === true && typeof a.accommodation === "string")
    .map((a) => a.accommodation as string)
    .sort();
}

async function readOnce(
  db: DbLike,
  scope: { tenantId: string; learnerId: string },
  now: Date,
): Promise<GoverningProfileLookup> {
  const revision = await selectGoverningRevision(db, scope);

  // Only the LATEST decision for the teaching-relevant purpose counts: a
  // re-grant after a withdrawal reopens processing; absence is legacy
  // (enforced upstream at build time), never a withdrawal.
  const [latestConsent] = await db
    .select({
      granted: consents.granted,
      revokedAt: consents.revokedAt,
      effectiveUntil: consents.effectiveUntil,
    })
    .from(consents)
    .where(and(eq(consents.subjectId, scope.learnerId), eq(consents.consentType, "child_data_collection")))
    .orderBy(desc(consents.createdAt))
    .limit(1);
  if (latestConsent) {
    if (latestConsent.granted === false || latestConsent.revokedAt) {
      return { status: "authority_withdrawn", reason: "consent_withdrawn", revisionId: revision?.id ?? null };
    }
    if (latestConsent.effectiveUntil && new Date(latestConsent.effectiveUntil).getTime() < now.getTime()) {
      return { status: "authority_withdrawn", reason: "consent_expired", revisionId: revision?.id ?? null };
    }
  }

  if (!revision) return { status: "none_on_file" };
  if (revision.guardianReviewStatus === "changes_requested") {
    return { status: "authority_withdrawn", reason: "guardian_changes_requested", revisionId: revision.id };
  }
  return { status: "approved", revision, requiredAccommodations: requiredAccommodationsOf(revision) };
}

export async function lookupGoverningProfile(
  db: DbLike,
  scope: { tenantId: string; learnerId: string },
  opts: { now?: Date; retries?: number } = {},
): Promise<GoverningProfileLookup> {
  const attempts = 1 + Math.max(0, opts.retries ?? 1);
  let lastError = "unknown";
  for (let i = 0; i < attempts; i++) {
    try {
      return await readOnce(db, scope, opts.now ?? new Date());
    } catch (err) {
      lastError = String(err);
    }
  }
  return { status: "temporarily_unavailable", error: lastError };
}
