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
 * Semantics:
 *  - No-op (returns false) when family-svc is unconfigured — the local tables
 *    are authoritative in the self-contained topology — or within the TTL.
 *  - Fail-closed: any error leaves local state untouched; callers just see
 *    the local answer.
 *  - Reconciles revocations: local ACCEPTED links for this teacher that the
 *    canonical roster no longer contains are marked REVOKED, so a revoke in
 *    family-svc propagates on the teacher's next scoped read.
 */
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners, learnerTeachers } from "../../db/schema";

interface RosterItem {
  learnerId: string;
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
const lastSyncAt = new Map<string, number>();

/** Test hook: clear the TTL memory between cases. */
export function resetTeacherScopeSyncTtl(): void {
  lastSyncAt.clear();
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

    // Mirror the learner row itself — the scope guard requires it to exist
    // in-tenant locally. Never fabricates guardians (guardianIds stays []).
    const fullName = (item.learnerName ?? "Learner").trim();
    const [firstName, ...rest] = fullName.split(/\s+/);
    await db
      .insert(learners)
      .values({
        id: item.learnerId,
        tenantId: actor.tenantId,
        firstName: firstName || "Learner",
        lastName: rest.join(" "),
        ...(item.gradeLevel ? { grade: item.gradeLevel } : {}),
      })
      .onConflictDoNothing();

    const [existing] = await db
      .select({ id: learnerTeachers.id, status: learnerTeachers.status, source: learnerTeachers.source })
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.tenantId, actor.tenantId),
          eq(learnerTeachers.learnerId, item.learnerId),
          eq(learnerTeachers.teacherId, actor.id),
        ),
      );
    const source = SOURCE_MAP[item.source] ?? "district";
    if (!existing) {
      await db.insert(learnerTeachers).values({
        tenantId: actor.tenantId,
        learnerId: item.learnerId,
        teacherId: actor.id,
        status: "ACCEPTED",
        source,
        classroomId: item.classroomId ?? null,
      });
    } else if (existing.status !== "ACCEPTED" || existing.source !== source) {
      await db
        .update(learnerTeachers)
        .set({ status: "ACCEPTED", source, classroomId: item.classroomId ?? null })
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
        eq(learnerTeachers.tenantId, actor.tenantId),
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
 * Fetch this teacher's canonical roster from family-svc and mirror it locally.
 * Returns true only when a sync actually ran (family-svc configured, TTL
 * elapsed, fetch succeeded) — callers re-query local state afterwards.
 */
export async function syncTeacherLinksFromFamilySvc(
  db: Db,
  actor: { id: string; tenantId: string },
): Promise<boolean> {
  try {
    // Dynamic imports keep next/headers (session cookies) out of the module
    // graph for tests and for the self-contained topology's early exit.
    const { serviceBaseUrl, buildUpstreamUrl } = await import("@/lib/services/registry");
    const base = serviceBaseUrl("family");
    if (!base) return false;

    const last = lastSyncAt.get(actor.id);
    if (last && Date.now() - last < SYNC_TTL_MS) return false;
    lastSyncAt.set(actor.id, Date.now());

    const { getSession } = await import("@/lib/auth/session");
    const session = await getSession();
    if (!session) return false;
    const { mintServiceToken } = await import("@/lib/services/auth");
    const token = session.accessToken ?? (await mintServiceToken(session));
    if (!token) return false;

    const res = await fetch(buildUpstreamUrl(base, ["api", "teacher", "roster"], ""), {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
    if (!res.ok) return false;
    const roster = (await res.json()) as RosterItem[];
    if (!Array.isArray(roster)) return false;

    await applyTeacherRoster(db, actor, roster);
    return true;
  } catch {
    return false; // fail-closed: the local answer stands
  }
}
