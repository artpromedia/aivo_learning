import type { IepIngestion } from "@/lib/contracts/types";
import type { IepOfficialEvidenceResult } from "@/lib/api";

type ReviewApi = Pick<typeof import("@/lib/api"), "getIepIngestion" | "finalizeIepIngestionOfficialRecord">;

export function matchesOfficialReview(ing: IepIngestion, learnerId: string, id?: string) {
  return !!ing.id && ing.learnerId === learnerId && (id === undefined || ing.id === id) &&
    ing.status === "review" && /^[a-f0-9]{64}$/.test(ing.reviewToken ?? "");
}

export function readyForOfficialEvidence(ing: IepIngestion, learnerId: string) {
  if (!matchesOfficialReview(ing, learnerId) || ing.counts.pending !== 0 || ing.counts.accepted < 1) return false;
  const accepted = ing.items.filter(i => i.decision === "accepted" || i.decision === "amended").length;
  const rejected = ing.items.filter(i => i.decision === "rejected").length;
  return accepted === ing.counts.accepted && rejected === ing.counts.rejected &&
    accepted + rejected === ing.items.length && new Set(ing.items.map(i => i.id)).size === ing.items.length;
}

type Outcome =
  | { kind: "recorded"; evidence: IepOfficialEvidenceResult }
  | { kind: "changed"; latest: IepIngestion }
  | { kind: "denied" | "failed" };

/** Both platforms submit exactly the version the reviewer saw. A stale
 * response can refresh the review, but cannot authorize another submission. */
export async function finishOfficialReview(api: ReviewApi, ing: IepIngestion, learnerId: string): Promise<Outcome> {
  if (!readyForOfficialEvidence(ing, learnerId) || !ing.reviewToken) return { kind: "failed" };
  const result = await api.finalizeIepIngestionOfficialRecord(ing.id, ing.reviewToken);
  if (result.status !== "success") {
    const code = result.error?.code?.toUpperCase();
    if (code === "REVIEW_CHANGED") {
      const refreshed = await api.getIepIngestion(ing.id);
      if (refreshed.status === "success" && refreshed.data && matchesOfficialReview(refreshed.data, learnerId, ing.id))
        return { kind: "changed", latest: refreshed.data };
    }
    if (code === "FORBIDDEN" || code === "UNAUTHENTICATED" || code === "NOT_FOUND") return { kind: "denied" };
    return { kind: "failed" };
  }
  const data = result.data;
  const evidence = data?.officialEvidence;
  if (!evidence || data?.learnerId !== learnerId || !Array.isArray(data.acceptedItems) ||
    ![evidence.inserted, evidence.replayed, evidence.superseded, evidence.rejected]
      .every(count => Number.isSafeInteger(count) && count >= 0)) return { kind: "failed" };
  if (!evidence.bundleSnapshotId || evidence.rejected !== ing.counts.rejected ||
      evidence.inserted + evidence.replayed !== ing.items.length) return { kind: "failed" };
  const approved = new Map(ing.items.filter(i => i.decision === "accepted" || i.decision === "amended").map(i => [i.id, i]));
  for (const item of data.acceptedItems) {
    const expected = item && approved.get(item.id);
    if (!expected || expected.text !== item.text || expected.kind !== item.kind) return { kind: "failed" };
    approved.delete(item.id);
  }
  return approved.size ? { kind: "failed" } : { kind: "recorded", evidence };
}
