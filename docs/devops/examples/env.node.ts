/**
 * Reference: shared typed env contract for AIVO Node services (Fastify/Next BFF).
 *
 * Copy into a service as `src/env.ts`, import it FIRST in the entrypoint (before
 * any DB/Stripe/etc. client is constructed), and read config only via `env`.
 * Boot fails fast with a single, value-free error listing what is missing.
 *
 * Requires `zod` (already a transitive dep in this repo). No secret value is ever
 * logged — only the variable NAME and the reason.
 */
import { z } from "zod";

const isProd = process.env.NODE_ENV === "production";
const isStaging = process.env.NODE_ENV === "staging";
const deployed = isProd || isStaging;

/** A secret that MUST be a strong, non-default value in any deployed env. */
const strongSecret = (min = 32) =>
  z
    .string()
    .min(deployed ? min : 1)
    .refine(
      (v) => !deployed || !/dev|change-?me|placeholder|test-secret|do-not-ship/i.test(v),
      "looks like a development/default secret — set a real value in staging/production",
    );

export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default(isProd ? "info" : "debug"),

  // Persistence — required in deployed envs, optional locally (PGlite fallback).
  DATABASE_URL: deployed ? z.string().url() : z.string().url().optional(),

  // Service-to-service auth — shared across the mesh.
  INTERNAL_SERVICE_TOKEN: strongSecret(16),

  // CORS — must be an explicit https allowlist in deployed envs.
  CORS_ORIGINS: deployed
    ? z.string().min(1, "set the per-environment https origin allowlist")
    : z.string().optional(),
});

/** Example service-specific extension (identity-svc). */
export const identityEnvSchema = baseEnvSchema.extend({
  AUTH_SECRET: strongSecret(32),
  COOKIE_SECRET: strongSecret(32),
  JWT_PUBLIC_KEY: z.string().min(1),
  JWT_PRIVATE_KEY: deployed ? z.string().min(1) : z.string().optional(),
  OIDC_ISSUER: z.string().url(),
  WEBAUTHN_RP_ID: deployed ? z.string().min(1) : z.string().optional(),
  WEBAUTHN_ORIGINS: deployed ? z.string().min(1) : z.string().optional(),
});

/** Example service-specific extension (billing-svc) — enforces Stripe mode/env. */
export const billingEnvSchema = baseEnvSchema
  .extend({
    STRIPE_SECRET_KEY: z.string().regex(/^sk_(test|live)_/),
    STRIPE_WEBHOOK_SECRET: z.string().regex(/^whsec_/),
    STRIPE_PUBLISHABLE_KEY: z.string().regex(/^pk_(test|live)_/),
  })
  .superRefine((v, ctx) => {
    const live = v.STRIPE_SECRET_KEY.startsWith("sk_live_");
    if (isProd && !live)
      ctx.addIssue({ code: "custom", path: ["STRIPE_SECRET_KEY"], message: "production requires a LIVE Stripe key (sk_live_…)" });
    if (isStaging && live)
      ctx.addIssue({ code: "custom", path: ["STRIPE_SECRET_KEY"], message: "staging must use a TEST Stripe key (sk_test_…), never live" });
  });

export function loadEnv<T extends z.ZodTypeAny>(schema: T): z.infer<T> {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`);
    // Value-free: we print names + reasons, never the offending value.
    console.error(`\n[env] invalid configuration for NODE_ENV=${process.env.NODE_ENV}:\n${lines.join("\n")}\n`);
    process.exit(1);
  }
  return parsed.data;
}

// Usage in a service entrypoint:
//   import { loadEnv, identityEnvSchema } from "./env";
//   export const env = loadEnv(identityEnvSchema);
