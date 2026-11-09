/** Caregiver grant lookup — family-svc is the authority for caregiver access. */
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners } from "../../db/schema";
import type { Actor } from "../../core/rbac";

interface AccessibleLearner {
  learnerId: string;
  relationship: string;
  status: string;
}

interface AccessibleLearnersResponse {
  learners: AccessibleLearner[];
  endedGrants: EndedGrant[];
}

interface EndedGrant {
  learnerId: string;
  endedAt: string;
  reason: "revoked" | "expired";
}

interface CachedAccessList {
  fetchedAt: number;
  response: AccessibleLearnersResponse;
}

const ACCESS_LIST_TTL_MS = 60_000;
const accessListByActor = new Map<string, CachedAccessList>();

export function resetCaregiverAccessListCache(): void {
  accessListByActor.clear();
}

function parseAccessList(value: unknown): AccessibleLearnersResponse | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { learners?: unknown; endedGrants?: unknown };
  const endedGrants = record.endedGrants;
  if (!Array.isArray(record.learners) || !Array.isArray(endedGrants)) return null;

  const ended: EndedGrant[] = [];
  for (const item of endedGrants) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    if (
      typeof row.learnerId !== "string" ||
      typeof row.endedAt !== "string" ||
      (row.reason !== "revoked" && row.reason !== "expired")
    ) {
      return null;
    }
    ended.push({ learnerId: row.learnerId, endedAt: row.endedAt, reason: row.reason });
  }

  const accessible: AccessibleLearner[] = [];
  for (const item of record.learners) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    if (
      typeof row.learnerId !== "string" || !row.learnerId ||
      typeof row.relationship !== "string" ||
      typeof row.status !== "string"
    ) {
      return null;
    }
    accessible.push({
      learnerId: row.learnerId,
      relationship: row.relationship,
      status: row.status,
    });
  }

  return { learners: accessible, endedGrants: ended };
}

async function resolveCallerBearer(): Promise<string | null> {
  try {
    const { getSession } = await import("@/lib/auth/session");
    const session = await getSession();
    if (session) {
      const { mintServiceToken } = await import("@/lib/services/auth");
      return session.accessToken || (await mintServiceToken(session));
    }
  } catch {
    // A native request may have no cookie session; try its verified bearer.
  }

  try {
    const { headers } = await import("next/headers");
    const presented = (await headers()).get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!presented) return null;
    const { verifyServiceToken } = await import("@/lib/services/auth");
    return (await verifyServiceToken(presented)) ? presented : null;
  } catch {
    return null;
  }
}

async function removeEndedCaregiverMemberships(
  db: Db,
  actor: Actor,
  accessList: AccessibleLearnersResponse,
): Promise<void> {
  const acceptedIds = new Set(acceptedCaregiverLearnerIdsFromList(accessList));
  for (const grant of accessList.endedGrants) {
    if (acceptedIds.has(grant.learnerId)) continue;
    await db
      .update(learners)
      .set({ guardianIds: sql`array_remove(${learners.guardianIds}, ${actor.id})` })
      .where(
        and(
          eq(learners.id, grant.learnerId),
          eq(learners.tenantId, actor.tenantId),
          sql`${actor.id} = ANY(${learners.guardianIds})`,
        ),
      );
  }
}

async function fetchAccessList(actor: Actor): Promise<AccessibleLearnersResponse | null> {
  try {
    const { serviceBaseUrl, buildUpstreamUrl } = await import("@/lib/services/registry");
    const base = serviceBaseUrl("family");
    if (!base) return null;

    const token = await resolveCallerBearer();
    if (!token) return null;

    const response = await fetch(buildUpstreamUrl(base, ["api", "access", "learners"], ""), {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
    if (!response.ok) return null;

    const accessList = parseAccessList(await response.json());
    if (!accessList) return null;
    return accessList;
  } catch {
    return null;
  }
}

async function accessListForActor(actor: Actor): Promise<AccessibleLearnersResponse | null> {
  const cached = accessListByActor.get(actor.id);
  if (cached && Date.now() - cached.fetchedAt < ACCESS_LIST_TTL_MS) {
    return cached.response;
  }

  const accessList = await fetchAccessList(actor);
  if (accessList) {
    accessListByActor.set(actor.id, { fetchedAt: Date.now(), response: accessList });
  }
  return accessList;
}

function acceptedCaregiverLearnerIdsFromList(accessList: AccessibleLearnersResponse): string[] {
  return accessList.learners
    .filter(
      (item) =>
        item.relationship === "caregiver" &&
        item.status === "ACCEPTED",
    )
    .map((item) => item.learnerId);
}

export async function acceptedCaregiverLearnerIds(db: Db, actor: Actor): Promise<string[]> {
  if (actor.role !== "caregiver") return [];

  const accessList = await accessListForActor(actor);
  if (!accessList) return [];

  try {
    await removeEndedCaregiverMemberships(db, actor, accessList);
    return acceptedCaregiverLearnerIdsFromList(accessList);
  } catch {
    return [];
  }
}

export async function caregiverHasAcceptedGrant(
  db: Db,
  actor: Actor,
  learnerId: string,
): Promise<boolean> {
  if (actor.role !== "caregiver") return false;

  const accessList = await accessListForActor(actor);
  if (!accessList) return false;

  try {
    await removeEndedCaregiverMemberships(db, actor, accessList);
    return acceptedCaregiverLearnerIdsFromList(accessList).includes(learnerId);
  } catch {
    return false;
  }
}
