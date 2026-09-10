#!/usr/bin/env node
/**
 * Deterministic journey groups + shard packing for Mobile E2E (Prompt 4 WS3).
 *
 * WHY: the 2026-08-25 scheduled run (32806966311) proved a single serial
 * `maestro test .maestro` of the full suite cannot fit the 90-minute job —
 * the runner killed it mid-flow with no JUnit written (see
 * docs/mobile-app/25-e2e-incident-2026-08-25.md). Sharding fixes capacity,
 * but only if it can never split fixture-mutation domains across parallel
 * emulators: two shards mutating the SAME staging learner concurrently would
 * trade one deterministic failure for a flaky one.
 *
 * Every flow is therefore EXPLICITLY mapped to a journey group, and each
 * group declares the staging fixture domains its flows MUTATE (write, not
 * read). The packer:
 *   - never splits a group across shards;
 *   - MERGES groups whose mutation domains overlap (they must share an
 *     emulator, where Maestro runs them serially);
 *   - packs the resulting units into N shards by estimated duration,
 *     deterministically (sorted greedy, name tie-break) — the same inputs
 *     always produce the same shards, so a re-run reproduces the schedule.
 *
 * FAIL-CLOSED: a flow file with no mapping fails planning. Adding a flow
 * forces its author to declare where it runs and what it mutates.
 */
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FLOWS_DIR = join(ROOT, ".maestro", "flows");

/**
 * group    — the deterministic scheduling unit (never split across shards).
 * mutates  — staging fixture domains the group's flows WRITE. Groups with
 *            overlapping domains are merged into one shard unit. An empty
 *            list means read-only against fixtures (session/device records,
 *            which are append-only and concurrency-safe, do not count).
 * seconds  — per-flow runtime estimate used for shard balancing (measured
 *            from the 2026-08-25 evidence where available, re-read against
 *            the Android shard journals of nightly 34434510318 on 2026-09-10:
 *            the door/clerk flows run 35–100 s, a full journey with
 *            clear-state relaunch + sign-in 100–180 s, the learner lesson
 *            flows 230–460 s). Balancing-only: a wrong estimate skews
 *            balance, never correctness — but a skewed balance is how
 *            shard 1 exhausted its run budget with a flow unexecuted while
 *            shard 3 finished 1 100 s early.
 */
export const JOURNEY_GROUPS = {
  "auth-doors": {
    mutates: [],
    flows: {
      "login-parent": 110,
      "login-learner": 160,
      "login-caregiver": 110,
      "login-teacher": 110,
      "login-therapist": 110,
      "clerk-adult-signin": 100,
      "clerk-email-wrong-code": 90,
      "clerk-identity-review": 50,
      "clerk-learner-toggle": 60,
      "clerk-navigation-back": 60,
      "clerk-password-escape": 60,
      "clerk-start-methods": 60,
    },
  },
  "parent-navigation": {
    // deeplink-multichild-pin-handoff CONSUMES learner TWO's not-started
    // lesson run (it starts it) — a consumable, so it is a mutation domain:
    // a concurrent lane must never start the run this lane's preflight proved
    // not-started.
    mutates: ["lesson_run.beta"],
    flows: {
      "android-back-navigation": 270,
      "parent-learner-switch": 130,
      "deeplink-back-restores-context": 120,
      "deeplink-held-through-relaunch": 140,
      "deeplink-held-through-signin": 110,
      "deeplink-multichild-pin-handoff": 120,
      "deeplink-parent-curriculum-tab": 120,
      "deeplink-parent-edit-form": 120,
      "deeplink-resource-slug": 120,
      "push-deeplink-open": 120,
    },
  },
  billing: {
    // Plan/billing surfaces of the canonical parent — store sheets, plan
    // tiles, restore. Serialized within one shard.
    //
    // tenant.entitlements: the billing flows write the TENANT-scoped
    // subscription context (subscriptions / tutor_subscriptions) that
    // tutor-svc's learner entitlement projection reads
    // (services/tutor-svc/src/lib/learner-entitlements.ts →
    // loadEntitlementContextForTenant). The learner-work flows RENDER from
    // that projection (Tutors.tsx tut.unlocked), so the two groups share the
    // domain and must never run on parallel emulators: iOS run 33433327407's
    // shard split let a billing flow mutate the tenant context while shard 2's
    // learner-lesson-complete read every tutor locked.
    mutates: ["parent.billing", "tenant.entitlements"],
    flows: {
      "billing-play-lifecycle": 220,
      "billing-play-no-stripe": 150,
      "billing-restore-empty": 150,
      "parent-pro-subject-selection": 180,
      "deeplink-billing-upgrade-context": 150,
    },
  },
  "learner-work": {
    // Learner alpha's lesson/homework/quiz progress — plus tenant.entitlements
    // (see the billing group note: the tutor cards these flows drive render
    // from the tenant-scoped entitlement projection billing flows mutate).
    mutates: ["learner.alpha.progress", "tenant.entitlements"],
    flows: {
      "learner-lesson-complete": 480,
      "learner-lesson-lock": 230,
      "lesson-explainer-preview": 150,
      "deeplink-homework-assignment": 180,
      "deeplink-homework-assignment-scheme": 180,
      "deeplink-learner-quiz-cold": 230,
      "deeplink-learner-quiz-cold-scheme": 270,
      "deeplink-learner-quiz-warm": 180,
      "deeplink-stage-homework-mode": 180,
      "offline-resume": 150,
    },
  },
  "role-journeys": {
    mutates: [],
    flows: {
      "caregiver-journey": 240,
      "caregiver-restricted-section": 150,
      "teacher-journey": 240,
      "therapist-journey": 240,
      "cross-tenant-denial": 120,
      "rbac-learner-denied-parent-billing": 150,
      "deeplink-wrong-role-recovery": 150,
    },
  },
  onboarding: {
    // Adds a learner to the canonical parent's roster (Ctl/Ext<run>), saves
    // that learner's assessment draft and activates Free for the tenant. The
    // school affiliation itself is written at assessment submit, which these
    // flows do not reach (station retired in 0c439fce).
    mutates: ["parent.roster"],
    flows: {
      "onboarding-school-district-control": 240,
      "onboarding-school-external-only": 240,
    },
  },
  activation: {
    // Creates learners on the activation fixture parent (flag-gated lane).
    mutates: ["parent.roster"],
    flows: {
      "activation-happy-path": 300,
      "activation-consent-decline": 180,
      "activation-plan-free-one-tap": 240,
      "activation-resume-after-kill": 240,
    },
  },
  focus: {
    // post-v1: excluded from first-release lanes; runs on the
    // production-focus-future profile lane.
    mutates: ["parent.focus-pairing"],
    flows: {
      "parent-focus-center": 180,
    },
  },
  language: {
    // Unified-i18n Waves 7+8. The signed-in flows WRITE the canonical
    // parent's account-language record (uiLocale saves, and sign-in can
    // promote an anonymous device selection as source:device_hint), so the
    // whole group serializes in one shard — two emulators racing the same
    // preference row would trade a deterministic result for a flaky one.
    // Every flow restores English (device AND account) before it ends.
    mutates: ["parent.language-preferences"],
    flows: {
      "language-preauth-persist": 120,
      "language-offline-preauth": 180,
      "language-pin-gate": 240,
      "language-signin-reconciliation": 180,
      "language-settings-change": 240,
      "language-rtl-restart-now": 240,
      "language-settings-restart-later": 240,
      "language-family-parent": 240,
      "language-family-nonparent": 180,
    },
  },
};

/** flow name → group name (derived; single source is JOURNEY_GROUPS). */
export function groupOf(flowName) {
  for (const [group, def] of Object.entries(JOURNEY_GROUPS)) {
    if (flowName in def.flows) return group;
  }
  return null;
}

/**
 * FAIL-CLOSED coverage check: every flow file on disk must be mapped, and
 * every mapped flow must exist on disk (a stale mapping is drift too).
 * Returns { unmapped, stale } — both empty when healthy.
 */
export function coverage() {
  const onDisk = new Set(
    readdirSync(FLOWS_DIR)
      .filter((f) => f.endsWith(".yaml"))
      .map((f) => f.replace(/\.yaml$/, "")),
  );
  const mapped = new Set(Object.values(JOURNEY_GROUPS).flatMap((g) => Object.keys(g.flows)));
  return {
    unmapped: [...onDisk].filter((f) => !mapped.has(f)).sort(),
    stale: [...mapped].filter((f) => !onDisk.has(f)).sort(),
  };
}

/**
 * The exclusive fixture-lease resources a shard must HOLD for its device
 * window, derived from its flows' mutation domains (the same declarations the
 * packer merges on — one source of truth, so the lease scope can never drift
 * from the shard plan). Domains map 1:1 onto required-state.yaml
 * mutableLeases.resources; parent.billing additionally implies the legacy
 * subjects:learner.alpha resource (the mutable subject selection lives on the
 * billing surface). Read-only shards return [] and lease nothing.
 *
 * Flow names may carry their .yaml extension (the workflow passes file names).
 */
export function leaseResourcesForFlows(flowNames) {
  const resources = new Set();
  for (const raw of flowNames) {
    const name = String(raw).replace(/\.yaml$/, "");
    const group = groupOf(name);
    if (!group) {
      throw new Error(`leaseResourcesForFlows: unmapped flow "${name}" — declare a journey group first`);
    }
    for (const d of JOURNEY_GROUPS[group].mutates) resources.add(d);
  }
  if (resources.has("parent.billing")) resources.add("subjects:learner.alpha");
  return [...resources].sort();
}

/** Per-flow duration estimate (seconds); balancing input only. */
export function estimateSeconds(flowName) {
  for (const def of Object.values(JOURNEY_GROUPS)) {
    if (flowName in def.flows) return def.flows[flowName];
  }
  return 180; // unmapped flows fail planning before this matters
}

/**
 * Pack the SELECTED flows (already filtered by suite/platform) into at most
 * `maxShards` shards.
 *
 * Deterministic: groups (merged by overlapping mutation domains) are sorted
 * by estimated duration descending with a name tie-break, then greedy-packed
 * into the least-loaded shard (index tie-break). Same input → same output.
 *
 * Returns [{ id, flows: [names…], estimatedSeconds, groups: [names…] }, …]
 * with 1-based contiguous ids and no empty shards.
 */
export function packShards(selectedFlowNames, maxShards) {
  if (!Number.isInteger(maxShards) || maxShards < 1) {
    throw new Error(`maxShards must be a positive integer, got ${maxShards}`);
  }
  const { unmapped } = coverage();
  const unknown = selectedFlowNames.filter((f) => groupOf(f) === null);
  if (unknown.length > 0) {
    throw new Error(
      `unmapped flows (declare a journey group + mutation domains in e2e-journey-groups.mjs): ${unknown.join(", ")}` +
        (unmapped.length ? ` (on-disk unmapped: ${unmapped.join(", ")})` : ""),
    );
  }

  // Group the selection.
  const byGroup = new Map();
  for (const f of [...selectedFlowNames].sort()) {
    const g = groupOf(f);
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(f);
  }

  // Merge groups whose mutation domains overlap (union-find over domains).
  const units = []; // { name, groups:[..], flows:[..], seconds, domains:Set }
  for (const [group, flows] of [...byGroup.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const domains = new Set(JOURNEY_GROUPS[group].mutates);
    const seconds = flows.reduce((s, f) => s + estimateSeconds(f), 0);
    const overlapping = units.filter((u) => [...domains].some((d) => u.domains.has(d)));
    if (overlapping.length > 0) {
      const target = overlapping[0];
      target.groups.push(group);
      target.flows.push(...flows);
      target.seconds += seconds;
      for (const d of domains) target.domains.add(d);
    } else {
      units.push({ name: group, groups: [group], flows: [...flows], seconds, domains });
    }
  }

  // Deterministic greedy bin-packing.
  const shardCount = Math.min(maxShards, units.length) || 1;
  const shards = Array.from({ length: shardCount }, () => ({ flows: [], groups: [], seconds: 0 }));
  const ordered = [...units].sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name));
  for (const unit of ordered) {
    let best = 0;
    for (let i = 1; i < shards.length; i++) {
      if (shards[i].seconds < shards[best].seconds) best = i;
    }
    shards[best].flows.push(...unit.flows);
    shards[best].groups.push(...unit.groups);
    shards[best].seconds += unit.seconds;
  }

  return shards
    .filter((s) => s.flows.length > 0)
    .map((s, i) => ({
      id: i + 1,
      flows: [...s.flows].sort(),
      groups: [...s.groups].sort(),
      estimatedSeconds: s.seconds,
    }));
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  // --lease-resources-for-flows "<a.yaml b.yaml …>" prints the comma-joined
  // exclusive lease resources the shard must hold (empty output = read-only
  // shard, nothing to lease). Consumed by mobile-e2e.yml's lane preflight.
  const flagIdx = process.argv.indexOf("--lease-resources-for-flows");
  if (flagIdx >= 0) {
    const flows = (process.argv[flagIdx + 1] ?? "").split(/[\s,]+/).filter(Boolean);
    process.stdout.write(leaseResourcesForFlows(flows).join(","));
    process.exit(0);
  }
  const cov = coverage();
  if (cov.unmapped.length || cov.stale.length) {
    if (cov.unmapped.length) console.error(`UNMAPPED flows: ${cov.unmapped.join(", ")}`);
    if (cov.stale.length) console.error(`STALE mappings: ${cov.stale.join(", ")}`);
    process.exit(1);
  }
  console.log("journey-group coverage OK: every flow mapped, no stale mappings");
}
