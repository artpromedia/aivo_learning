/**
 * CX11: the seed metadata path that puts D16 topic tags and the
 * agent-checked-edit label on seed activities before they are sealed.
 */
import { describe, expect, it } from "vitest";
import { SEEDED_PACKS } from "../index.js";
import type { Activity } from "../index.js";
import { SEED_ACTIVITY_TOPICS } from "../seeds/activity-topics.js";
import { AGENT_CHECKED_EDITS } from "../seeds/agent-checked-edits.js";
import { withSeedActivityMetadata } from "../seeds/seal-seed.js";
import { CONTENT_TOPICS } from "../types.js";

function activity(over: Partial<Activity>): Activity {
  return { id: "probe", skillId: "probe.skill", type: "multiple_choice", phase: "guided_practice", title: "Probe", prompt: "Probe", ...over } as Activity;
}

describe("CX11 seed activity metadata", () => {
  const seedIds = new Set(Object.values(SEEDED_PACKS).flatMap((p) => p.activities.map((a) => a.id)));

  it("every topic-map and agent-checked id names a seed activity, with known topics only", () => {
    expect(Object.keys(SEED_ACTIVITY_TOPICS).filter((id) => !seedIds.has(id))).toEqual([]);
    expect(Object.keys(AGENT_CHECKED_EDITS).filter((id) => !seedIds.has(id))).toEqual([]);
    const known = new Set<string>(CONTENT_TOPICS);
    expect(Object.values(SEED_ACTIVITY_TOPICS).flat().filter((t) => !known.has(t))).toEqual([]);
  });

  it("sealed seeds carry their topics and the agent-checked label", () => {
    const byId = new Map(Object.values(SEEDED_PACKS).flatMap((p) => p.activities.map((a) => [a.id, a] as const)));
    for (const [id, topics] of Object.entries(SEED_ACTIVITY_TOPICS)) {
      expect(byId.get(id)?.topics ?? [], id).toEqual(expect.arrayContaining([...topics]));
    }
    for (const [id, edit] of Object.entries(AGENT_CHECKED_EDITS)) {
      expect(byId.get(id)?.tags ?? [], id).toContain(`agent-checked-edit:${edit.batch}`);
    }
  });

  it("adds topics and labels without removing what an activity declares", () => {
    const [id, topics] = Object.entries(SEED_ACTIVITY_TOPICS)[0] ?? [];
    if (!id) return expect(Object.keys(SEED_ACTIVITY_TOPICS).length).toBeGreaterThan(0);
    const probe = activity({ id, topics: ["romance"], tags: ["kept"] } as Partial<Activity>);
    const [out] = withSeedActivityMetadata({ activities: [probe] }).activities;
    expect(out!.topics).toEqual(expect.arrayContaining(["romance", ...topics!]));
    expect(out!.tags).toContain("kept");
  });

  it("leaves an activity with no metadata untouched", () => {
    const probe = activity({ id: "not-a-seed-id" });
    expect(withSeedActivityMetadata({ activities: [probe] }).activities[0]).toBe(probe);
  });
});
