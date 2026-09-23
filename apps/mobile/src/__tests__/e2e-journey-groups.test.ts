/**
 * Journey groups + fixture-domain scheduling — the determinism and
 * fixture-isolation contracts sharding depends on (Prompt 4 WS3/WS4, P06):
 *  - every flow on disk is mapped (fail-closed for new flows);
 *  - packing is deterministic and never splits a scheduling unit;
 *  - groups with overlapping MUTATION domains share one unit;
 *  - READERS are part of the lock: every flow that signs in as the canonical
 *    parent (and so renders in that account's server-stored language)
 *    declares parent.language-preferences, and the writers of that domain are
 *    an EXCLUSIVE SEGMENT that never runs alongside a reader (nightly
 *    35815707186: shard 2's language flow saved العربية while shard 3's
 *    deeplink-parent-curriculum-tab asserted English tabs);
 *  - onboarding declares its complete write domain — Free activation is a
 *    tenant-scoped billing/entitlement write (PlanStep → activateFreePlan) —
 *    so it can never run concurrently with billing or learner-work;
 *  - unmapped flows fail loudly.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  JOURNEY_GROUPS,
  LOCALE_DOMAIN,
  buildUnits,
  coverage,
  groupOf,
  leaseDomainsForFlows,
  packShards,
  preflightAliasesForFlows,
  splitPhases,
  // @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
} from "../../scripts/e2e-journey-groups.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { manifest } from "../../scripts/maestro-fixture-manifest.mjs";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { plan } from "../../scripts/e2e-plan.mjs";

type Group = { mutates: string[]; reads: string[]; flows: string[] };
type Unit = { name: string; groups: string[]; flows: string[]; mutates: Set<string>; reads: Set<string> };
const GROUPS = JOURNEY_GROUPS as Record<string, Group>;

const HERE = dirname(fileURLToPath(import.meta.url));
const MOBILE = resolve(HERE, "..", "..");
const MAESTRO = join(MOBILE, ".maestro");
const FLOWS_DIR = join(MAESTRO, "flows");
const REPO = resolve(MOBILE, "..", "..");

const selected = (suite: string, platform: string): string[] =>
  Object.keys(manifest({ suite, platform }).flows).map((f: string) => f.replace(/\.yaml$/, ""));

/** Every (suite, platform) selection a first-release event can plan. */
function selections(): { label: string; flows: string[] }[] {
  const out: { label: string; flows: string[] }[] = [];
  for (const event of ["pull_request", "push", "workflow_run", "schedule"]) {
    const p = plan({ event });
    if (p.runAndroid) out.push({ label: `${event}/android`, flows: selected(p.suite, "android") });
    if (p.runIos) out.push({ label: `${event}/ios`, flows: selected(p.suite, "ios") });
  }
  return out;
}

/** The text of a flow plus every helper it reaches through `runFlow: file:` (transitively). */
function flowClosureText(flowPath: string, seen = new Set<string>()): string {
  if (seen.has(flowPath) || !existsSync(flowPath)) return "";
  seen.add(flowPath);
  const text = readFileSync(flowPath, "utf8");
  let all = text;
  for (const m of text.matchAll(/^\s*file:\s*["']?([^"'\s#]+\.yaml)/gm)) {
    all += `\n${flowClosureText(resolve(dirname(flowPath), m[1]), seen)}`;
  }
  return all;
}

const flowsOnDisk = () =>
  readdirSync(FLOWS_DIR)
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => f.replace(/\.yaml$/, ""))
    .sort();

test("every flow on disk is mapped to a journey group; no stale mappings (fail-closed)", () => {
  const { unmapped, stale } = coverage();
  assert.deepEqual(unmapped, [], `declare these flows in e2e-journey-groups.mjs: ${unmapped.join(", ")}`);
  assert.deepEqual(stale, [], `remove stale mappings: ${stale.join(", ")}`);
});

test("no flow appears in two groups (the scheduling unit is unambiguous)", () => {
  const seen = new Map<string, string>();
  for (const [group, def] of Object.entries(GROUPS)) {
    for (const flow of def.flows) {
      assert.equal(seen.has(flow), false, `${flow} mapped in both ${seen.get(flow)} and ${group}`);
      seen.set(flow, group);
    }
  }
});

test("every domain a first-release lane leases (mutated or read) is a leasable resource in required-state.yaml", () => {
  const yaml = readFileSync(join(REPO, "e2e", "fixtures", "required-state.yaml"), "utf8");
  const block = /^mutableLeases:\n([\s\S]*?)^\S/m.exec(yaml)?.[1] ?? "";
  const resources = new Set([...block.matchAll(/^ {4}- ([A-Za-z0-9:._-]+)\s*$/gm)].map((m) => m[1]));
  assert.ok(resources.has(LOCALE_DOMAIN), "the account-language domain must be leasable");
  const groups = new Set(selections().flatMap(({ flows }) => flows.map((f) => groupOf(f) as string)));
  for (const group of groups) {
    for (const d of [...GROUPS[group].mutates, ...GROUPS[group].reads]) {
      assert.ok(resources.has(d), `${group} declares ${d}, which the lease store cannot lock`);
    }
  }
});

test("READERS are part of the lock: every flow that signs in as the canonical parent declares the account language", () => {
  // Directly or via helpers/learner-sign-in.yaml (the learner picker is
  // bootstrapped by a parent sign-in): the flow renders in the parent
  // account's server-stored language and asserts English copy.
  const parentSignIns = flowsOnDisk().filter((f) => flowClosureText(join(FLOWS_DIR, `${f}.yaml`)).includes("MAESTRO_PARENT_EMAIL"));
  assert.ok(parentSignIns.length >= 30, `the static scan found only ${parentSignIns.length} parent sign-ins — the detector broke`);
  assert.ok(parentSignIns.includes("deeplink-parent-curriculum-tab"), "the 35815707186 victim must be detected");
  const undeclared = parentSignIns.filter((f) => {
    const def = GROUPS[groupOf(f)];
    return !def.reads.includes(LOCALE_DOMAIN) && !def.mutates.includes(LOCALE_DOMAIN);
  });
  assert.deepEqual(undeclared, [], `these flows consume ${LOCALE_DOMAIN} without holding a lease on it`);
});

test("reader flows lease the account language SHARED; its writers take it EXCLUSIVELY (never both)", () => {
  assert.deepEqual(leaseDomainsForFlows(["deeplink-parent-curriculum-tab.yaml"]), {
    exclusive: ["lesson_run.beta"],
    shared: [LOCALE_DOMAIN],
  });
  assert.deepEqual(leaseDomainsForFlows(["login-parent"]), { exclusive: [], shared: [LOCALE_DOMAIN] });
  // A lane that writes a domain already covers its own reads of it.
  assert.deepEqual(leaseDomainsForFlows(["login-parent", "language-settings-change"]), {
    exclusive: [LOCALE_DOMAIN],
    shared: [],
  });
});

test("onboarding declares its complete write domain: roster + tenant billing/entitlements (Free activation)", () => {
  // Any flow that signs in as the canonical parent and confirms a plan choice
  // writes the tenant's billing/entitlement state (PlanStep →
  // api.activateFreePlan(tenantId) → billing-svc).
  const planWriters = flowsOnDisk().filter((f) => {
    const text = flowClosureText(join(FLOWS_DIR, `${f}.yaml`));
    return text.includes("MAESTRO_PARENT_EMAIL") && /id:\s*"onboarding-plan-free-continue"/.test(text);
  });
  assert.deepEqual(planWriters.sort(), ["onboarding-school-district-control", "onboarding-school-external-only"]);
  for (const f of planWriters) {
    const def = GROUPS[groupOf(f)];
    for (const d of ["parent.roster", "parent.billing", "tenant.entitlements"]) {
      assert.ok(def.mutates.includes(d), `${f} (group ${groupOf(f)}) writes ${d} without declaring it`);
    }
  }
  const lease = leaseDomainsForFlows(planWriters);
  assert.deepEqual(lease.exclusive, ["parent.billing", "parent.roster", "subjects:learner.alpha", "tenant.entitlements"]);
  assert.ok(
    preflightAliasesForFlows(planWriters).includes("billing.pro_upgrade_subject"),
    "the lane holding the billing domain re-arms the subject selection",
  );
});

test("every writer of tenant.entitlements shares ONE scheduling unit (never parallel emulators)", () => {
  for (const { label, flows } of selections()) {
    const units: Unit[] = buildUnits(flows);
    const writers = units.filter((u) => u.mutates.has("tenant.entitlements"));
    assert.ok(writers.length <= 1, `${label}: tenant.entitlements is written by ${writers.length} units`);
    if (flows.some((f) => groupOf(f) === "onboarding")) {
      assert.deepEqual(
        writers[0].groups.filter((g) => ["billing", "learner-work", "onboarding"].includes(g)).sort(),
        ["billing", "learner-work", "onboarding"].filter((g) => flows.some((f) => groupOf(f) === g)),
        `${label}: onboarding must co-schedule with billing and learner-work`,
      );
    }
  }
});

test("the account-language writers are the EXCLUSIVE segment on every selection; no main unit writes what another reads", () => {
  for (const { label, flows } of selections()) {
    const { main, exclusive, exclusiveDomains } = splitPhases(buildUnits(flows)) as {
      main: Unit[];
      exclusive: Unit[];
      exclusiveDomains: string[];
    };
    const writers = flows.filter((f) => GROUPS[groupOf(f)].mutates.includes(LOCALE_DOMAIN));
    assert.deepEqual(exclusive.flatMap((u) => u.flows).sort(), [...writers].sort(), `${label}: locale writers must be gated`);
    if (writers.length > 0) assert.deepEqual(exclusiveDomains, [LOCALE_DOMAIN], label);
    for (const u of main) {
      for (const other of main) {
        if (u === other) continue;
        const clash = [...u.mutates].filter((d) => other.reads.has(d));
        assert.deepEqual(clash, [], `${label}: main unit ${u.name} writes ${clash.join(",")} which ${other.name} reads in parallel`);
      }
    }
  }
});

test("splitPhases fails closed when two gated writers read each other's writes", () => {
  const unit = (name: string, mutates: string[], reads: string[]): Unit => ({
    name,
    groups: [name],
    flows: [name],
    mutates: new Set(mutates),
    reads: new Set(reads),
  });
  assert.throws(
    () => splitPhases([unit("a", ["x"], ["y"]), unit("b", ["y"], ["x"]), unit("c", [], ["x", "y"])]),
    /no safe schedule/,
  );
});

test("packing is deterministic and never splits a scheduling unit across shards", () => {
  const flows = selected("full", "android");
  const a = packShards(flows, 3);
  const b = packShards([...flows].reverse(), 3); // input order must not matter
  assert.deepEqual(a, b);
  const units: Unit[] = buildUnits(flows);
  for (const u of splitPhases(units).main as Unit[]) {
    const holders = a.shards.filter((s: { flows: string[] }) => u.flows.some((f) => s.flows.includes(f)));
    assert.equal(holders.length, 1, `unit ${u.name} split across shards`);
    for (const f of u.flows) assert.ok(holders[0].flows.includes(f), `${f} split away from unit ${u.name}`);
  }
  assert.deepEqual(a.exclusive.flows, ["language-settings-change", "language-settings-restart-later", "language-signin-reconciliation"]);
});

test("groups with overlapping mutation domains land in the SAME shard", () => {
  const flows = selected("full", "android");
  const { shards } = packShards(flows, 3);
  const domainShard = new Map<string, number>();
  for (const shard of shards) {
    for (const group of shard.groups as string[]) {
      for (const domain of GROUPS[group].mutates) {
        if (domainShard.has(domain)) assert.equal(domainShard.get(domain), shard.id, `mutation domain ${domain} spans shards`);
        domainShard.set(domain, shard.id);
      }
    }
  }
});

test("unmapped flows fail packing and lease derivation loudly (never silently scheduled)", () => {
  assert.throws(() => packShards(["not-a-real-flow"], 2), /unmapped flows/);
  assert.throws(() => leaseDomainsForFlows(["not-a-real-flow.yaml"]), /unmapped flows/);
});

test("CLI lease helpers print the derived scopes for the workflow (comma-joined, empty = none)", () => {
  const cli = (flag: string, flows: string) =>
    spawnSync(process.execPath, [join(MOBILE, "scripts", "e2e-journey-groups.mjs"), flag, flows], { encoding: "utf8" });
  assert.equal(cli("--lease-resources-for-flows", "login-parent.yaml").stdout, "");
  assert.equal(cli("--shared-lease-resources-for-flows", "login-parent.yaml login-teacher.yaml").stdout, LOCALE_DOMAIN);
  assert.equal(
    cli("--lease-resources-for-flows", "onboarding-school-external-only.yaml").stdout,
    "parent.billing,parent.roster,subjects:learner.alpha,tenant.entitlements",
  );
  assert.equal(
    cli("--preflight-aliases-for-flows", "login-parent.yaml").stdout,
    "parent.primary,learner.alpha,learner.beta,learner.setup_incomplete",
  );
});
