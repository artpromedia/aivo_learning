#!/usr/bin/env node
/**
 * Deterministic journey groups + fixture-domain scheduling for Mobile E2E
 * (Prompt 4 WS3; readers/writers + exclusive segments: P06).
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
 * group declares the staging fixture domains its flows
 *   MUTATE (`mutates`) — written; held EXCLUSIVELY for the shard window, and
 *                        groups with overlapping writes are MERGED into one
 *                        scheduling unit (serial on one emulator);
 *   READ   (`reads`)   — consumed without writing; held SHARED (a reader
 *                        lease) so another lane's writer waits for them.
 *
 * WHY `reads` (P06, nightly 35815707186): mutation-only leases let the
 * language group save العربية to the canonical parent's account (android
 * shard 2, language-settings-restart-later 04:34:23–04:37:06) while shard 3's
 * deeplink-parent-curriculum-tab — "read-only", so it leased nothing —
 * signed in as that parent and found the learner-detail tabs in Arabic
 * (04:34:41–04:36:41). A consumer is part of the lock.
 *
 * Almost every group signs in as the canonical parent, so the writer of the
 * account language cannot be co-located with all of its readers. A unit that
 * WRITES a domain some OTHER unit READS is therefore scheduled as an
 * EXCLUSIVE SEGMENT: appended to the end of one shard, run only after the
 * shard's runner acquires the domain exclusively (every reader lane has
 * drained), and released canonical afterwards. The packer never places such
 * a unit in the parallel main phase.
 *
 * FAIL-CLOSED: a flow file with no mapping fails planning. Adding a flow
 * forces its author to declare where it runs, what it mutates and what it
 * consumes. Timing lives in e2e-timing-baseline.json (MEASURED), not here.
 */
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FLOW_DIRS = ["flows", "acceptance"].map(dir => join(ROOT, ".maestro", dir));

/** The canonical parent's server-stored interface language (required-state accountLanguage). */
export const LOCALE_DOMAIN = "parent.language-preferences";

/**
 * group    — the deterministic scheduling unit (never split across shards).
 * mutates  — staging fixture domains the group's flows WRITE (exclusive).
 * readOnlyFlows — (optional) flows of the group that write NONE of its
 *            `mutates` domains. Scheduling still merges whole groups by
 *            `mutates` (a shard always carries the group's writer too), but
 *            a lane that runs a SUBSET of flows — the device-matrix smoke
 *            lanes — leases exactly what its flows write. Each entry is a
 *            verified claim about the flow, not a convenience.
 * writers  — (optional) domain → the flows of the group that WRITE it, for
 *            a domain of `mutates` only some members write. A lane leases
 *            that domain only when one of the listed flows is selected for
 *            it; a domain with no entry is written by every member that is
 *            not read-only. Each entry is a verified claim, like
 *            readOnlyFlows (e2e-journey-groups.test.ts checks the flows).
 * reads    — domains the group's flows CONSUME without writing (shared).
 *            Every flow that signs in as the canonical parent — directly or
 *            through helpers/learner-sign-in.yaml, which bootstraps the
 *            learner picker with a parent sign-in — renders in that
 *            account's server-stored language, and its copy assertions are
 *            English: it READS parent.language-preferences.
 * flows    — the group's flow names (without .yaml).
 */
export const JOURNEY_GROUPS = {
  "auth-doors": {
    // login-parent / login-learner sign in as the canonical parent.
    mutates: [],
    reads: [LOCALE_DOMAIN],
    flows: [
      "login-parent",
      "login-learner",
      "login-caregiver",
      "login-teacher",
      "login-therapist",
      "clerk-adult-signin",
      "clerk-email-wrong-code",
      "clerk-identity-review",
      "clerk-learner-toggle",
      "clerk-navigation-back",
      "clerk-password-escape",
      "clerk-start-methods",
    ],
  },
  "parent-navigation": {
    // deeplink-multichild-pin-handoff CONSUMES learner TWO's not-started
    // lesson run (it starts it) — a consumable, so it is a mutation domain:
    // a concurrent lane must never start the run this lane's preflight proved
    // not-started. Every flow here asserts English parent copy.
    mutates: ["lesson_run.beta"],
    // READ-ONLY members (device-matrix smoke subset): android-back-navigation
    // walks Messages/Care team and back; parent-learner-switch only changes
    // the device-local active learner (AppContext setActiveLearnerId) and
    // reads each child's data. Neither opens learner two's lesson run — only
    // deeplink-multichild-pin-handoff consumes lesson_run.beta.
    readOnlyFlows: ["android-back-navigation", "parent-learner-switch", "session-review"],
    reads: [LOCALE_DOMAIN],
    flows: [
      "android-back-navigation",
      "parent-learner-switch",
      "deeplink-back-restores-context",
      "deeplink-held-through-relaunch",
      "deeplink-held-through-signin",
      "deeplink-multichild-pin-handoff",
      "deeplink-parent-curriculum-tab",
      "deeplink-parent-edit-form",
      "deeplink-parent-edit-form-scheme",
      "deeplink-resource-slug",
      "deeplink-resource-slug-scheme",
      "push-deeplink-open",
      "session-review",
    ],
  },
  "parent-curriculum": {
    // C9: reads learner alpha's effective sources and weekly plans and opens
    // the weekly-plan composer, then cancels it: no fixture domain is
    // written, so the group is its own unit and packs into any shard. It
    // signs in as the canonical parent and asserts English copy.
    mutates: [],
    reads: [LOCALE_DOMAIN],
    flows: ["parent-curriculum-sources-plans"],
  },
  invitations: {
    mutates: ["invite.collaboration"],
    reads: [LOCALE_DOMAIN],
    flows: ["collaboration-invitation-acceptance"],
  },
  "care-team": {
    mutates: ["learner.beta.care-team"],
    reads: ["learner.alpha.care-team", LOCALE_DOMAIN],
    flows: ["care-team-invitation-access"],
  },
  iep: {
    // learner.iep_canonical's canonical plan/draft (re-armed by the controller).
    mutates: ["learner.iep_canonical.iep"],
    reads: [LOCALE_DOMAIN],
    flows: ["iep-lifecycle"],
  },
  "baseline-handoff": {
    mutates: ["learner.baseline_handoff.baseline"],
    reads: [LOCALE_DOMAIN],
    flows: ["baseline-handoff"],
  },
  notifications: {
    mutates: ["parent.notifications.read-state"],
    reads: [LOCALE_DOMAIN],
    flows: ["messages-notification-destinations"],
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
    reads: [LOCALE_DOMAIN],
    flows: [
      "billing-play-lifecycle",
      "billing-play-no-stripe",
      "billing-restore-empty",
      "parent-pro-subject-selection",
      "deeplink-billing-upgrade-context",
    ],
  },
  "entry-check": {
    // entry-check-rhythm submits an entry check under the canonical learner —
    // an entry-check write is a consumable (a second lane's preflight must
    // not re-arm the same open check mid-run). The flow also depends on the
    // converged music subject selection (cadence is expansion-tier): writing
    // the selection is a subjects:learner.alpha write, so the lane holds that
    // lease exclusively and its preflight re-arms it like every other lane.
    // Declaring parent.billing (the surface the selection re-arm writes)
    // both leases the implied subjects:learner.alpha exclusively AND merges
    // this group into the billing unit, so the Pro subject-selection flow
    // can never run in a parallel shard under it — and no other lane's
    // converge can reset [music] mid-run (run 39059475167 attempt 2).
    mutates: ["learner.alpha.entry_check", "parent.billing"],
    reads: [LOCALE_DOMAIN],
    flows: ["entry-check-rhythm"],
  },
  "learner-work": {
    // Learner alpha's lesson/homework/quiz progress — plus tenant.entitlements
    // (see the billing group note: the tutor cards these flows drive render
    // from the tenant-scoped entitlement projection billing flows mutate).
    mutates: ["learner.alpha.progress", "learner.alpha.focus", "tenant.entitlements"],
    // learner.alpha.focus is learner alpha's Focus state: the entitlement
    // projection the web converge re-arms (focus.entitlement) and the
    // sessions a lock registers. Only a flow that engages a lock writes it,
    // and learner-lesson-lock is the group's one lock flow. The others start
    // lessons, homework and quizzes on a device with no enrollment and no
    // pairing, where the Focus agent has no policy to apply and registers no
    // session. Before this entry every lane that carried any learner-work
    // flow held the domain exclusively for its whole window, although the
    // lock flow runs in no lane (aivo-pad, e2e-plan.mjs): Mobile E2E 1630
    // lost a shard to that hold, and the staging web converge waits on it.
    writers: { "learner.alpha.focus": ["learner-lesson-lock", "learner-focus-switch-guard"] },
    reads: [LOCALE_DOMAIN],
    flows: [
      "learner-lesson-complete",
      "learner-stage-today",
      "learner-stage-v1",
      // P04: finishes a lesson of learner alpha's (through an airplane-mode
      // loss, a kill/relaunch and the reconnect) — the same progress write.
      "learner-lesson-complete-recovery",
      "learner-lesson-lock",
      "learner-focus-switch-guard",
      "lesson-explainer-preview",
      "lesson-explainer-video",
      "deeplink-homework-assignment",
      "deeplink-homework-assignment-scheme",
      // CC-1 (E2E-02) variants of homework-open-session-start: the typed one
      // spends a hint on the homework.ready session; the photo-unavailable one
      // creates and rejects a lesson-shell intake.
      "homework-typed-entry-guided",
      "homework-photo-unavailable-typed-entry",
      "deeplink-learner-quiz-cold",
      "deeplink-learner-quiz-cold-scheme",
      "deeplink-learner-quiz-warm",
      // RT-13 (unscheduled, written not run): submits quiz.assigned_unsubmitted,
      // a learner.alpha.progress write, so it belongs after the quiz link checks
      // above, which need the quiz unsubmitted.
      "learner-quiz-take-submit",
      // RT-04 (unscheduled, written not run): one append-only Feelings check-in
      // as learner alpha; no fixture domain resets or reads it.
      "learner-special-needs-feelings",
      "deeplink-stage-homework-mode",
      "offline-resume",
      "persona-s8-reserve",
      "persona-s13-high-support",
    ],
  },
  "role-journeys": {
    // cross-tenant-denial signs in as the parent; rbac-learner-denied-parent-
    // billing and deeplink-wrong-role-recovery reach the learner through the
    // parent-bootstrapped picker.
    mutates: [],
    reads: [LOCALE_DOMAIN],
    flows: [
      "caregiver-journey",
      "caregiver-restricted-section",
      "teacher-journey",
      "therapist-journey",
      "cross-tenant-denial",
      "rbac-learner-denied-parent-billing",
      "deeplink-wrong-role-recovery",
      "deeplink-wrong-role-recovery-scheme",
      "classroom-sync",
    ],
    readOnlyFlows: ["classroom-sync"],
  },
  "teacher-curriculum": {
    // Each flow opens its OWN controller-armed draft (curriculum.version_
    // publishable: one per flow and platform). They conflicted on a shared one
    // in every order — revision-publish publishes, web-handoff saves the text
    // the others type — and orderFlows sorts by guard slack, never by a pinned
    // order, so per-flow drafts are what make the group order-independent
    // (e2e-flow-contracts: no two flows of a group read one consumed id).
    mutates: ["teacher.curriculum.version"],
    reads: [],
    dedicatedShard: true,
    flows: [
      "teacher-curriculum-dirty-publish-blocked",
      "teacher-curriculum-revision-publish",
      "teacher-curriculum-web-handoff",
    ],
  },
  onboarding: {
    // Adds a learner to the canonical parent's roster (per-run TRANSIENT
    // learner — required-state canonical.namespace.transientLearners) and
    // explicitly chooses Free for it: PlanStep → api.activateFreePlan(tenantId)
    // → billing-svc, a TENANT-scoped billing/entitlement write. The group
    // leased only parent.roster before P06, so its Free activation could run
    // concurrently with the billing flows (which re-arm the tenant's Pro
    // context) and with learner-work (whose tutor cards read it). Declaring
    // the complete write domain co-schedules all three writers of
    // tenant.entitlements in one unit and makes a concurrent run's writer
    // wait for this lane's lease instead of mutating under it.
    mutates: ["parent.roster", "parent.billing", "tenant.entitlements"],
    reads: [LOCALE_DOMAIN],
    flows: ["onboarding-school-district-control", "onboarding-school-external-only"],
  },
  activation: {
    // Creates learners on the activation fixture parent (flag-gated lane).
    mutates: ["parent.roster"],
    reads: [],
    flows: [
      "activation-happy-path",
      "activation-consent-decline",
      "activation-plan-free-one-tap",
      "activation-resume-after-kill",
    ],
  },
  focus: {
    // post-v1: excluded from first-release lanes; no automated CI lane runs
    // Focus flows yet (manual/hardware runs only with Focus enabled).
    mutates: ["parent.focus-pairing"],
    reads: [LOCALE_DOMAIN],
    flows: ["parent-focus-center"],
  },
  "language-device": {
    // Unified-i18n Waves 7+8, the DEVICE-scoped half: pre-auth picks (the
    // anonymous choice lives on the device, never on the account while
    // signed out), the RTL restart, the PIN-gate copy and the read-only
    // family-language views. They sign in as the parent (pin-gate,
    // family-parent) without committing a language, so they READ the account
    // locale. Every flow that commits a pre-auth pick restores English
    // before it ends and, however it ends, relaunches with clearState +
    // clearKeychain (onFlowComplete): the iOS Keychain keeps the anonymous
    // choice across clearState, so it would otherwise render the next flow's
    // door in that language (and be promoted to an account with no stored
    // row by its sign-in).
    mutates: [],
    reads: [LOCALE_DOMAIN],
    flows: [
      "language-preauth-persist",
      "language-offline-preauth",
      "language-pin-gate",
      "language-rtl-restart-now",
      "language-family-parent",
      "language-family-nonparent",
    ],
  },
  "language-account": {
    // The flows that WRITE the canonical parent's account language (settings
    // row saves; sign-in promotion of an anonymous pick as device_hint).
    // Nearly every other group reads that record, so this unit runs as an
    // EXCLUSIVE SEGMENT after the readers drain; the lease release returns
    // the account canonical (controller cleanup), whatever a failed flow left.
    mutates: [LOCALE_DOMAIN],
    reads: [],
    flows: ["language-settings-change", "language-settings-restart-later", "language-signin-reconciliation"],
  },
};

const stem = (f) => String(f).replace(/\.yaml$/, "");

/** flow name → group name (derived; single source is JOURNEY_GROUPS). */
export function groupOf(flowName) {
  const name = stem(flowName);
  for (const [group, def] of Object.entries(JOURNEY_GROUPS)) {
    if (def.flows.includes(name)) return group;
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
    FLOW_DIRS.flatMap(dir => readdirSync(dir))
      .filter((f) => f.endsWith(".yaml"))
      .map((f) => f.replace(/\.yaml$/, "")),
  );
  const mapped = new Set(Object.values(JOURNEY_GROUPS).flatMap((g) => g.flows));
  return {
    unmapped: [...onDisk].filter((f) => !mapped.has(f)).sort(),
    stale: [...mapped].filter((f) => !onDisk.has(f)).sort(),
  };
}

function requireMapped(flowNames) {
  const unknown = flowNames.map(stem).filter((f) => groupOf(f) === null);
  if (unknown.length > 0) {
    const { unmapped } = coverage();
    throw new Error(
      `unmapped flows (declare a journey group + mutation/read domains in e2e-journey-groups.mjs): ${unknown.join(", ")}` +
        (unmapped.length ? ` (on-disk unmapped: ${unmapped.join(", ")})` : ""),
    );
  }
}

/**
 * FAIL-CLOSED declaration check: a `readOnlyFlows` entry must be a member of
 * its group, and a group that declares `mutates` must keep at least one
 * writer (otherwise its domains are fiction and the merge is wrong). A
 * `writers` entry must name a domain the group mutates and at least one
 * flow, each a member of the group that is not also declared read-only.
 * Returns the problems (empty when healthy).
 */
export function declarationProblems(groups = JOURNEY_GROUPS) {
  const problems = [];
  for (const [name, def] of Object.entries(groups)) {
    for (const f of def.readOnlyFlows ?? []) {
      if (!def.flows.includes(f)) problems.push(`${name}: readOnlyFlows names ${f}, which is not a flow of the group`);
    }
    if (def.mutates.length > 0 && def.flows.every((f) => (def.readOnlyFlows ?? []).includes(f))) {
      problems.push(`${name}: declares mutates [${def.mutates.join(", ")}] but lists every flow read-only`);
    }
    for (const [domain, flows] of Object.entries(def.writers ?? {})) {
      if (!def.mutates.includes(domain)) problems.push(`${name}: writers names ${domain}, which the group does not mutate`);
      if (!Array.isArray(flows) || flows.length === 0) {
        problems.push(`${name}: writers lists no flow for ${domain} (drop the domain from mutates instead)`);
        continue;
      }
      for (const f of flows) {
        if (!def.flows.includes(f)) problems.push(`${name}: writers names ${f} for ${domain}, which is not a flow of the group`);
        else if ((def.readOnlyFlows ?? []).includes(f)) problems.push(`${name}: ${f} is declared read-only and a writer of ${domain}`);
      }
    }
  }
  return problems;
}

/**
 * The domains ONE flow writes: none for a declared read-only member;
 * otherwise its group's `mutates`, less every domain whose declared
 * `writers` do not include the flow.
 */
export function writesOf(flowName) {
  requireMapped([flowName]);
  const name = stem(flowName);
  const def = JOURNEY_GROUPS[groupOf(name)];
  if ((def.readOnlyFlows ?? []).includes(name)) return [];
  return def.mutates.filter((domain) => {
    const writers = def.writers?.[domain];
    return writers === undefined || writers.includes(name);
  });
}

/**
 * The fixture-lease scopes a set of flows needs, derived from the same
 * declarations the packer schedules by (one source of truth: the lease scope
 * can never drift from the shard plan). Domains map 1:1 onto
 * required-state.yaml mutableLeases.resources; parent.billing additionally
 * implies the legacy subjects:learner.alpha resource (the mutable subject
 * selection lives on the billing surface).
 *   exclusive — every domain some flow WRITES (per flow: a declared
 *               read-only member of a writing group writes nothing, and a
 *               domain with declared `writers` is written only by them, so
 *               learner.alpha.focus is leased only with a lock flow);
 *   shared    — every domain some flow READS and none writes (a domain held
 *               exclusively already covers the lane's reads of it).
 * A shard carries whole groups, so its scope equals the group-level one
 * (less a `writers` domain none of its selected flows writes); a device
 * lane's smoke SUBSET leases exactly what its own flows write.
 */
export function leaseDomainsForFlows(flowNames) {
  requireMapped(flowNames);
  const exclusive = new Set();
  const reads = new Set();
  for (const raw of flowNames) {
    const def = JOURNEY_GROUPS[groupOf(raw)];
    for (const d of writesOf(raw)) exclusive.add(d);
    for (const d of def.reads ?? []) reads.add(d);
  }
  if (exclusive.has("parent.billing")) exclusive.add("subjects:learner.alpha");
  return {
    exclusive: [...exclusive].sort(),
    shared: [...reads].filter((d) => !exclusive.has(d)).sort(),
  };
}

/** Back-compat: the EXCLUSIVE lease resources of a set of flows. */
export function leaseResourcesForFlows(flowNames) {
  return leaseDomainsForFlows(flowNames).exclusive;
}

/** The SHARED (reader) lease resources of a set of flows. */
export function sharedLeaseResourcesForFlows(flowNames) {
  return leaseDomainsForFlows(flowNames).shared;
}

/**
 * The fixture aliases a lane preflight must converge for its flows — only
 * the identities those flows use AND this lane is allowed to re-arm. The
 * subject-selection alias is re-armed only by the lane that holds
 * subjects:learner.alpha; every other lane would otherwise "repair" the
 * selection another shard's billing flow is toggling.
 */
export function preflightAliasesForFlows(flowNames) {
  const { exclusive } = leaseDomainsForFlows(flowNames);
  const aliases = ["parent.primary", "learner.alpha", "learner.beta", "learner.setup_incomplete"];
  if (exclusive.includes("subjects:learner.alpha")) aliases.push("billing.pro_upgrade_subject");
  // Same rule for the entry-check lease: only the lane that holds it may
  // re-arm learner.alpha's music entry check (a completed check hides the
  // offer forever, an abandoned open one resumes instead of offering).
  if (exclusive.includes("learner.alpha.entry_check")) aliases.push("learner.alpha.entry_check");
  // The curriculum lane proves the drafts its flows adopted — one per flow,
  // this platform's (MAESTRO_CURRICULUM_{DIRTY,PUBLISH,HANDOFF}_VERSION_ID) —
  // are still publishable before a device spends its window on them: a
  // published draft cannot be published again, a saved one never turns dirty.
  if (exclusive.includes("teacher.curriculum.version")) aliases.push("curriculum.version_publishable");
  const names = flowNames.map(stem);
  if (names.includes("care-team-invitation-access")) aliases.push("care-team.beta.teacher-seat");
  // learner.iep_canonical: the lane preflight re-proves the chooser offers the
  // learner and the canonical draft opens — it blocks only this lane.
  if (names.includes("iep-lifecycle")) aliases.push("teacher.primary", "quiz.assigned_unsubmitted", "learner.iep_canonical");
  if (
    ["classroom-sync", "teacher-journey", "language-family-nonparent", "login-teacher"].some((name) => names.includes(name)) ||
    names.some((name) => name.startsWith("teacher-curriculum-"))
  ) {
    aliases.push("teacher.primary");
  }
  if (names.includes("classroom-sync") || names.includes("teacher-journey")) aliases.push("classroom.teacher_primary");
  return [...new Set(aliases)];
}

/**
 * A device-matrix lane's two phases (P06 review): its smoke flows that write
 * NOTHING run in the parallel main phase under reader leases only; the flows
 * that WRITE a leased domain run as the lane's gated segment, behind the
 * same exclusive gate the shard lanes use (run-maestro-flows --gate-cmd), so
 * no device lane ever writes learner alpha's progress — or reads the tenant
 * entitlements it renders from — while another lane holds them.
 * Returns { main: [flow], gated: [flow], gatedDomains: [domain] }.
 */
export function splitDeviceSegment(flowNames) {
  requireMapped(flowNames);
  const names = flowNames.map(stem);
  const gated = names.filter((f) => writesOf(f).length > 0);
  const main = names.filter((f) => !gated.includes(f));
  return {
    main,
    gated,
    gatedDomains: gated.length ? leaseDomainsForFlows(gated).exclusive : [],
  };
}

/**
 * Merge the selected flows' groups into scheduling UNITS: groups whose
 * mutation domains overlap share one unit (union-find over domains).
 * Deterministic: groups are visited in name order.
 * Returns [{ name, groups, flows, mutates:Set, reads:Set, dedicatedShard }].
 */
export function buildUnits(selectedFlowNames) {
  requireMapped(selectedFlowNames);
  const byGroup = new Map();
  for (const f of [...selectedFlowNames].map(stem).sort()) {
    const g = groupOf(f);
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(f);
  }
  let units = [];
  for (const [group, flows] of [...byGroup.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const def = JOURNEY_GROUPS[group];
    const unit = {
      name: group,
      groups: [group],
      flows: [...flows],
      mutates: new Set(def.mutates),
      reads: new Set(def.reads ?? []),
      dedicatedShard: Boolean(def.dedicatedShard),
    };
    // Merge transitively: a new group can bridge two existing units.
    const overlapping = units.filter((u) => [...unit.mutates].some((d) => u.mutates.has(d)));
    for (const u of overlapping) {
      unit.groups.push(...u.groups);
      unit.flows.push(...u.flows);
      for (const d of u.mutates) unit.mutates.add(d);
      for (const d of u.reads) unit.reads.add(d);
      unit.dedicatedShard ||= Boolean(u.dedicatedShard);
    }
    units = units.filter((u) => !overlapping.includes(u));
    unit.groups.sort();
    unit.flows.sort();
    unit.name = unit.groups[0];
    units.push(unit);
  }
  return units.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Split units into the parallel MAIN phase and the EXCLUSIVE segment: a unit
 * that writes a domain another selected unit READS must not run alongside
 * that reader, and a reader of a domain written elsewhere is (almost always)
 * too common to co-locate, so the writer is gated instead. Returns
 * { main: [unit], exclusive: [unit], exclusiveDomains: [domain] }.
 * FAIL-CLOSED: exclusive units that also read each other's writes, or that
 * write what a main unit mutates, have no safe order — planning throws.
 */
export function splitPhases(units) {
  const exclusive = units.filter((u) =>
    units.some((other) => other !== u && [...u.mutates].some((d) => other.reads.has(d))),
  );
  const main = units.filter((u) => !exclusive.includes(u));
  const exclusiveDomains = new Set();
  for (const u of exclusive) for (const d of u.mutates) if (units.some((o) => o !== u && o.reads.has(d))) exclusiveDomains.add(d);
  for (const u of exclusive) {
    for (const d of u.reads) {
      if (exclusive.some((o) => o !== u && o.mutates.has(d))) {
        throw new Error(
          `exclusive units ${u.name} and a writer of ${d} read each other's writes — no safe schedule; split the domains`,
        );
      }
    }
  }
  return { main, exclusive, exclusiveDomains: [...exclusiveDomains].sort() };
}

/**
 * Deterministic greedy packing of MAIN units into exactly `shardCount` bins
 * by `secondsOf(flow)` (sorted descending, least-loaded bin, index
 * tie-break — the same inputs always produce the same shards). Dedicated
 * units reserve a shard of their own; no other unit is packed beside them.
 * Never splits a unit. Returns [{ flows, groups, seconds, units }] (possibly with empty
 * bins when there are fewer units than bins — callers drop them).
 */
export function packUnits(units, shardCount, secondsOf) {
  if (!Number.isInteger(shardCount) || shardCount < 1) {
    throw new Error(`shardCount must be a positive integer, got ${shardCount}`);
  }
  const bins = Array.from({ length: shardCount }, () => ({ flows: [], groups: [], seconds: 0, units: [] }));
  const sized = units.map((u) => ({ u, seconds: u.flows.reduce((s, f) => s + secondsOf(f), 0) }));
  sized.sort((a, b) => b.seconds - a.seconds || a.u.name.localeCompare(b.u.name));
  const dedicated = sized.filter(({ u }) => u.dedicatedShard);
  const ordinary = sized.filter(({ u }) => !u.dedicatedShard);
  const availableStart = dedicated.length;
  if (dedicated.length > shardCount || (ordinary.length > 0 && availableStart === shardCount)) {
    throw new Error(`dedicated scheduling units require their own shard; got ${shardCount} shard(s)`);
  }
  const add = (bin, u, seconds) => {
    bin.flows.push(...u.flows);
    bin.groups.push(...u.groups);
    bin.units.push(u);
    bin.seconds += seconds;
  };
  dedicated.forEach(({ u, seconds }, index) => add(bins[index], u, seconds));
  for (const { u, seconds } of ordinary) {
    let best = availableStart;
    for (let i = availableStart + 1; i < bins.length; i++) if (bins[i].seconds < bins[best].seconds) best = i;
    add(bins[best], u, seconds);
  }
  for (const b of bins) {
    b.flows.sort();
    b.groups.sort();
  }
  return bins;
}

/**
 * Back-compat packer (tests / ad-hoc use): main units packed into at most
 * `maxShards` shards with a uniform per-flow weight unless `secondsOf` is
 * given; exclusive units are reported separately, never packed.
 */
export function packShards(selectedFlowNames, maxShards, secondsOf = () => 1) {
  if (!Number.isInteger(maxShards) || maxShards < 1) {
    throw new Error(`maxShards must be a positive integer, got ${maxShards}`);
  }
  const { main, exclusive } = splitPhases(buildUnits(selectedFlowNames));
  const count = Math.max(1, Math.min(maxShards, main.length));
  const shards = packUnits(main, count, secondsOf)
    .filter((s) => s.flows.length > 0)
    .map((s, i) => ({ id: i + 1, flows: s.flows, groups: s.groups, estimatedSeconds: s.seconds }));
  return {
    shards,
    exclusive: exclusive.length
      ? { flows: exclusive.flatMap((u) => u.flows).sort(), groups: exclusive.flatMap((u) => u.groups).sort() }
      : null,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  // Lease-scope helpers for mobile-e2e.yml's lane preflight/cleanup. Each
  // prints a comma-joined list (empty output = nothing to hold):
  //   --lease-resources-for-flows "<a.yaml b.yaml …>"         EXCLUSIVE (mutates)
  //   --shared-lease-resources-for-flows "<a.yaml b.yaml …>"  SHARED (reads)
  //   --preflight-aliases-for-flows "<a.yaml b.yaml …>"       --only aliases
  const modes = {
    "--lease-resources-for-flows": leaseResourcesForFlows,
    "--shared-lease-resources-for-flows": sharedLeaseResourcesForFlows,
    "--preflight-aliases-for-flows": preflightAliasesForFlows,
  };
  for (const [flag, fn] of Object.entries(modes)) {
    const flagIdx = process.argv.indexOf(flag);
    if (flagIdx >= 0) {
      const flows = (process.argv[flagIdx + 1] ?? "").split(/[\s,]+/).filter(Boolean);
      process.stdout.write(flows.length ? fn(flows).join(",") : "");
      process.exit(0);
    }
  }
  const declared = declarationProblems();
  if (declared.length) {
    for (const p of declared) console.error(`BAD DECLARATION: ${p}`);
    process.exit(1);
  }
  const cov = coverage();
  if (cov.unmapped.length || cov.stale.length) {
    if (cov.unmapped.length) console.error(`UNMAPPED flows: ${cov.unmapped.join(", ")}`);
    if (cov.stale.length) console.error(`STALE mappings: ${cov.stale.join(", ")}`);
    process.exit(1);
  }
  console.log("journey-group coverage OK: every flow mapped, no stale mappings");
}
