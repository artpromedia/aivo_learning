/**
 * Journey groups + shard packing — the determinism and fixture-isolation
 * contracts sharding depends on (Prompt 4 WS3/WS4):
 *  - every flow on disk is mapped (fail-closed for new flows);
 *  - packing is deterministic and never splits a journey group;
 *  - groups with overlapping fixture-mutation domains share ONE shard;
 *  - unmapped flows fail packing loudly.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { JOURNEY_GROUPS, coverage, groupOf, packShards } from "../../scripts/e2e-journey-groups.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { manifest } from "../../scripts/maestro-fixture-manifest.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { plan, shardMatrix, MAX_SHARDS } from "../../scripts/e2e-plan.mjs";

test("every flow on disk is mapped to a journey group; no stale mappings (fail-closed)", () => {
  const { unmapped, stale } = coverage();
  assert.deepEqual(unmapped, [], `declare these flows in e2e-journey-groups.mjs: ${unmapped.join(", ")}`);
  assert.deepEqual(stale, [], `remove stale mappings: ${stale.join(", ")}`);
});

test("no flow appears in two groups (the scheduling unit is unambiguous)", () => {
  const seen = new Map<string, string>();
  for (const [group, def] of Object.entries(JOURNEY_GROUPS) as [string, { flows: Record<string, number> }][]) {
    for (const flow of Object.keys(def.flows)) {
      assert.equal(seen.has(flow), false, `${flow} mapped in both ${seen.get(flow)} and ${group}`);
      seen.set(flow, group);
    }
  }
});

test("packing is deterministic and never splits a journey group across shards", () => {
  const flows = Object.keys(manifest({ suite: "full", platform: "android" }).flows).map((f) => f.replace(/\.yaml$/, ""));
  const a = packShards(flows, 3);
  const b = packShards([...flows].reverse(), 3); // input order must not matter
  assert.deepEqual(a, b);
  for (const shard of a) {
    for (const group of shard.groups) {
      const groupFlows = flows.filter((f) => groupOf(f) === group);
      for (const f of groupFlows) {
        assert.ok(shard.flows.includes(f), `${f} (group ${group}) split away from its group in shard ${shard.id}`);
      }
    }
  }
});

test("groups with overlapping mutation domains land in the SAME shard", () => {
  // Craft a selection from two groups that share a domain by construction:
  // billing mutates parent.billing; add a synthetic check over the real map —
  // any two groups in JOURNEY_GROUPS that share a domain must co-locate.
  const flows = Object.keys(manifest({ suite: "full", platform: "android" }).flows).map((f) => f.replace(/\.yaml$/, ""));
  const shards = packShards(flows, 3);
  const domainShard = new Map<string, number>();
  for (const shard of shards) {
    for (const group of shard.groups) {
      for (const domain of (JOURNEY_GROUPS as Record<string, { mutates: string[] }>)[group].mutates) {
        if (domainShard.has(domain)) {
          assert.equal(domainShard.get(domain), shard.id, `mutation domain ${domain} spans shards`);
        }
        domainShard.set(domain, shard.id);
      }
    }
  }
});

test("unmapped flows fail packing loudly (never silently scheduled)", () => {
  assert.throws(() => packShards(["not-a-real-flow"], 2), /unmapped flows/);
});

test("shardMatrix: full android packs into ≤3 balanced shards covering every selected flow exactly once", () => {
  const p = plan({ event: "schedule" });
  const shards = shardMatrix(p, "android");
  assert.ok(shards.length >= 2 && shards.length <= MAX_SHARDS.android);
  const all = shards.flatMap((s: { flows: string }) => s.flows.split(" "));
  const selected = Object.keys(manifest({ suite: "full", platform: "android" }).flows);
  assert.deepEqual([...all].sort(), [...selected].sort());
  assert.equal(new Set(all).size, all.length, "a flow appears in two shards");
});

test("shardMatrix: the PR smoke lane is a single fast shard", () => {
  const p = plan({ event: "pull_request" });
  const shards = shardMatrix(p, "android");
  assert.equal(shards.length, 1);
  assert.ok(shards[0].estimatedSeconds < 1200, `smoke should be fast, got ${shards[0].estimatedSeconds}s`);
});
