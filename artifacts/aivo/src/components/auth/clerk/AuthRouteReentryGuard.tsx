"use client";

import * as React from "react";

import { documentNavigation } from "@/lib/auth/document-navigation";

/**
 * Back-forward-cache re-entry guard for the auth wizard (red-team §E).
 *
 * The server guard (redirectForwardIfSignedIn) only runs when a /signin
 * document is actually REQUESTED. Browser Back can instead restore the old
 * auth page from Chromium's back-forward cache — no server request, guard
 * never re-evaluated — and a signed-in user is looking at a sign-in screen
 * again. The browser cannot read the httpOnly aivo_session cookie, so this
 * guard asks the no-store /api/auth/session/status probe and, when a live
 * session exists, replaces the restored auth document with the role home.
 *
 * Listens to `pageshow`, which fires both on fresh loads and — with
 * event.persisted=true — on BFCache restores. Mounted once per auth screen
 * via AuthScreenShell; renders nothing.
 */
export function AuthRouteReentryGuard() {
  React.useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const res = await fetch("/api/auth/session/status", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const status = (await res.json()) as { authenticated?: boolean; next?: string };
        if (
          status.authenticated === true &&
          typeof status.next === "string" &&
          status.next.startsWith("/") &&
          !status.next.startsWith("//")
        ) {
          documentNavigation.replace(status.next);
        }
      } catch {
        // Network trouble: the server guards still own fresh document loads.
      }
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted || window.location.pathname.startsWith("/signin")) {
        void check();
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      cancelled = true;
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);
  return null;
}
