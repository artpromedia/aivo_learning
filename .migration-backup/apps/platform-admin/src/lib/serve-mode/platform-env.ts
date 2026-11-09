import { resolveEnvironmentIdentity } from "./parse";

/** Environment IDs for the shell chip — compared for tone; the DISPLAY string is translated. */
export type PlatformEnv = "production" | "staging" | "sandbox" | "development" | "fixtures";

function classify(raw: string | null | undefined): PlatformEnv | null {
  const v = raw?.trim().toLowerCase();
  if (!v) return null;
  if (/prod(uction)?$|^prod|^prd$|^live$/.test(v) && !/pre-?prod/.test(v)) return "production";
  if (/stag|pre-?prod|uat/.test(v)) return "staging";
  if (/sandbox|demo/.test(v)) return "sandbox";
  if (/dev|local|test/.test(v)) return "development";
  return null;
}

/**
 * The environment the shell chip names, from configuration that already
 * exists: the fixture switch (dev builds only), the deployment's
 * PLATFORM_ENV_LABEL, then the shared runtime identity (AIVO_ENV / ENV /
 * DEPLOY_ENV / SENTRY_ENVIRONMENT / service namespace / NODE_ENV). A
 * production build that identifies nothing is labelled Production — the
 * loudest, most careful reading.
 */
export function resolvePlatformEnv(env: Record<string, string | undefined>): PlatformEnv {
  if (env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true" && env.NODE_ENV !== "production") return "fixtures";
  return classify(env.PLATFORM_ENV_LABEL) ?? classify(resolveEnvironmentIdentity(env).name) ?? "production";
}
