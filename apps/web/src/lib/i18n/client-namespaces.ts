import { isValidLocale } from "@/i18n/config";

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
  "/educators",
  "/families",
  "/family-experiences",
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
  "/legal",
  "/partners",
  "/platform",
  "/pricing",
  "/privacy",
  "/security",
  "/terms",
  "/testimonials",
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

/**
 * Which slice of the catalog the ROOT layout ships to the client provider.
 * The root layout is not re-rendered by client-side navigation, so the slice
 * chosen for the first document stays in place for every later soft
 * navigation — see SurfaceMessagesGuard.
 */
export type ClientSurface = "marketing" | "auth" | "app";

const SURFACE_NAMESPACES: Record<ClientSurface, readonly string[] | null> = {
  marketing: MARKETING_CLIENT_NAMESPACES,
  auth: AUTH_CLIENT_NAMESPACES,
  app: null, // the full catalog
};

/** True when the messages shipped for `provided` include everything `needed` renders. */
export function surfaceMessagesCover(provided: ClientSurface, needed: ClientSurface): boolean {
  const have = SURFACE_NAMESPACES[provided];
  if (have === null) return true;
  const want = SURFACE_NAMESPACES[needed];
  return want !== null && want.every((namespace) => have.includes(namespace));
}

/** The surface for a request path that may carry a locale prefix ("/es/signin"). */
export function clientSurfaceForLocalizedPath(pathname: string): ClientSurface {
  const seg = pathname.split("/")[1] ?? "";
  return clientSurfaceForPath(isValidLocale(seg) ? pathname.slice(seg.length + 1) || "/" : pathname);
}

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

export function clientSurfaceForPath(pathname: string): ClientSurface {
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
