/**
 * Typed boot-time environment validation.
 *
 * Services must fail fast at boot when a required dependency is missing or
 * malformed, rather than silently degrading (e.g. integration-svc previously
 * fell back to a null DB / in-memory queue / mock roster writer when its config
 * was absent — a misconfigured production would accept work and drop it). This
 * module provides a small, dependency-free schema DSL so every service can
 * declare exactly what it needs and refuse to boot otherwise.
 *
 * Development stays permissive: `requiredIn: "production"` checks only bind when
 * NODE_ENV is production/staging, so local dev and tests are unaffected.
 */

export type EnvKind = "postgres_url" | "redis_url" | "url" | "https_url" | "secret" | "string" | "origin_list";

export interface EnvRule {
  /** The env var name. */
  name: string;
  /** The value's shape. */
  kind: EnvKind;
  /**
   * When this rule is enforced:
   *  - "always": required in every environment.
   *  - "production": required only when NODE_ENV is production/staging.
   *  - "optional": validated for shape if present, never required.
   */
  requiredIn?: "always" | "production" | "optional";
  /** Minimum length for secrets. Default 16. */
  minSecretLength?: number;
}

export interface AssertBootEnvOptions {
  /** The service name, for error messages. */
  service: string;
  /** Environment map (defaults to process.env). */
  env?: NodeJS.ProcessEnv;
  /** NODE_ENV override (defaults to env.NODE_ENV). */
  nodeEnv?: string;
}

function isProdLike(env: string | undefined): boolean {
  return env === "production" || env === "staging";
}

function validateShape(rule: EnvRule, value: string): string | null {
  const v = value.trim();
  if (v === "") return "is empty";
  switch (rule.kind) {
    case "postgres_url":
      if (!/^postgres(ql)?:\/\//i.test(v)) return "must be a postgres:// URL";
      return null;
    case "redis_url":
      if (!/^rediss?:\/\//i.test(v)) return "must be a redis:// or rediss:// URL";
      return null;
    case "url":
      try {
        new URL(v);
        return null;
      } catch {
        return "must be a valid URL";
      }
    case "https_url":
      try {
        const u = new URL(v);
        if (u.protocol !== "https:") return "must be an https:// URL";
        return null;
      } catch {
        return "must be a valid https:// URL";
      }
    case "secret": {
      const min = rule.minSecretLength ?? 16;
      if (v.length < min) return `must be at least ${min} characters`;
      if (/^(changeme|dev-|test-|placeholder|secret|password)/i.test(v)) {
        return "looks like a placeholder/dev secret";
      }
      return null;
    }
    case "origin_list": {
      const parts = v.split(",").map((s) => s.trim()).filter(Boolean);
      if (parts.length === 0) return "must list at least one origin";
      for (const p of parts) {
        try {
          new URL(p);
        } catch {
          return `contains an invalid origin '${p}'`;
        }
      }
      return null;
    }
    case "string":
    default:
      return null;
  }
}

/**
 * Validate every rule against the environment. Throws an Error listing ALL
 * problems (not just the first) when any required value is missing or any
 * present value is malformed.
 */
export function assertBootEnv(rules: EnvRule[], opts: AssertBootEnvOptions): void {
  const env = opts.env ?? process.env;
  const nodeEnv = opts.nodeEnv ?? env.NODE_ENV;
  const prod = isProdLike(nodeEnv);
  const problems: string[] = [];

  for (const rule of rules) {
    const required =
      rule.requiredIn === "always" || (rule.requiredIn === "production" && prod) || rule.requiredIn === undefined;
    const raw = env[rule.name];
    const present = raw != null && String(raw).trim() !== "";

    if (!present) {
      if (required && rule.requiredIn !== "optional") {
        problems.push(`${rule.name} is required but missing`);
      }
      continue;
    }
    const shapeError = validateShape(rule, String(raw));
    if (shapeError) problems.push(`${rule.name} ${shapeError}`);
  }

  if (problems.length > 0) {
    throw new Error(
      `[${opts.service}] boot environment validation failed (NODE_ENV=${nodeEnv ?? "unset"}):\n  - ${problems.join(
        "\n  - ",
      )}`,
    );
  }
}
