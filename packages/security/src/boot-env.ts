/**
 * Strict typed boot validation for AIVO services.
 *
 * Every service declares its environment contract once and calls
 * `assertBootEnv()` before binding a port. In production and staging a
 * violated contract is fatal (throw → crash-loop → the deploy fails, which
 * is the intent: a service with missing/placeholder credentials must never
 * serve traffic). In development violations log and continue.
 *
 * The checks encode the platform's non-negotiables:
 *   - no weak/default/placeholder secrets in production-like envs
 *   - required backing stores (Postgres/Redis/NATS/object storage) present
 *   - no mock/deterministic providers in production-like envs
 *   - required peer service URLs present
 *   - no `*_TEST_MODE` flag enabled in a production deployment (SEC-3:
 *     every service that calls assertBootEnv gets this refusal; see
 *     deploy-env.ts for how "production" is resolved)
 */

import { testModeProblems } from "./deploy-env.js";

export type BootEnvKind =
  | "string"
  | "url"
  | "postgres-url"
  | "redis-url"
  | "nats-url"
  | "secret"
  | "s3-bucket"
  | "boolean"
  | "integer";

export interface BootEnvVar {
  name: string;
  kind: BootEnvKind;
  /** Required in production AND staging (default true). */
  required?: boolean;
  /** Also required in development (default false). */
  requiredInDev?: boolean;
  /** Minimum length for kind "secret" (default 16). */
  minLength?: number;
  /** Extra predicate; return an error string or null. */
  validate?: (value: string) => string | null;
}

export interface BootEnvContract {
  service: string;
  vars: BootEnvVar[];
  /**
   * Env values that indicate a mock/deterministic provider and are forbidden
   * in production-like environments, e.g. { AI_PROVIDER: ["mock", "fake"] }.
   */
  forbiddenValues?: Record<string, string[]>;
}

export class BootEnvError extends Error {
  readonly problems: string[];
  constructor(service: string, problems: string[]) {
    super(
      `[${service}] boot environment validation failed:\n` +
        problems.map((p) => `  - ${p}`).join("\n")
    );
    this.name = "BootEnvError";
    this.problems = problems;
  }
}

/** Placeholder fragments that mark a secret as unconfigured, not secret. */
const PLACEHOLDER_RE =
  /(change[-_]?me|changeme|placeholder|dummy|example|sample|secret123|password|default|xxx|todo|fixme|localhost-dev|dev-token|dev-secret)/i;

const WEAK_SECRETS = new Set([
  "secret",
  "password",
  "letmein",
  "admin",
  "test",
  "aivo",
  "12345678",
  "123456789",
  "1234567890",
]);

function checkVar(v: BootEnvVar, value: string | undefined, prodLike: boolean): string | null {
  const required = prodLike ? v.required !== false : v.requiredInDev === true;
  if (value === undefined || value === "") {
    return required ? `${v.name} is required but unset` : null;
  }
  switch (v.kind) {
    case "url":
      try {
        new URL(value);
      } catch {
        return `${v.name} is not a valid URL`;
      }
      return v.validate ? v.validate(value) : null;
    case "postgres-url":
      if (!/^postgres(ql)?:\/\//.test(value)) return `${v.name} must be a postgres:// URL`;
      break;
    case "redis-url":
      if (!/^rediss?:\/\//.test(value)) return `${v.name} must be a redis:// or rediss:// URL`;
      break;
    case "nats-url":
      if (!/^(nats|tls|ws|wss):\/\//.test(value)) return `${v.name} must be a nats:// URL`;
      break;
    case "secret": {
      const min = v.minLength ?? 16;
      if (prodLike) {
        if (value.length < min) return `${v.name} is shorter than ${min} chars — weak secret`;
        if (PLACEHOLDER_RE.test(value)) {
          return `${v.name} looks like a placeholder/default value — set a real secret`;
        }
        if (WEAK_SECRETS.has(value.toLowerCase())) return `${v.name} is a known weak secret`;
      }
      break;
    }
    case "s3-bucket":
      if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(value)) {
        return `${v.name} is not a valid bucket name`;
      }
      break;
    case "boolean":
      if (!/^(0|1|true|false)$/i.test(value)) return `${v.name} must be a boolean (0/1/true/false)`;
      break;
    case "integer":
      if (!/^\d+$/.test(value)) return `${v.name} must be an integer`;
      break;
    case "string":
      break;
  }
  return v.validate ? v.validate(value) : null;
}

export interface AssertBootEnvOptions {
  env?: NodeJS.ProcessEnv;
  nodeEnv?: string | undefined;
  /** For tests: collect problems instead of throwing/logging. */
  collect?: boolean;
  log?: (message: string) => void;
}

/**
 * Validate the contract. Production/staging: throws BootEnvError on any
 * problem. Development: logs and continues. Returns the problem list.
 */
export function assertBootEnv(
  contract: BootEnvContract,
  opts: AssertBootEnvOptions = {}
): string[] {
  const env = opts.env ?? process.env;
  const nodeEnv = opts.nodeEnv ?? env.NODE_ENV;
  const prodLike = nodeEnv === "production" || nodeEnv === "staging";
  const problems: string[] = [];

  for (const v of contract.vars) {
    const problem = checkVar(v, env[v.name], prodLike);
    if (problem) problems.push(problem);
  }

  if (prodLike && contract.forbiddenValues) {
    for (const [name, banned] of Object.entries(contract.forbiddenValues)) {
      const value = env[name];
      if (value && banned.some((b) => value.toLowerCase() === b.toLowerCase())) {
        problems.push(
          `${name}="${value}" selects a mock/deterministic provider — forbidden in ${nodeEnv}`
        );
      }
    }
  }

  // Fixture/test-mode routes are staging- and local-only. In a production
  // deployment (NODE_ENV=production with AIVO_DEPLOY_ENV unset or not an
  // explicit non-production value) any truthy *_TEST_MODE refuses boot.
  problems.push(...testModeProblems(env, nodeEnv));

  if (problems.length > 0 && !opts.collect) {
    if (prodLike) throw new BootEnvError(contract.service, problems);
    const log = opts.log ?? ((m: string) => console.warn(m));
    log(new BootEnvError(contract.service, problems).message);
  }
  return problems;
}
