import "server-only";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { navKeyForPlatformPath, PLATFORM_PATHNAME_HEADER } from "./route-nav-key";

export interface DeniedCopy {
  title: string;
  subtitle: string;
  body: string;
  backLabel: string;
}

/**
 * Resolve Codex's localized D18 T13 denial copy (`errors.consoleDeniedTitle` +
 * `errors.consoleDeniedBody`) using the verified request pathname header so the
 * heading names the exact localized console page the operator's role cannot open.
 * Falls back to `errors.deniedTitle` when no console pathname is present.
 */
export async function resolveDeniedCopy(): Promise<DeniedCopy> {
  const [errors, boundary, shell] = await Promise.all([
    getTranslations("errors"),
    getTranslations("errorBoundary"),
    getTranslations("shell"),
  ]);

  let pathname: string | null = null;
  try {
    pathname = (await headers()).get(PLATFORM_PATHNAME_HEADER);
  } catch {
    // Outside a Next.js request context.
  }

  const navKey = pathname ? navKeyForPlatformPath(pathname) : null;
  const pageLabel = navKey && shell.has(`nav.items.${navKey}` as never)
    ? shell(`nav.items.${navKey}` as never)
    : null;

  return {
    title: pageLabel ? errors("consoleDeniedTitle", { page: pageLabel }) : errors("deniedTitle"),
    subtitle: errors("deniedSubtitle"),
    body: errors("consoleDeniedBody"),
    backLabel: boundary("backToOverview"),
  };
}
