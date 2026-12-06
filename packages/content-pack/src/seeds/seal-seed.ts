/**
 * Every in-repo seed pack is sealed through `sealSeedPack` (CX11), so the
 * activity metadata kept outside the lesson sources lands on each activity
 * before the content digest is computed:
 *   - D16 topic tags (`activity-topics.ts`, written by
 *     `scripts/curriculum/propose-topic-tags.mjs --write` from its rules and
 *     the recorded review decisions; never hand-edited), and
 *   - a label on activities that an agent edited after the owner's review
 *     attestation and a separate agent run checked (`agent-checked-edits.ts`,
 *     D5 as amended 2026-12-06). The label says no person reviewed the edit.
 * A topic or label is added, never removed: an activity that declares its
 * own `topics` keeps them.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, ContentPack, ContentTopic, PackReview } from "../types.js";
import { SEED_ACTIVITY_TOPICS } from "./activity-topics.js";
import { AGENT_CHECKED_EDITS } from "./agent-checked-edits.js";

function withMetadata(activity: Activity): Activity {
  const topics = SEED_ACTIVITY_TOPICS[activity.id];
  const edit = AGENT_CHECKED_EDITS[activity.id];
  if (!topics && !edit) return activity;
  const out: Activity = { ...activity };
  if (topics) {
    out.topics = Array.from(new Set<ContentTopic>([...(activity.topics ?? []), ...topics]));
  }
  if (edit) {
    out.tags = Array.from(new Set([...(activity.tags ?? []), `agent-checked-edit:${edit.batch}`]));
  }
  return out;
}

/** The pack with its seed activity metadata applied. */
export function withSeedActivityMetadata<P extends Pick<ContentPack, "activities">>(pack: P): P {
  return { ...pack, activities: pack.activities.map(withMetadata) };
}

/** `sealAuthoredPack` for in-repo seeds: applies the seed activity metadata first. */
export function sealSeedPack(
  pack: Omit<ContentPack, "review">,
  review: Omit<PackReview, "contentDigest" | "packVersion"> & { packVersion?: string },
): ContentPack {
  return sealAuthoredPack(withSeedActivityMetadata(pack), review);
}
