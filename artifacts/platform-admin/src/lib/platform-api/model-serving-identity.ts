import { readFileSync } from "node:fs";

/**
 * CC-05 — workload identity for the model-serving gateway (console proxy).
 *
 * model-serving-svc verifies audience-bound, short-lived, asymmetrically
 * signed workload assertions (Kubernetes projected service-account tokens)
 * instead of the static INTERNAL_SERVICE_TOKEN. The platform-admin
 * Deployment projects TWO tokens — one per scope the console uses
 * (infra/k8s/web/platform-admin/base/platform-admin.cc05.patch.yaml):
 *
 *   read            → AIVO_WORKLOAD_TOKEN_FILE_MODEL_SERVING_READ
 *                     audience `model-serving:read` — readiness, deployment
 *                     bindings, GET /model-program/* (server.ts reads)
 *   program.govern  → AIVO_WORKLOAD_TOKEN_FILE_MODEL_SERVING_GOVERN
 *                     audience `model-serving:program.govern` — human-proxied
 *                     governance mutations (source-card decide / revoke, …)
 *                     through the BFF route. C02: this token proves the
 *                     CONSOLE, never the human — the requesting human travels
 *                     as the signed per-request delegation the BFF mints
 *                     (lib/auth/mint.ts `mintHumanDelegation`, header
 *                     `x-aivo-human-delegation`, allowlist in
 *                     lib/platform-api/model-program-operations.ts); the
 *                     x-aivo-user / x-aivo-active-role headers remain for
 *                     diagnostics only and never authorize anything.
 *
 * Rules pinned by src/lib/__tests__/model-serving-identity.test.ts:
 *   · the file is re-read on EVERY request — the kubelet rotates projected
 *     tokens (expirationSeconds: 600) and a cached value would go stale;
 *   · the value is trimmed and NEVER logged (it is bearer material);
 *   · an unset env var, a missing / unreadable file or an empty file yields
 *     null so the caller keeps its session bearer. The gateway ignores that
 *     bearer on open reads in `static` mode (local/test only) and REJECTS a
 *     non-workload bearer in `dual` / `identity` (401 audience-foreign,
 *     audited) — an unmounted pod fails visibly instead of silently, and
 *     governance mutations need the mount in every mode
 *     (docs/aivo-model-program/PRODUCTION_AUTH_MIGRATION.md §3.3, §3.7).
 *
 * No "server-only" poison here so the vitest suite can import it; it is only
 * ever called from server code (server.ts, the BFF route).
 */
export const MODEL_SERVING_TOKEN_FILE_ENV = {
  read: "AIVO_WORKLOAD_TOKEN_FILE_MODEL_SERVING_READ",
  govern: "AIVO_WORKLOAD_TOKEN_FILE_MODEL_SERVING_GOVERN",
} as const;

export type ModelServingScope = keyof typeof MODEL_SERVING_TOKEN_FILE_ENV;

/**
 * The scope an HTTP verb needs at the gateway: reads present the `read`
 * token, every mutation the `program.govern` token. The console performs no
 * single-use operation (binding.register / promote / rollback / kill-switch
 * are release-pipeline and ops-automation scopes with their own identities).
 */
export function modelServingScopeFor(method: string): ModelServingScope {
  const m = method.toUpperCase();
  return m === "GET" || m === "HEAD" ? "read" : "govern";
}

/**
 * The projected workload token for `scope`, re-read from its file on every
 * call and trimmed; null when the env var is unset, the file is missing or
 * unreadable, or it is empty. Never logs — not the path, not the value.
 */
export function readModelServingWorkloadToken(
  scope: ModelServingScope,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const file = env[MODEL_SERVING_TOKEN_FILE_ENV[scope]];
  if (!file) return null;
  let raw: string;
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    // Missing / unreadable mount: the caller keeps its session bearer. The
    // gateway's auth_decision log records the outcome (open read in static
    // mode, audience-foreign rejection in dual/identity), so the miss is
    // visible there without this side ever printing anything.
    return null;
  }
  const token = raw.trim();
  return token.length > 0 ? token : null;
}

/**
 * `Authorization` header value for a model-serving call, or null when the
 * projected token is unavailable (the caller keeps its session bearer).
 */
export function modelServingAuthorization(
  scope: ModelServingScope,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const token = readModelServingWorkloadToken(scope, env);
  return token ? `Bearer ${token}` : null;
}
