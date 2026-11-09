"use client";

/**
 * Keeps the root message slice in step with client-side navigation.
 *
 * The root layout ships only the marketing/auth namespaces to documents that
 * START on those surfaces, and a soft navigation never re-renders the root
 * layout — so `router.push("/parent/home")` from /welcome kept the auth-only
 * catalog and the parent shell rendered raw keys ("parent.nav.home"). When
 * the new path needs messages the provider does not hold, reload the document
 * once so the server ships the right slice; never render the page with keys.
 */
import * as React from "react";
import { usePathname } from "next/navigation";
import { documentNavigation } from "@/lib/auth/document-navigation";
import {
  clientSurfaceForLocalizedPath,
  surfaceMessagesCover,
  type ClientSurface,
} from "@/lib/i18n/client-namespaces";

export const SURFACE_RELOAD_MARK = "aivo.i18n.surface-reload";

function readMark(): string | null {
  try {
    return window.sessionStorage.getItem(SURFACE_RELOAD_MARK);
  } catch {
    return null;
  }
}

function writeMark(value: string | null): void {
  try {
    if (value === null) window.sessionStorage.removeItem(SURFACE_RELOAD_MARK);
    else window.sessionStorage.setItem(SURFACE_RELOAD_MARK, value);
  } catch {
    /* storage unavailable — the reload still happens */
  }
}

export function SurfaceMessagesGuard({
  surface,
  children,
}: {
  /** The surface whose messages the root layout shipped with this document. */
  surface: ClientSurface;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const covered = surfaceMessagesCover(surface, clientSurfaceForLocalizedPath(pathname));
  const [gaveUpFor, setGaveUpFor] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (covered) {
      writeMark(null);
      return;
    }
    // One reload per path: if the server still ships the narrow slice, show
    // the page rather than reload forever.
    if (readMark() === pathname) {
      setGaveUpFor(pathname);
      return;
    }
    writeMark(pathname);
    // href keeps the query string; Next updates history before effects run,
    // but never reload a stale URL if that ever changes.
    documentNavigation.replace(window.location.pathname === pathname ? window.location.href : pathname);
  }, [covered, pathname]);

  if (!covered && gaveUpFor !== pathname) return null;
  return <>{children}</>;
}
