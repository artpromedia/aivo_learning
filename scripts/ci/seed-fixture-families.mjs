#!/usr/bin/env node
/**
 * Converge the separate fixture families of a Mobile E2E run
 * (mobile-e2e.yml, job `seed-preflight`).
 *
 * The seed job converges the family every lane used to share with inline
 * steps, as before. When the plan puts some lanes on families of their own
 * (scripts/ci/fixture-family.mjs), this script converges all separate families
 * concurrently (each family lives in its own tenant, directory, and lease key
 * space):
 *
 *   1. resolve every family's accounts upfront and mask them before any child
 *      process starts,
 *   2. select the fixture aliases the family's lanes read (the same
 *      flow-derived selection the shared converge uses),
 *   3. run the controller's `converge` AS the family: it registers and seeds
 *      the accounts, creates the learners, leases fresh invitations, and
 *      writes the family's manifest,
 *   4. run the semantic health check against the state that manifest
 *      resolved, so a family that cannot serve its lanes fails here and not
 *      on a device twenty minutes later.
 *
 * Each family's manifest and audit log land alone in
 * $RUNNER_TEMP/fixture-family-<name>/, which the workflow uploads as
 * journey-fixture-manifest-<name>-<run>-<attempt>: the same file names as
 * the shared family's artifact, so a lane job differs only in which artifact
 * it downloads.
 *
 * Credentials never reach GITHUB_ENV, argv or a log line. Each child process
 * is handed its own environment in memory, and the values are masked before
 * the first child starts.
 *
 * Usage:
 *   node scripts/ci/seed-fixture-families.mjs converge
 *   node scripts/ci/seed-fixture-families.mjs cleanup     (best effort, after a failed or cancelled converge)
 *
 * Env (from the plan and the secret store):
 *   IOS_FAMILY, ANDROID_DEVICE_FAMILY, IOS_DEVICE_FAMILY   a family name or `shared`
 *   IOS_SELECTED_FLOWS, ANDROID_DEVICES, IOS_DEVICES       what those lanes run
 *   SUITE, RELEASE_SHA, FIXTURE_BASE, FIXTURE_AUTH_TOKEN, MAESTRO_LEARNER_PIN,
 *   MAESTRO_CARE_TEAM_INVITE_EMAIL, EXPO_PUBLIC_API_URL, MAESTRO_CLERK_EMAIL,
 *   the parent secrets fixture-family.mjs reads, RUNNER_TEMP, GITHUB_RUN_ID,
 *   GITHUB_RUN_ATTEMPT.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { FAMILIES, controllerEnv, resolveFamily } from "./fixture-family.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Union of the flows a device matrix runs, in first-seen order. */
export function deviceFlows(json) {
  let lanes;
  try {
    lanes = JSON.parse(json ?? "");
  } catch {
    throw new Error("a device matrix is not JSON");
  }
  if (!Array.isArray(lanes) || lanes.length === 0) throw new Error("a device matrix is empty");
  const flows = [];
  for (const lane of lanes) {
    for (const flow of String(lane?.flows ?? "").split(/\s+/).filter(Boolean)) if (!flows.includes(flow)) flows.push(flow);
  }
  if (flows.length === 0) throw new Error("a device matrix lists no flow");
  return flows.join(" ");
}

/**
 * The separate families this run uses and what each one's lanes run.
 * @returns {{family: string, platform: "android" | "ios", flows: string}[]}
 */
export function familiesOfRun(env) {
  const slots = [
    { name: "IOS_FAMILY", expect: "ios", platform: "ios", flows: () => (env.IOS_SELECTED_FLOWS ?? "").trim() },
    { name: "ANDROID_DEVICE_FAMILY", expect: "android-dev", platform: "android", flows: () => deviceFlows(env.ANDROID_DEVICES) },
    { name: "IOS_DEVICE_FAMILY", expect: "ios-dev", platform: "ios", flows: () => deviceFlows(env.IOS_DEVICES) },
  ];
  const out = [];
  for (const slot of slots) {
    const value = (env[slot.name] ?? "").trim();
    if (value === "shared") continue;
    // Each slot has exactly one family it may name: a lane job reads the same
    // plan output, and the two must never disagree about who signs in.
    if (value !== slot.expect) throw new Error(`${slot.name} must be shared or ${slot.expect}, got "${value}"`);
    if (!FAMILIES[value]) throw new Error(`${slot.name} names an unknown family "${value}"`);
    const flows = slot.flows();
    if (!flows) throw new Error(`the ${value} family has no flows to seed for`);
    out.push({ family: value, platform: slot.platform, flows });
  }
  return out;
}

/** KEY=VALUE lines of the controller's 0600 secrets file (leased invite tokens). */
export function parseLeasedSecrets(text) {
  const out = {};
  for (const line of text.split("\n")) {
    const at = line.indexOf("=");
    if (at <= 0) continue;
    const key = line.slice(0, at);
    const value = line.slice(at + 1);
    if (/^[A-Z][A-Z0-9_]*$/.test(key) && value) out[key] = value;
  }
  return out;
}

/** The manifest's non-secret env bridge, re-filtered exactly as the shared adoption step filters it. */
export function resolvedEnvOf(manifest) {
  const out = {};
  for (const [key, value] of Object.entries(manifest?.resolvedEnv ?? {})) {
    if (!/^MAESTRO_[A-Z0-9_]+$/.test(key)) continue;
    if (/TOKEN|PASSWORD|PIN|SECRET|OTP|EMAIL/.test(key)) continue;
    if (typeof value !== "string" || !value || /[\r\n]/.test(value)) continue;
    out[key] = value;
  }
  return out;
}

const NODE_TS = ["--experimental-strip-types"];

/**
 * The environment a child starts from: this step's own, minus every fixture
 * identity and the fixture token. A child then receives exactly the family
 * it acts as; nothing of the shared family (or of an operator override meant
 * for it) can leak into a family's converge.
 */
export function childBase(env) {
  const out = {};
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) continue;
    if (/^(MAESTRO_|E2E_STAGING_|FIXTURE_)/.test(name)) continue;
    out[name] = value;
  }
  return out;
}

/**
 * Seed one family. `run(label, args, {env, cwd})` runs node and returns
 * {status, stdout}; it is injected so the sequence is testable.
 */
export function seedFamily({ family, platform, flows }, { env, run, log, tempDir }) {
  const resolved = resolveFamily(family, env);
  if (!resolved.ok) throw new Error(resolved.error);
  for (const account of Object.values(resolved.accounts)) {
    log(`::add-mask::${account.email}`);
    log(`::add-mask::${account.password}`);
  }
  for (const [role, account] of Object.entries(resolved.accounts)) {
    log(`Fixture family ${family}: ${role.toLowerCase()} resolved from ${account.source} (value not logged).`);
  }

  const dir = path.join(tempDir, `fixture-family-${family}`);
  mkdirSync(dir, { recursive: true });
  const manifestPath = path.join(dir, "journey-fixture-manifest.json");
  const secretsPath = path.join(tempDir, `fixture-family-${family}-secrets.env`);
  const base = childBase(env);

  const flowArgs = platform === "android" ? ["--platforms", " android", "--android-flows", flows, "--ios-flows", ""] : ["--platforms", " ios", "--android-flows", "", "--ios-flows", flows];
  const aliases = run("select aliases", [...NODE_TS, "scripts/e2e-fixture-aliases.mts", "--suite", env.SUITE ?? "", ...flowArgs], {
    env: base,
    cwd: path.join(ROOT, "apps/mobile"),
  });
  const only = aliases.status === 0 ? aliases.stdout.trim().split("\n").pop().trim() : "";
  if (!only) throw new Error(`the fixture aliases of the ${family} family could not be selected`);
  log(`Fixture family ${family}: selected aliases ${only}`);

  const required = run("list required fixtures", ["apps/mobile/scripts/maestro-fixture-manifest.mjs", "--suite", env.SUITE ?? "", "--platform", platform, "--flows", flows, "--json"], { env: base, cwd: ROOT });
  let requiredFixtures = "";
  try {
    requiredFixtures = JSON.parse(required.stdout).required.join(" ");
  } catch {
    throw new Error(`the fixtures the ${family} family's flows read could not be listed`);
  }

  // No collaboration pair is passed: the controller derives this family's
  // recipient from this family's parent, so it can never be the account
  // another family's invitation is addressed to.
  const asFamily = {
    ...base,
    ...controllerEnv(family, resolved.accounts),
    MAESTRO_LEARNER_PIN: env.MAESTRO_LEARNER_PIN ?? "",
    MAESTRO_CARE_TEAM_INVITE_EMAIL: env.MAESTRO_CARE_TEAM_INVITE_EMAIL ?? "",
  };
  const converge = run(
    "converge",
    [
      ...NODE_TS, "scripts/ops/staging-fixture-controller.mts", "converge",
      "--base", env.FIXTURE_BASE ?? "",
      "--namespace", `mobile-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}`,
      "--platform", "shared",
      "--only", only,
      "--release-sha", env.RELEASE_SHA ?? "",
      "--lease-wait-seconds", "1800",
      "--manifest-out", manifestPath,
      "--audit-log", path.join(dir, "journey-fixture-audit.jsonl"),
      "--secrets-out", secretsPath,
    ],
    { env: { ...asFamily, FIXTURE_AUTH_TOKEN: env.FIXTURE_AUTH_TOKEN ?? "" }, cwd: ROOT, inherit: true },
  );
  if (converge.status !== 0) throw new Error(`the ${family} family did not converge (controller exit ${converge.status})`);
  if (!existsSync(manifestPath)) throw new Error(`the ${family} family's converge wrote no manifest`);

  const leased = existsSync(secretsPath) ? parseLeasedSecrets(readFileSync(secretsPath, "utf8")) : {};
  for (const value of Object.values(leased)) log(`::add-mask::${value}`);
  const health = run("health", ["scripts/e2e/staging-fixture-health.mjs"], {
    env: {
      ...asFamily,
      ...resolvedEnvOf(JSON.parse(readFileSync(manifestPath, "utf8"))),
      ...leased,
      REQUIRED_FIXTURES: requiredFixtures,
      EXPO_PUBLIC_API_URL: env.EXPO_PUBLIC_API_URL ?? "",
      MAESTRO_CLERK_EMAIL: env.MAESTRO_CLERK_EMAIL ?? "",
      MAESTRO_CLERK_OTP: "424242",
    },
    cwd: ROOT,
    inherit: true,
  });
  if (health.status !== 0) throw new Error(`the ${family} family failed the semantic health check (exit ${health.status})`);
  log(`Fixture family ${family}: converged and healthy for ${flows.split(" ").length} flow(s) on ${platform}.`);
}

/** Best-effort release of whatever a failed or cancelled converge left leased. Never throws. */
export function cleanupFamily({ family, platform, flows }, { env, run, log }) {
  try {
    const resolved = resolveFamily(family, env);
    if (!resolved.ok) return log(`::notice title=Fixture family lease release best-effort::the ${family} family was never resolved; nothing to release.`);
    for (const account of Object.values(resolved.accounts)) {
      log(`::add-mask::${account.email}`);
      log(`::add-mask::${account.password}`);
    }
    const base = childBase(env);
    const flowArgs = platform === "android" ? ["--platforms", " android", "--android-flows", flows, "--ios-flows", ""] : ["--platforms", " ios", "--android-flows", "", "--ios-flows", flows];
    const aliases = run("select aliases", [...NODE_TS, "scripts/e2e-fixture-aliases.mts", "--suite", env.SUITE ?? "", ...flowArgs], { env: base, cwd: path.join(ROOT, "apps/mobile") });
    const only = aliases.status === 0 ? aliases.stdout.trim().split("\n").pop().trim() : "";
    if (!only) return log(`::notice title=Fixture family lease release best-effort::could not recompute the ${family} family's aliases.`);
    const out = run(
      "cleanup",
      [
        ...NODE_TS, "scripts/ops/staging-fixture-controller.mts", "cleanup",
        "--base", env.FIXTURE_BASE ?? "",
        "--namespace", `mobile-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}`,
        "--platform", "shared",
        "--only", only,
        "--release-sha", env.RELEASE_SHA ?? "",
        "--audit-log", path.join(env.RUNNER_TEMP ?? ".", `fixture-family-${family}-cleanup-audit.jsonl`),
      ],
      { env: { ...base, ...controllerEnv(family, resolved.accounts), FIXTURE_AUTH_TOKEN: env.FIXTURE_AUTH_TOKEN ?? "" }, cwd: ROOT, inherit: true },
    );
    if (out.status !== 0) log(`::notice title=Fixture family lease release best-effort::the ${family} family's cleanup did not complete cleanly; the original failure is preserved.`);
  } catch (error) {
    log(`::notice title=Fixture family lease release best-effort::${error.message}`);
  }
}

function flushChildOutput(family, text, log) {
  if (!text) return;
  for (const line of String(text).replace(/\r\n/g, "\n").split("\n")) {
    if (!line) continue;
    if (line.startsWith("::")) log(line);
    else log(`[${family}] ${line}`);
  }
}

/**
 * Converge multiple separate families concurrently. Every family's accounts are
 * resolved and masked synchronously before the first child process starts, and
 * each family writes only to its own $RUNNER_TEMP/fixture-family-<name>/
 * directory, tenant, and FIXTURE_FAMILY lease key space.
 */
export async function seedFamiliesParallel(families, { env, run, log, tempDir }) {
  const resolvedByFamily = new Map();
  for (const item of families) {
    const resolved = resolveFamily(item.family, env);
    if (!resolved.ok) throw new Error(resolved.error);
    resolvedByFamily.set(item.family, resolved);
  }
  for (const { family } of families) {
    const resolved = resolvedByFamily.get(family);
    for (const account of Object.values(resolved.accounts)) {
      log(`::add-mask::${account.email}`);
      log(`::add-mask::${account.password}`);
    }
  }
  for (const { family } of families) {
    const resolved = resolvedByFamily.get(family);
    for (const [role, account] of Object.entries(resolved.accounts)) {
      log(`Fixture family ${family}: ${role.toLowerCase()} resolved from ${account.source} (value not logged).`);
    }
  }

  const settled = await Promise.allSettled(
    families.map(async ({ family, platform, flows }) => {
      const resolved = resolvedByFamily.get(family);
      const dir = path.join(tempDir, `fixture-family-${family}`);
      mkdirSync(dir, { recursive: true });
      const manifestPath = path.join(dir, "journey-fixture-manifest.json");
      const secretsPath = path.join(tempDir, `fixture-family-${family}-secrets.env`);
      const base = childBase(env);

      const flowArgs =
        platform === "android"
          ? ["--platforms", " android", "--android-flows", flows, "--ios-flows", ""]
          : ["--platforms", " ios", "--android-flows", "", "--ios-flows", flows];
      const aliases = await run(
        "select aliases",
        [...NODE_TS, "scripts/e2e-fixture-aliases.mts", "--suite", env.SUITE ?? "", ...flowArgs],
        { env: base, cwd: path.join(ROOT, "apps/mobile") },
      );
      const only = aliases.status === 0 ? aliases.stdout.trim().split("\n").pop().trim() : "";
      if (!only) throw new Error(`the fixture aliases of the ${family} family could not be selected`);
      log(`Fixture family ${family}: selected aliases ${only}`);

      const required = await run(
        "list required fixtures",
        ["apps/mobile/scripts/maestro-fixture-manifest.mjs", "--suite", env.SUITE ?? "", "--platform", platform, "--flows", flows, "--json"],
        { env: base, cwd: ROOT },
      );
      let requiredFixtures = "";
      try {
        requiredFixtures = JSON.parse(required.stdout).required.join(" ");
      } catch {
        throw new Error(`the fixtures the ${family} family's flows read could not be listed`);
      }

      const asFamily = {
        ...base,
        ...controllerEnv(family, resolved.accounts),
        MAESTRO_LEARNER_PIN: env.MAESTRO_LEARNER_PIN ?? "",
        MAESTRO_CARE_TEAM_INVITE_EMAIL: env.MAESTRO_CARE_TEAM_INVITE_EMAIL ?? "",
      };
      const converge = await run(
        "converge",
        [
          ...NODE_TS, "scripts/ops/staging-fixture-controller.mts", "converge",
          "--base", env.FIXTURE_BASE ?? "",
          "--namespace", `mobile-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}`,
          "--platform", "shared",
          "--only", only,
          "--release-sha", env.RELEASE_SHA ?? "",
          "--lease-wait-seconds", "1800",
          "--manifest-out", manifestPath,
          "--audit-log", path.join(dir, "journey-fixture-audit.jsonl"),
          "--secrets-out", secretsPath,
        ],
        { env: { ...asFamily, FIXTURE_AUTH_TOKEN: env.FIXTURE_AUTH_TOKEN ?? "" }, cwd: ROOT, inherit: true },
      );
      const leased = existsSync(secretsPath) ? parseLeasedSecrets(readFileSync(secretsPath, "utf8")) : {};
      for (const value of Object.values(leased)) log(`::add-mask::${value}`);
      flushChildOutput(family, converge.output, log);
      if (converge.status !== 0) throw new Error(`the ${family} family did not converge (controller exit ${converge.status})`);
      if (!existsSync(manifestPath)) throw new Error(`the ${family} family's converge wrote no manifest`);

      const health = await run("health", ["scripts/e2e/staging-fixture-health.mjs"], {
        env: {
          ...asFamily,
          ...resolvedEnvOf(JSON.parse(readFileSync(manifestPath, "utf8"))),
          ...leased,
          REQUIRED_FIXTURES: requiredFixtures,
          EXPO_PUBLIC_API_URL: env.EXPO_PUBLIC_API_URL ?? "",
          MAESTRO_CLERK_EMAIL: env.MAESTRO_CLERK_EMAIL ?? "",
          MAESTRO_CLERK_OTP: "424242",
        },
        cwd: ROOT,
        inherit: true,
      });
      flushChildOutput(family, health.output, log);
      if (health.status !== 0) throw new Error(`the ${family} family failed the semantic health check (exit ${health.status})`);
      log(`Fixture family ${family}: converged and healthy for ${flows.split(" ").length} flow(s) on ${platform}.`);
    }),
  );

  const failed = settled.find((item) => item.status === "rejected");
  if (failed) throw failed.reason;
}

/** Best-effort concurrent release of whatever a failed or cancelled converge left leased. Never throws. */
export async function cleanupFamiliesParallel(families, { env, run, log }) {
  const resolvable = [];
  for (const item of families) {
    const resolved = resolveFamily(item.family, env);
    if (!resolved.ok) {
      log(`::notice title=Fixture family lease release best-effort::the ${item.family} family was never resolved; nothing to release.`);
      continue;
    }
    resolvable.push({ ...item, resolved });
  }
  for (const { resolved } of resolvable) {
    for (const account of Object.values(resolved.accounts)) {
      log(`::add-mask::${account.email}`);
      log(`::add-mask::${account.password}`);
    }
  }
  await Promise.allSettled(
    resolvable.map(async ({ family, platform, flows, resolved }) => {
      try {
        const base = childBase(env);
        const flowArgs =
          platform === "android"
            ? ["--platforms", " android", "--android-flows", flows, "--ios-flows", ""]
            : ["--platforms", " ios", "--android-flows", "", "--ios-flows", flows];
        const aliases = await run(
          "select aliases",
          [...NODE_TS, "scripts/e2e-fixture-aliases.mts", "--suite", env.SUITE ?? "", ...flowArgs],
          { env: base, cwd: path.join(ROOT, "apps/mobile") },
        );
        const only = aliases.status === 0 ? aliases.stdout.trim().split("\n").pop().trim() : "";
        if (!only) {
          log(`::notice title=Fixture family lease release best-effort::could not recompute the ${family} family's aliases.`);
          return;
        }
        const out = await run(
          "cleanup",
          [
            ...NODE_TS, "scripts/ops/staging-fixture-controller.mts", "cleanup",
            "--base", env.FIXTURE_BASE ?? "",
            "--namespace", `mobile-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}`,
            "--platform", "shared",
            "--only", only,
            "--release-sha", env.RELEASE_SHA ?? "",
            "--audit-log", path.join(env.RUNNER_TEMP ?? ".", `fixture-family-${family}-cleanup-audit.jsonl`),
          ],
          { env: { ...base, ...controllerEnv(family, resolved.accounts), FIXTURE_AUTH_TOKEN: env.FIXTURE_AUTH_TOKEN ?? "" }, cwd: ROOT, inherit: true },
        );
        flushChildOutput(family, out.output, log);
        if (out.status !== 0) {
          log(`::notice title=Fixture family lease release best-effort::the ${family} family's cleanup did not complete cleanly; the original failure is preserved.`);
        }
      } catch (error) {
        log(`::notice title=Fixture family lease release best-effort::${error.message}`);
      }
    }),
  );
}

function runNodeAsync(label, args, { env, cwd, inherit = false }) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let combined = "";
    const child = spawn(process.execPath, args, {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      if (inherit) combined += chunk;
    });
    child.stderr.on("data", (chunk) => {
      if (inherit) combined += chunk;
      else process.stderr.write(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ status: code ?? 1, stdout, output: combined });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const verb = process.argv[2] ?? "converge";
  const env = process.env;
  const log = (line) => console.log(line);
  if (verb !== "converge" && verb !== "cleanup") {
    console.log(`::error title=Unknown verb::seed-fixture-families.mjs takes converge or cleanup, got "${verb}".`);
    process.exit(1);
  }
  let families;
  try {
    families = familiesOfRun(env);
  } catch (error) {
    if (verb === "cleanup") {
      console.log(`::notice title=Fixture family lease release best-effort::${error.message}`);
      process.exit(0);
    }
    console.log(`::error title=Fixture families unresolved::${error.message}`);
    process.exit(1);
  }
  if (families.length === 0) {
    console.log("Every lane of this run is on the shared fixture family: nothing to seed here.");
    process.exit(0);
  }
  if (verb === "cleanup") {
    if (!env.FIXTURE_AUTH_TOKEN) {
      console.log("::notice title=Fixture family lease release best-effort::FIXTURE_AUTH_TOKEN is unavailable; cleanup was skipped.");
      process.exit(0);
    }
    await cleanupFamiliesParallel(families, { env, run: runNodeAsync, log });
    process.exit(0);
  }
  for (const name of ["FIXTURE_AUTH_TOKEN", "FIXTURE_BASE", "RUNNER_TEMP", "GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT", "RELEASE_SHA", "SUITE"]) {
    if (!env[name]) {
      console.log(`::error title=Fixture families cannot be seeded::${name} is not set.`);
      process.exit(1);
    }
  }
  try {
    await seedFamiliesParallel(families, { env, run: runNodeAsync, log, tempDir: env.RUNNER_TEMP });
  } catch (error) {
    console.log(`::error title=Fixture family not ready::${error.message} (no values are logged).`);
    process.exit(1);
  }
}
