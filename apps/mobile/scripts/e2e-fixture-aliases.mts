#!/usr/bin/env node --experimental-strip-types
/**
 * Suite → selected fixture aliases (mobile E2E delta, gaps C/D).
 *
 * The convergence gate must block on EXACTLY the aliases the SELECTED flows
 * read — run #111's lesson: a dead fixture no selected flow touches is
 * reported, never fatal. This module derives that selection from the same
 * two sources of truth the rest of the lane already uses, so it cannot
 * drift from either:
 *
 *   1. the flow YAML itself (maestro-fixture-manifest.mjs → required
 *      MAESTRO_* env names for the suite/platforms), and
 *   2. the alias↔env bridge (e2e/fixtures/schema.ts ALIAS_ENV_BRIDGE),
 *
 * plus a small structural closure (an alias's converge contract can depend
 * on aliases no env name mentions — a quiz needs its learner and the
 * teacher that authors it).
 *
 * CLI (workflow use):
 *   node --experimental-strip-types scripts/e2e-fixture-aliases.mts \
 *     --suite auth,deeplink --platforms "android ios"
 * prints the comma-joined alias list for the controller's --only flag.
 */
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { readFileSync } from "node:fs";
// eslint-disable-next-line import/no-relative-packages -- repo-root contract module
import { ALIAS_ENV_BRIDGE, FIXTURE_ALIASES, type FixtureAlias } from "../../../e2e/fixtures/schema.ts";
import { parseYamlSubset } from "../../../scripts/ops/staging-fixture-controller-core.mts";
import { manifest } from "./maestro-fixture-manifest.mjs";

/** Aliases an alias structurally depends on (converge-contract closure). */
const DEPS: Partial<Record<FixtureAlias, readonly FixtureAlias[]>> = {
  // Any signed-in learner can open the lesson shell, whose prepare gate
  // refuses missing_brain — run 239 proved fixture learners ship without
  // brain_states rows unless brain.approved converges alongside them — and
  // refuses baseline_required without the canonical learner_profiles row
  // (run 33412259339: the warm-up gate instead of Step 1).
  "learner.alpha": ["parent.primary", "brain.approved", "baseline.completed"],
  "learner.beta": ["parent.primary", "lesson_run.beta_not_started", "brain.approved", "baseline.completed"],
  "learner.setup_incomplete": ["parent.primary"],
  "learner.collaboration": ["parent.primary"],
  "learner.pin": ["learner.alpha"],
  "learner.foreign": ["parent.primary"],
  "quiz.assigned_unsubmitted": ["learner.alpha", "teacher.primary"],
  "classroom.teacher_primary": ["learner.alpha", "teacher.primary"],
  // The fixture draft is uploaded and read AS the fixture teacher.
  "curriculum.version_publishable": ["teacher.primary"],
  "homework.ready": ["learner.alpha"],
  "lesson_run.beta_not_started": ["learner.beta"],
  "brain.approved": ["learner.alpha", "learner.beta"],
  "baseline.completed": ["learner.alpha", "learner.beta"],
  "invite.collaboration_existing_account": ["learner.collaboration"],
  // The caregiver grant targets learner.alpha (final delta gap B).
  "caregiver.primary": ["learner.alpha"],
  "caregiver.restricted": ["caregiver.primary", "learner.alpha"],
  // The therapist caseload link targets learner.alpha AND is seat-gated by
  // its plan — selecting the therapist pulls the Pro entitlement in so the
  // controller converges the plan before the learner-team invitation.
  "therapist.primary": ["learner.alpha", "billing.pro_upgrade_subject"],
  "billing.pro_upgrade_subject": ["learner.alpha"],
  // The lesson tutor content gate (selected because a lesson flow reads
  // MAESTRO_LESSON_TUTOR_SLUG) reads learner.alpha's level and needs the Pro
  // entitlement that unlocks the tutor converged first.
  "lesson_tutor.content_qualified": ["billing.pro_upgrade_subject", "learner.alpha"],
  // The completed session is written for learner.alpha — without the learner
  // resolved the alias verifies "blocked: parent.primary session or
  // learner.alpha unresolved" (controller-core session.completed_alpha).
  "session.completed_alpha": ["learner.alpha"],
  "learner.alpha.entry_check": ["learner.alpha"],
};

/**
 * The dependsOn edges required-state.yaml DECLARES on each alias
 * (`aliases.<name>.dependsOn`), parsed from the same contract the controller
 * enforces — an alias selected without a declared dependency converges
 * "blocked: <dep> must verify before <alias>" exactly as the lane did for
 * notification.destination_rows (run 39059817414 attempt 2: the lane chose
 * the notifications alias without session.completed_alpha). Keeping the
 * declared edges IN the closure means a new dependsOn in the contract can
 * never starve a lane's --only set again.
 */
function declaredDependsOn(): Partial<Record<FixtureAlias, readonly FixtureAlias[]>> {
  const text = readFileSync(
    fileURLToPath(new URL("../../../e2e/fixtures/required-state.yaml", import.meta.url)),
    "utf8",
  );
  const aliases = (parseYamlSubset(text).aliases ?? {}) as Record<string, unknown>;
  const out: Partial<Record<FixtureAlias, readonly FixtureAlias[]>> = {};
  for (const [name, spec] of Object.entries(aliases)) {
    const deps = (spec as Record<string, unknown>).dependsOn;
    if (Array.isArray(deps)) {
      out[name as FixtureAlias] = deps.filter(
        (d): d is FixtureAlias => typeof d === "string" && (FIXTURE_ALIASES as readonly string[]).includes(d),
      );
    }
  }
  return out;
}

const DECLARED_DEPS = declaredDependsOn();

/** Env name → aliases whose bridge carries it (inverted ALIAS_ENV_BRIDGE). */
const ALIAS_BY_ENV = new Map<string, FixtureAlias[]>();
for (const alias of FIXTURE_ALIASES) {
  for (const bridge of ALIAS_ENV_BRIDGE[alias] ?? []) {
    const list = ALIAS_BY_ENV.get(bridge.env) ?? [];
    list.push(alias);
    ALIAS_BY_ENV.set(bridge.env, list);
  }
}

/** The single-PIN secret replaces the per-digit ones (gap F); the flows'
 *  ${MAESTRO_LEARNER_PIN_D*} placeholders still bridge to learner.pin. */
const PIN_ENVS = new Set([
  "MAESTRO_LEARNER_PIN",
  "MAESTRO_LEARNER_PIN_D1",
  "MAESTRO_LEARNER_PIN_D2",
  "MAESTRO_LEARNER_PIN_D3",
  "MAESTRO_LEARNER_PIN_D4",
]);

export function selectedAliases({
  suite,
  platforms,
  flowsByPlatform,
}: {
  suite: string;
  platforms: readonly string[];
  flowsByPlatform?: Readonly<Record<string, readonly string[]>>;
}): FixtureAlias[] {
  const required = new Set<string>();
  for (const platform of platforms) {
    const selectedManifest = manifest({ suite, platform, flowNames: flowsByPlatform?.[platform] });
    for (const name of selectedManifest.required as string[]) required.add(name);
  }

  const selected = new Set<FixtureAlias>();
  // The parent session is the controller's anchor for every other alias.
  selected.add("parent.primary");
  for (const env of required) {
    if (PIN_ENVS.has(env)) selected.add("learner.pin");
    for (const alias of ALIAS_BY_ENV.get(env) ?? []) selected.add(alias);
  }
  // billing.catalog has no env bridge (plan identity is asserted by id in
  // the flows); only the full suite exercises the plan surfaces.
  if (suite === "full") selected.add("billing.catalog");

  // Transitive structural closure — the hand-maintained edges above PLUS the
  // dependsOn edges the contract declares, so --only can never starve a
  // selected alias of a dependency the controller will require.
  let grew = true;
  while (grew) {
    grew = false;
    for (const alias of [...selected]) {
      for (const dep of [...(DEPS[alias] ?? []), ...(DECLARED_DEPS[alias] ?? [])]) {
        if (!selected.has(dep)) {
          selected.add(dep);
          grew = true;
        }
      }
    }
  }
  // Deterministic contract order.
  return FIXTURE_ALIASES.filter((a) => selected.has(a));
}

const runDirectly = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (runDirectly) {
  const arg = (name: string): string | undefined => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const suite = arg("suite") ?? "full";
  const platforms = (arg("platforms") ?? "android ios").split(/[\s,]+/).filter(Boolean);
  const flowsByPlatform = {
    android: (arg("android-flows") ?? "").split(/\s+/).filter(Boolean),
    ios: (arg("ios-flows") ?? "").split(/\s+/).filter(Boolean),
  };
  const hasFlowSelection = flowsByPlatform.android.length > 0 || flowsByPlatform.ios.length > 0;
  console.log(selectedAliases({ suite, platforms, ...(hasFlowSelection ? { flowsByPlatform } : {}) }).join(","));
}
