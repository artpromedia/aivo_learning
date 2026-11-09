/**
 * Teacher roster mirror — populates the web-local `learner_teachers` scoping
 * table (and missing `learners` rows) from family-svc's canonical roster.
 *
 * WHY: the IEP authoring/viewing module runs entirely on the web-local DB and
 * gates every teacher read through `learner_teachers` (server/core/scope.ts),
 * but in the microservices topology those links are created in FAMILY-SVC
 * (parent invites teacher → teacher accepts; district classroom enrollment).
 * Nothing wrote them locally, so a legitimately-linked teacher was denied on
 * every web-local surface. This mirrors the guardian-handoff learner mirror
 * (lib/auth/actions.ts) for the teacher relationship: local tables stay the
 * fast path, family-svc stays the authority.
 *
 * Semantics (C01 — "apply permissions to every family read"):
 *  - `skipped` (no-op) when family-svc is unconfigured — the local tables are
 *    authoritative in the self-contained topology — or within the TTL (at
 *    most one roster fetch per teacher per SYNC_TTL_MS).
 *  - The scope guards revalidate BEFORE trusting a local link, on every
 *    scoped teacher read — per-learner (`assertCanReadLearner`,
 *    `teacherCanAccessLearner`) and list (`readableLearnerIds`) — not only on
 *    a local miss. A revoke in family-svc therefore propagates on the
 *    teacher's next scoped read even when the mirror still holds an ACCEPTED
 *    link from an earlier visit (deep link, bookmark, open tab).
 *  - Reconciles revocations: local ACCEPTED links for this teacher that the
 *    canonical roster no longer contains are marked REVOKED.
 *  - `failed` = authorization lookup failure (transport error, non-2xx,
 *    malformed roster, no verifiable credential): nothing is written locally
 *    and the scope guards DENY — a stale local link is never trusted while the
 *    authority cannot be consulted (fail closed, as family-svc's own
 *    `authorization_unavailable`). A failure is remembered for
 *    FAILURE_BACKOFF_MS so an outage costs one probe per teacher per backoff
 *    window, with every read in between denied rather than served stale.
 */
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners, learnerTeachers } from "../../db/schema";

interface RosterItem {
  learnerId: string;
  learnerTenantId?: string | null;
  learnerName: string | null;
  gradeLevel: string | null;
  source: "classroom" | "parent_invite" | "both";
  classroomId: string | null;
}

/** Map family-svc roster sources onto the local column's vocabulary. */
const SOURCE_MAP: Record<RosterItem["source"], string> = {
  classroom: "district",
  parent_invite: "parent_invite",
  both: "both",
};

/** Per-teacher sync rate limit so scope checks never hammer family-svc. */
const SYNC_TTL_MS = 60_000;
/** After a failed revalidation: deny without re-probing family-svc for this long. */
const FAILURE_BACKOFF_MS = 5_000;
const lastSyncAt = new Map<string, number>();
const lastFailureAt = new Map<string, number>();

/**
 * Outcome of a revalidation attempt:
 *  - `synced`  — the canonical roster was fetched and mirrored; local state is fresh.
 *  - `skipped` — nothing to do (family-svc unconfigured, or synced within the TTL);
 *                the local answer is authoritative / still fresh.
 *  - `failed`  — the authority could not be consulted; callers must fail closed.
 */
export type TeacherScopeSyncOutcome = "synced" | "skipped" | "failed";

/** Test hook: clear the TTL / failure memory between cases. */
export function resetTeacherScopeSyncTtl(): void {
  lastSyncAt.clear();
  lastFailureAt.clear();
}

/**
 * Upsert the canonical roster into the local scoping tables. Exported for
 * tests; production callers go through `syncTeacherLinksFromFamilySvc`.
 */
export async function applyTeacherRoster(
  db: Db,
  actor: { id: string; tenantId: string },
  roster: RosterItem[],
): Promise<void> {
  const seen = new Set<string>();
  for (const item of roster) {
    if (!item?.learnerId) continue;
    seen.add(item.learnerId);

    // Mirror the learner row itself — the scope guard requires it in the
    // learner's tenant locally. Never fabricates guardians (guardianIds stays []).
    const fullName = (item.learnerName ?? "Learner").trim();
    const [firstName, ...rest] = fullName.split(/\s+/);
    await db
      .insert(learners)
      .values({
        id: item.learnerId,
        tenantId: item.learnerTenantId ?? actor.tenantId,
        firstName: firstName || "Learner",
        lastName: rest.join(" "),
        ...(item.gradeLevel ? { grade: item.gradeLevel } : {}),
      })
      .onConflictDoNothing();

    const [learner] = await db
      .select({ tenantId: learners.tenantId })
      .from(learners)
      .where(eq(learners.id, item.learnerId))
      .limit(1);
    if (!learner) continue;

    const [existing] = await db
      .select({
        id: learnerTeachers.id,
        tenantId: learnerTeachers.tenantId,
        status: learnerTeachers.status,
        source: learnerTeachers.source,
      })
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.teacherId, actor.id),
          eq(learnerTeachers.learnerId, item.learnerId),
        ),
      );
    const source = SOURCE_MAP[item.source] ?? "district";
    if (!existing) {
      await db.insert(learnerTeachers).values({
        tenantId: learner.tenantId,
        learnerId: item.learnerId,
        teacherId: actor.id,
        status: "ACCEPTED",
        source,
        classroomId: item.classroomId ?? null,
      });
    } else if (
      existing.status !== "ACCEPTED" ||
      existing.source !== source ||
      existing.tenantId !== learner.tenantId
    ) {
      await db
        .update(learnerTeachers)
        .set({ tenantId: learner.tenantId, status: "ACCEPTED", source, classroomId: item.classroomId ?? null })
        .where(eq(learnerTeachers.id, existing.id));
    }
  }

  // Canonical roster is the full truth for this teacher: revoke local
  // ACCEPTED links it no longer contains.
  const localAccepted = await db
    .select({ id: learnerTeachers.id, learnerId: learnerTeachers.learnerId })
    .from(learnerTeachers)
    .where(
      and(
        eq(learnerTeachers.teacherId, actor.id),
        eq(learnerTeachers.status, "ACCEPTED"),
      ),
    );
  const stale = localAccepted.filter((r) => !seen.has(r.learnerId)).map((r) => r.id);
  if (stale.length > 0) {
    await db
      .update(learnerTeachers)
      .set({ status: "REVOKED" })
      .where(inArray(learnerTeachers.id, stale));
  }
}

/**
 * Resolve the credential family-svc will authorize the roster read with:
 * the signed session cookie (its identity access token, or the stand-in
 * service token), else — cookieless native clients — the verified Bearer the
 * request presented, exactly as the BFF proxy does. `null` when the request
 * carries no verifiable credential at all.
 */
async function resolveRosterCredential(): Promise<string | null> {
  // Both paths are the credential `getActor` (server/core/http.ts) resolved
  // the scoped actor from, so the roster family-svc answers is that actor's.
  const { getSession } = await import("@/lib/auth/session");
  const session = await getSession();
  if (session) {
    const { mintServiceToken } = await import("@/lib/services/auth");
    return session.accessToken ?? (await mintServiceToken(session));
  }
  try {
    const { headers } = await import("next/headers");
    const presented = (await headers()).get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!presented) return null;
    const { verifyServiceToken } = await import("@/lib/services/auth");
    return (await verifyServiceToken(presented)) ? presented : null;
  } catch {
    return null; // no request context → no credential
  }
}

/**
 * Revalidate this teacher's mirrored links against family-svc's canonical
 * roster. Called by the scope guards BEFORE they trust a local link (see the
 * header). Returns `synced` only when a sync actually ran (family-svc
 * configured, TTL elapsed, fetch succeeded) — callers re-query local state
 * afterwards; `skipped` when the local answer stands; `failed` when the
 * authority could not be consulted — callers DENY.
 */
export async function revalidateTeacherLinks(
  db: Db,
  actor: { id: string; tenantId: string },
): Promise<TeacherScopeSyncOutcome> {
  const now = Date.now();
  try {
    // Dynamic imports keep next/headers (session cookies) out of the module
    // graph for tests and for the self-contained topology's early exit.
    const { serviceBaseUrl, buildUpstreamUrl } = await import("@/lib/services/registry");
    const base = serviceBaseUrl("family");
    if (!base) return "skipped";

    const failed = lastFailureAt.get(actor.id);
    if (failed && now - failed < FAILURE_BACKOFF_MS) return "failed";
    const last = lastSyncAt.get(actor.id);
    if (last && now - last < SYNC_TTL_MS) return "skipped";

    const token = await resolveRosterCredential();
    if (!token) return remember("failed", actor.id, now);

    const res = await fetch(buildUpstreamUrl(base, ["api", "teacher", "roster"], ""), {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
    if (!res.ok) return remember("failed", actor.id, now);
    const roster = (await res.json()) as RosterItem[];
    if (!Array.isArray(roster)) return remember("failed", actor.id, now);

    await applyTeacherRoster(db, actor, roster);
    return remember("synced", actor.id, now);
  } catch {
    return remember("failed", actor.id, now); // fail closed: nothing written, guards deny
  }
}

function remember(outcome: "synced" | "failed", teacherId: string, at: number): TeacherScopeSyncOutcome {
  if (outcome === "synced") {
    lastSyncAt.set(teacherId, at);
    lastFailureAt.delete(teacherId);
  } else {
    lastFailureAt.set(teacherId, at);
    lastSyncAt.delete(teacherId);
  }
  return outcome;
}

/**
 * Boolean form of `revalidateTeacherLinks`: true only when a sync actually ran
 * (family-svc configured, TTL elapsed, fetch succeeded). `skipped` and
 * `failed` both read as false here — callers that must fail closed on lookup
 * failure use `revalidateTeacherLinks` directly (the scope guards do).
 */
export async function syncTeacherLinksFromFamilySvc(
  db: Db,
  actor: { id: string; tenantId: string },
): Promise<boolean> {
  return (await revalidateTeacherLinks(db, actor)) === "synced";
}
