/**
 * Caregiver grant mirror — adds accepted family-svc caregiver grants to the
 * web-local learner guardian scope used by assessment and learner reads.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners } from "../../db/schema";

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

const SYNC_TTL_MS = 60_000;
const lastSyncAt = new Map<string, number>();

export function resetCaregiverScopeSyncTtl(): void {
  lastSyncAt.clear();
}

function parseAccessibleLearners(value: unknown): AccessibleLearnersResponse | null {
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

async function applyCaregiverGrants(
  db: Db,
  actor: { id: string; tenantId: string },
  accessible: AccessibleLearner[],
): Promise<void> {
  const acceptedCaregivers = accessible.filter(
    (item) => item.relationship === "caregiver" && item.status === "ACCEPTED",
  );
  if (acceptedCaregivers.length === 0) return;

  await db.transaction(async (tx) => {
    for (const item of acceptedCaregivers) {
      await tx
        .insert(learners)
        .values({
          id: item.learnerId,
          tenantId: actor.tenantId,
          firstName: "Learner",
          lastName: "",
          guardianIds: [actor.id],
        })
        .onConflictDoNothing();

      const [row] = await tx
        .select({ guardianIds: learners.guardianIds })
        .from(learners)
        .where(and(eq(learners.id, item.learnerId), eq(learners.tenantId, actor.tenantId)))
        .limit(1);
      if (row && !(row.guardianIds ?? []).includes(actor.id)) {
        await tx
          .update(learners)
          .set({ guardianIds: [...(row.guardianIds ?? []), actor.id] })
          .where(and(eq(learners.id, item.learnerId), eq(learners.tenantId, actor.tenantId)));
      }
    }
  });
}

export async function syncCaregiverLearnersFromFamilySvc(
  db: Db,
  actor: { id: string; tenantId: string },
): Promise<boolean> {
  const now = Date.now();
  const last = lastSyncAt.get(actor.id);
  if (last && now - last < SYNC_TTL_MS) return false;

  try {
    const { serviceBaseUrl, buildUpstreamUrl } = await import("@/lib/services/registry");
    const base = serviceBaseUrl("family");
    if (!base) return false;

    const token = await resolveCallerBearer();
    if (!token) return false;

    const response = await fetch(buildUpstreamUrl(base, ["api", "access", "learners"], ""), {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
    if (!response.ok) return false;

    const accessible = parseAccessibleLearners(await response.json());
    if (!accessible) return false;

    await applyCaregiverGrants(db, actor, accessible.learners);
    lastSyncAt.set(actor.id, Date.now());
    return true;
  } catch {
    return false;
  }
}
