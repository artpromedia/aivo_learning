export const MARKETING_PATH_PREFIXES = [
  "/",
  "/about",
  "/accessibility",
  "/aivo-pad",
  "/blog",
  "/careers",
  "/contact",
  "/cookie",
  "/coppa",
  "/delete-account",
  "/families",
  "/features",
  "/ferpa",
  "/focus",
  "/for-districts",
  "/for-families",
  "/for-iep-integration",
  "/for-schools",
  "/for-special-education",
  "/functioning-levels",
  "/how-it-works",
  "/institutions",
  "/partners",
  "/platform",
  "/pricing",
  "/privacy",
  "/security",
  "/terms",
  "/trust",
  "/tutors",
  "/virtual-brain",
  "/why-aivo",
] as const;

export const MARKETING_CLIENT_NAMESPACES = ["marketing", "brand", "language"] as const;
export const AUTH_PATH_PREFIXES = [
  "/context",
  "/forgot-password",
  "/reset-password",
  "/signin",
  "/signout",
  "/signup",
  "/verify-email",
  "/welcome",
] as const;
export const AUTH_CLIENT_NAMESPACES = ["auth", "brand", "common", "language", "marketing"] as const;

export function pickMarketingClientMessages(messages: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    MARKETING_CLIENT_NAMESPACES.flatMap((namespace) =>
      Object.hasOwn(messages, namespace) ? [[namespace, messages[namespace]]] : [],
    ),
  );
}

export function pickAuthClientMessages(messages: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    AUTH_CLIENT_NAMESPACES.flatMap((namespace) =>
      Object.hasOwn(messages, namespace) ? [[namespace, messages[namespace]]] : [],
    ),
  );
}

export function clientSurfaceForPath(pathname: string): "marketing" | "auth" | "app" {
  if (
    AUTH_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  ) {
    return "auth";
  }
  return MARKETING_PATH_PREFIXES.some((prefix) =>
    prefix === "/" ? pathname === "/" : pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
    ? "marketing"
    : "app";
}
