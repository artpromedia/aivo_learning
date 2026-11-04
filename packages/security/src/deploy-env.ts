/**
 * Deployment-environment resolution and the production test-mode refusal
 * (SEC-3, red team 4 November 2026).
 *
 * Two rules every service and the web app share:
 *
 *   1. An UNSET `AIVO_DEPLOY_ENV` is production when `NODE_ENV=production`.
 *      Only the explicit values development / test / staging / preview mark a
 *      process as non-production; any other explicit value ("prod", "live",
 *      a typo) is production. Before this, the web fixture gate treated an
 *      unset value as "not production", so a production pod that lost its
 *      configmap opened the fixture routes.
 *   2. A production process refuses to boot while any `*_TEST_MODE` variable
 *      is set to a truthy value. The fixture routes each also refuse at
 *      request time; the boot refusal makes a mis-set flag fail the rollout
 *      instead of sitting dormant.
 *
 * Pure functions over an env map: no I/O, safe to import from the Next.js
 * instrumentation hook and from every Fastify service's boot path.
 */

export type DeployEnv = "production" | "staging" | "preview" | "development" | "test";

/** The only explicit AIVO_DEPLOY_ENV values that mean "not production". */
export const NON_PRODUCTION_DEPLOY_ENVS: ReadonlySet<string> = new Set([
  "development",
  "test",
  "staging",
  "preview",
]);

export type EnvMap = Record<string, string | undefined>;

/**
 * Resolve the deployment environment.
 *
 * - `AIVO_DEPLOY_ENV` set: its value when it is one of the explicit
 *   non-production values, otherwise "production".
 * - `AIVO_DEPLOY_ENV` unset or empty: "production" when NODE_ENV is
 *   production; "staging" / "test" when NODE_ENV says so; otherwise
 *   "development" (a local process with no deployment marker).
 */
export function resolveDeployEnv(env: EnvMap = process.env, nodeEnv: string | undefined = env.NODE_ENV): DeployEnv {
  const explicit = (env.AIVO_DEPLOY_ENV ?? "").trim().toLowerCase();
  if (explicit) {
    return NON_PRODUCTION_DEPLOY_ENVS.has(explicit) ? (explicit as DeployEnv) : "production";
  }
  const node = (nodeEnv ?? "").trim().toLowerCase();
  if (node === "production") return "production";
  if (node === "staging") return "staging";
  if (node === "test") return "test";
  return "development";
}

export function isProductionDeploy(env: EnvMap = process.env, nodeEnv: string | undefined = env.NODE_ENV): boolean {
  return resolveDeployEnv(env, nodeEnv) === "production";
}

const TEST_MODE_NAME = /_TEST_MODE$/;
const TRUTHY = new Set(["1", "true", "yes", "on"]);

/** Names of every `*_TEST_MODE` variable whose value is truthy. Values are never returned. */
export function enabledTestModeFlags(env: EnvMap = process.env): string[] {
  return Object.keys(env)
    .filter((name) => TEST_MODE_NAME.test(name))
    .filter((name) => TRUTHY.has(String(env[name] ?? "").trim().toLowerCase()))
    .sort();
}

/**
 * One problem line per enabled test-mode flag when the process is a
 * production deployment; empty otherwise (staging and local stacks run the
 * fixture routes on purpose).
 */
export function testModeProblems(env: EnvMap = process.env, nodeEnv: string | undefined = env.NODE_ENV): string[] {
  if (!isProductionDeploy(env, nodeEnv)) return [];
  return enabledTestModeFlags(env).map(
    (name) => `${name} is enabled — test-mode flags are forbidden in production (set it to "0" or remove it)`,
  );
}

export class TestModeInProductionError extends Error {
  readonly flags: string[];
  constructor(flags: string[], problems: string[]) {
    super(`boot refused: ${problems.join("; ")}`);
    this.name = "TestModeInProductionError";
    this.flags = flags;
  }
}

/** Throws TestModeInProductionError when a production process has a truthy `*_TEST_MODE`. */
export function assertNoTestModeInProduction(
  env: EnvMap = process.env,
  nodeEnv: string | undefined = env.NODE_ENV,
): void {
  const problems = testModeProblems(env, nodeEnv);
  if (problems.length > 0) {
    throw new TestModeInProductionError(enabledTestModeFlags(env), problems);
  }
}
