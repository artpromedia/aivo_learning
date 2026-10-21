import { createHash } from "node:crypto";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { resolveFlags, type MarketingFlags } from "@/lib/marketing/flags";

/**
 * Release identity for verifiers (UX pack 2026-10-19, UX-0 / Q01 / Q17).
 *
 * A release check must tie what it observed to the exact build AND the flags
 * that build is running with — never infer either from page appearance.
 * `/api/release` already carried the commit; this adds the effective flag
 * picture, privacy-safe and unauthenticated like the SHA itself:
 *
 *   - marketing flags: their resolved VALUES plus where they came from
 *     (`env` = MARKETING_FLAGS parsed, `defaults` = unset, `invalid` =
 *     present but unparseable, so the defaults apply). These flags only gate
 *     what public pages already show, so the values are public by nature.
 *   - enterprise flags: a DIGEST of the effective set this pod resolved, so
 *     staging and production can be compared for drift without publishing
 *     which unreleased capabilities are on.
 */

export type MarketingFlagSource = "env" | "defaults" | "invalid";

export interface ReleaseIdentity {
  sha: string | null;
  builtAt: string | null;
  time: string;
  flags: {
    marketing: { source: MarketingFlagSource; values: MarketingFlags };
    enterprise: { digest: string; count: number };
  };
}

type Env = Record<string, string | undefined>;

export function marketingFlagSource(env: Env): MarketingFlagSource {
  const raw = env.MARKETING_FLAGS;
  if (!raw) return "defaults";
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? "env" : "invalid";
  } catch {
    return "invalid";
  }
}

/** Order-independent digest of the effective enterprise flag set. */
export function enterpriseFlagDigest(env: Env): { digest: string; count: number } {
  const flags = resolveEnterpriseFlags(env) as unknown as Record<string, boolean>;
  const entries = Object.keys(flags)
    .sort()
    .map((key) => `${key}=${flags[key] ? 1 : 0}`);
  return {
    digest: `sha256:${createHash("sha256").update(entries.join("\n")).digest("hex")}`,
    count: entries.length,
  };
}

export function releaseIdentity(env: Env = process.env as Env, now: Date = new Date()): ReleaseIdentity {
  return {
    sha: env.GIT_SHA || null,
    builtAt: env.BUILD_TIME || null,
    time: now.toISOString(),
    flags: {
      // resolveFlags reads MARKETING_FLAGS from the process environment.
      marketing: { source: marketingFlagSource(env), values: resolveFlags() },
      enterprise: enterpriseFlagDigest(env),
    },
  };
}
