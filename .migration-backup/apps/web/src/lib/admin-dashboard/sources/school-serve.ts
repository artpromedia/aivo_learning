import "server-only";

/**
 * School serve-posture sources (adult-console follow-up; design "School
 * admin" lens + design_handoff README §7).
 *
 * Two school-scoped reads the admin-svc school overview does NOT carry, taken
 * from the stores that actually hold the facts:
 *
 *   tutorReadiness  — the honest-serve provenance stamped on every completed
 *                     lesson (`contentSource` / `generationMode` /
 *                     `fallbackReason`, ADR 0014 Decision 6), aggregated per
 *                     tutor over the recent window.
 *   personalizationConsent
 *                   — `brain_states.approval_status`, the gate that decides
 *                     whether a learner gets a personalized lesson at all
 *                     (approved|amended may teach; pending_parent_review waits
 *                     on a parent; declined stays on deterministic authored
 *                     lessons).
 *
 * Honesty rules the reader keeps:
 *   - a read failure yields state "unavailable" with data null — nothing is
 *     defaulted to zero;
 *   - an empty read is EMPTY, and the builder turns that into "no recent
 *     sessions" per tutor rather than a healthy claim;
 *   - counts only: no learner ids, names, or session contents leave here.
 *
 * The fold itself lives in ./serve-provenance (pure, unit-tested).
 */
import { and, eq, gte } from "drizzle-orm";
import type { AdminSourceResult, AdminSourceScope } from "@aivo/admin-contracts";
import {
  TUTOR_READINESS_WINDOW_DAYS,
  aggregateTutorServes,
  latestSummaryAt,
  tallyApprovalStatus,
  type PersonalizationConsentRead,
  type TutorReadinessRead,
} from "./serve-provenance";

export {
  TUTOR_READINESS_WINDOW_DAYS,
  aggregateTutorServes,
  smallCellThreshold,
  tallyApprovalStatus,
} from "./serve-provenance";
export type {
  PersonalizationConsentRead,
  TutorReadinessRead,
  TutorServeAggregate,
} from "./serve-provenance";

export interface SchoolServeSourceBag {
  tutorReadiness?: AdminSourceResult<TutorReadinessRead>;
  personalizationConsent?: AdminSourceResult<PersonalizationConsentRead>;
}

const READINESS_SOURCE = "web · lesson session summaries · serve provenance";
const CONSENT_SOURCE = "web · learning profiles · approval status";

function failed<T>(
  source: string,
  readAt: string,
  reasonCode: string,
  scope: AdminSourceScope,
): AdminSourceResult<T> {
  return { state: "unavailable", data: null, source, readAt, reasonCode, retryable: true, scope };
}

/**
 * Read both school serve sources. Never throws: a failing read degrades its
 * own card.
 *
 * Scope identity (school-scope canonicalization): `tenantId` is the
 * verified ORGANIZATION from the session and is what keys the two reads —
 * `web_lesson_shell_summaries` and `brain_states` carry a tenant column,
 * not a campus column. `schoolId` is the resolved campus, carried on the
 * envelope for attribution. For a single-campus tenant the tenant read IS
 * the campus read; a multi-campus tenant sees its organization-wide serve
 * posture on these two cards until those tables grow a campus key (the
 * limitation is structural, and narrowing by a column that does not exist
 * would just fabricate emptiness).
 */
export async function readSchoolServeSources(
  scopeIds: { tenantId: string; schoolId: string | null },
  now: Date = new Date(),
): Promise<SchoolServeSourceBag> {
  const readAt = now.toISOString();
  const tenantId = scopeIds.tenantId;
  const scope: AdminSourceScope = {
    tenantId,
    ...(scopeIds.schoolId ? { schoolId: scopeIds.schoolId } : {}),
    kind: "school",
  };
  const bag: SchoolServeSourceBag = {};
  if (!tenantId) return bag;

  // The store is imported lazily so a module-load failure degrades these two
  // cards instead of the whole console.
  let db: Awaited<ReturnType<typeof import("@/server/db/client").getDb>>;
  let schema: typeof import("@/server/db/schema");
  try {
    const [client, s] = await Promise.all([import("@/server/db/client"), import("@/server/db/schema")]);
    schema = s;
    db = await client.getDb();
  } catch {
    bag.tutorReadiness = failed(READINESS_SOURCE, readAt, "store_unavailable", scope);
    bag.personalizationConsent = failed(CONSENT_SOURCE, readAt, "store_unavailable", scope);
    return bag;
  }

  const since = new Date(now.getTime() - TUTOR_READINESS_WINDOW_DAYS * 86_400_000);
  try {
    const rows = await db
      .select({
        tutorSlug: schema.webLessonShellSummaries.tutorSlug,
        summary: schema.webLessonShellSummaries.summary,
        createdAt: schema.webLessonShellSummaries.createdAt,
      })
      .from(schema.webLessonShellSummaries)
      .where(
        and(
          eq(schema.webLessonShellSummaries.tenantId, tenantId),
          gte(schema.webLessonShellSummaries.createdAt, since),
        ),
      );
    const sourceAsOf = latestSummaryAt(rows);
    bag.tutorReadiness = {
      state: rows.length === 0 ? "empty" : "ok",
      data: aggregateTutorServes(rows, {
        days: TUTOR_READINESS_WINDOW_DAYS,
        since: since.toISOString(),
      }),
      source: READINESS_SOURCE,
      readAt,
      ...(sourceAsOf ? { sourceAsOf } : {}),
      methodology: "serveProvenance",
      scope,
    };
  } catch {
    bag.tutorReadiness = failed(READINESS_SOURCE, readAt, "query_failed", scope);
  }

  try {
    const rows = await db
      .select({ approvalStatus: schema.brainStates.approvalStatus })
      .from(schema.brainStates)
      .where(eq(schema.brainStates.tenantId, tenantId));
    bag.personalizationConsent = {
      state: rows.length === 0 ? "empty" : "ok",
      data: tallyApprovalStatus(rows),
      source: CONSENT_SOURCE,
      readAt,
      methodology: "personalizationConsent",
      scope,
    };
  } catch {
    bag.personalizationConsent = failed(CONSENT_SOURCE, readAt, "query_failed", scope);
  }

  return bag;
}
