/**
 * Site-wide constants resolved from environment, with safe production defaults.
 * No production URL is hardcoded into pages — they all read from here, so local
 * development (localhost:3100) and production (help.aivolearning.com) differ by
 * env alone.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://help.aivolearning.com").replace(/\/$/, "");
export const SITE_NAME = "AIVO Help Center";
export const ORG_NAME = "AIVO Learning";
export const LEGAL_NAME = "Aivo AI Learning Technologies Inc.";
export const SUPPORT_EMAIL = "support@aivolearning.com";
export const PRIVACY_EMAIL = "privacy@aivolearning.com";

export const MAIN_SITE_URL = (process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "https://aivolearning.com").replace(/\/$/, "");
export const SIGNIN_URL = process.env.NEXT_PUBLIC_APP_SIGNIN_URL ?? `${MAIN_SITE_URL}/signin`;
export const STATUS_URL = process.env.NEXT_PUBLIC_STATUS_URL ?? "/status";

/** Absolute URL for a site-relative path. */
export const abs = (path: string): string =>
  path.startsWith("http") ? path : `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
