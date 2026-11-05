/**
 * The gate in front of every DEMO seed (SEC-3, red team 2026-11-04).
 *
 * Demo seeds (seed.ts, seed-demo.ts, seed-district-overview.ts,
 * seed-enterprise-qa.ts, seed-release-certification.ts) create sign-in-able
 * accounts with documented passwords and, for the step-up demo, an enrolled
 * TOTP secret. Before this gate they ran against whatever DATABASE_URL they
 * were given. The rule is an allowlist — every condition must hold:
 *
 *   1. NODE_ENV and/or AIVO_DEPLOY_ENV is EXPLICITLY "development" or "test"
 *      (both unset is refused: a deploy that forgot NODE_ENV is not local);
 *   2. neither of them names anything else;
 *   3. no deployment-environment variable (NODE_ENV, ENV, APP_ENV, …,
 *      AIVO_DEPLOY_ENV) names a production, staging, preview or live
 *      environment.
 *
 * Callers assert BEFORE touching any database handle. Reference-data seeds
 * (quests, domain items, pilots, NCES districts) are not demo seeds and are
 * not gated here.
 */
import { randomBytes } from "node:crypto";
import { DEPLOYMENT_ENV_VARS } from "./local-fixture-guard.js";

const LOCAL_ENVS = new Set(["development", "test"]);
const DEPLOYED_RE = /prod|stag|live|preview/i;

export type DemoSeedRefusal =
  | "not_explicitly_local"
  | "node_env_not_local"
  | "deploy_env_not_local"
  | "deployed_environment_marker";

export class DemoSeedRefusedError extends Error {
  constructor(
    public readonly seed: string,
    public readonly reason: DemoSeedRefusal,
    public readonly detail?: string,
  ) {
    super(
      `${seed} refused: ${reason}${detail ? ` (${detail})` : ""} — demo seeds run only with NODE_ENV or ` +
        `AIVO_DEPLOY_ENV explicitly "development" or "test"`,
    );
    this.name = "DemoSeedRefusedError";
  }
}

export function decideDemoSeed(
  env: Record<string, string | undefined> = process.env,
): { allowed: boolean; reason?: DemoSeedRefusal; detail?: string } {
  const node = (env.NODE_ENV ?? "").trim();
  const deploy = (env.AIVO_DEPLOY_ENV ?? "").trim();
  if (node && !LOCAL_ENVS.has(node)) return { allowed: false, reason: "node_env_not_local", detail: "NODE_ENV" };
  if (deploy && !LOCAL_ENVS.has(deploy)) return { allowed: false, reason: "deploy_env_not_local", detail: "AIVO_DEPLOY_ENV" };
  if (!LOCAL_ENVS.has(node) && !LOCAL_ENVS.has(deploy)) return { allowed: false, reason: "not_explicitly_local" };
  for (const name of [...DEPLOYMENT_ENV_VARS, "AIVO_DEPLOY_ENV"]) {
    const value = env[name];
    if (typeof value === "string" && DEPLOYED_RE.test(value)) {
      return { allowed: false, reason: "deployed_environment_marker", detail: name };
    }
  }
  return { allowed: true };
}

/** Throws DemoSeedRefusedError unless the environment is explicitly local. */
export function assertDemoSeedEnvironment(
  seed: string,
  env: Record<string, string | undefined> = process.env,
): void {
  const d = decideDemoSeed(env);
  if (!d.allowed) throw new DemoSeedRefusedError(seed, d.reason!, d.detail);
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** A fresh RFC 4648 base32 TOTP secret: 20 random bytes → 32 characters. */
export function generateTotpSecret(): string {
  const bytes = randomBytes(20);
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

/** A fresh demo password (mixed case, digit and symbol for the password policy). */
export function generateDemoPassword(): string {
  return `Demo-${randomBytes(12).toString("base64url")}-7a!`;
}

/** The value of `name` when set (reproducible local runs), else a generated one. */
export function demoSecret(name: string, generate: () => string, env: Record<string, string | undefined> = process.env): string {
  const v = (env[name] ?? "").trim();
  return v || generate();
}
