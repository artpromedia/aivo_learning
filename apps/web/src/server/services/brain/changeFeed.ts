/**
 * Brain profile change feed (design handoff wire BC-04 — web-BFF read path).
 *
 * Serves S3 "AIVO found new insights" rows derived from the DURABLE records this deployment
 * actually keeps: `brain_state_snapshots` (append-only regeneration/adaptation history) plus the
 * current `brain_states` review state. Nothing is invented:
 *
 *   • an `adaptation_applied` snapshot → an observed-only ("mastery") row from real engagement;
 *   • the LATEST rebuild snapshot (`parent_adjustment` / `rebaseline`) is served only while its
 *     revision is still pending parent review → a "recommendation" row ("needs review — not
 *     active"), which is exactly its truth state;
 *   • `initial_clone` / `parent_approved` snapshots are not "changes" and are skipped;
 *   • no structural-change detection exists yet, so `requiresAck` is always false (the change
 *     contract sets it iff structural) — the ack window UI stays dormant until brain-svc records
 *     structural changes.
 *
 * When brain-svc populates the durable brain_profile_changes tables (BC-04 proper), this feed
 * becomes a direct read of those rows behind the same route — the client contract is unchanged.
 */

import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { auditEvents, brainStates, brainStateSnapshots } from "../../db/schema";
import type { Actor } from "../../core/rbac";
import type { BrainProfileChangeRecord } from "@/lib/brain-clone";

function snapshotVersion(snapshot: unknown): number | null {
  if (snapshot && typeof snapshot === "object" && typeof (snapshot as { version?: unknown }).version === "number") {
    return (snapshot as { version: number }).version;
  }
  return null;
}

export async function deriveBrainProfileChanges(
  db: Db,
  actor: Actor,
  learnerId: string,
): Promise<BrainProfileChangeRecord[]> {
  const [state] = await db
    .select()
    .from(brainStates)
    .where(and(eq(brainStates.tenantId, actor.tenantId), eq(brainStates.learnerId, learnerId)))
    .limit(1);
  const snapshots = await db
    .select()
    .from(brainStateSnapshots)
    .where(and(eq(brainStateSnapshots.tenantId, actor.tenantId), eq(brainStateSnapshots.learnerId, learnerId)))
    .orderBy(desc(brainStateSnapshots.createdAt))
    .limit(50);

  const ackRows = await db
    .select({ resource: auditEvents.resource, occurredAt: auditEvents.occurredAt })
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.tenantId, actor.tenantId),
        eq(auditEvents.action, "ack_brain_profile_change"),
        eq(auditEvents.subjectId, learnerId),
      ),
    )
    .orderBy(desc(auditEvents.occurredAt))
    .limit(50);
  const ackByResource = new Map<string, string>();
  for (const ack of ackRows) {
    if (!ackByResource.has(ack.resource)) {
      ackByResource.set(
        ack.resource,
        (ack.occurredAt instanceof Date ? ack.occurredAt : new Date(ack.occurredAt)).toISOString(),
      );
    }
  }

  const rows: BrainProfileChangeRecord[] = [];
  const pendingReview = state?.approvalStatus === "pending_parent_review";
  let servedPendingRebuild = false;

  for (const snap of snapshots) {
    const createdAt = (snap.createdAt instanceof Date ? snap.createdAt : new Date()).toISOString();
    const revision = snapshotVersion(snap.snapshot) ?? state?.version ?? 1;
    const ackedAt = ackByResource.get(`brain/${learnerId}/changes/${snap.id}`);

    if (snap.trigger === "adaptation_applied") {
      // Observed-only movement from real lessons — quiet row, never gated on the parent.
      rows.push({
        id: snap.id,
        learnerId,
        kind: "mastery",
        fields: [],
        summary: "AIVO adjusted lesson placement from observed learning.",
        source: "engagement_sync",
        requiresAck: false,
        createdAt,
        revision,
        ...(ackedAt ? { ackedAt } : {}),
      });
      continue;
    }

    if ((snap.trigger === "parent_adjustment" || snap.trigger === "rebaseline") && pendingReview && !servedPendingRebuild) {
      // Only the newest rebuild row is served, and only while it is genuinely awaiting review —
      // "needs review — not active" must never describe an already-approved revision.
      servedPendingRebuild = true;
      rows.push({
        id: snap.id,
        learnerId,
        kind: "recommendation",
        fields: [],
        summary:
          snap.trigger === "parent_adjustment"
            ? "The profile was rebuilt with your adjustment note and is waiting for your review."
            : "The profile was rebuilt from updated baseline evidence and is waiting for your review.",
        source: snap.trigger === "parent_adjustment" ? "regenerate" : "baseline_reclone",
        requiresAck: false,
        createdAt,
        revision,
        ...(ackedAt ? { ackedAt } : {}),
      });
    }
  }

  return rows;
}

/** Admin drill-down one-liner from the latest meaningful snapshot (real history, no contents). */
export function lastChangeNote(
  snapshots: { trigger: string; createdAt: Date | null }[],
): string | undefined {
  const latest = snapshots.find((s) =>
    ["parent_adjustment", "rebaseline", "adaptation_applied", "parent_approved"].includes(s.trigger),
  );
  if (!latest?.createdAt) return undefined;
  const when = latest.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const what =
    latest.trigger === "parent_adjustment"
      ? "family adjustment"
      : latest.trigger === "rebaseline"
        ? "new baseline"
        : latest.trigger === "adaptation_applied"
          ? "observed learning"
          : "family approval";
  return `Profile updated ${when} (${what})`;
}
