"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { knownDistrictReturn } from "@/lib/auth/district-invite-link";
import { isAuthAppPromptSuppressed } from "@/lib/auth/app-prompt-routes";

/**
 * Route gate for the auth-zone app prompt.
 *
 * The (auth) layout is a server component with no access to the pathname
 * (the middleware injects no path header), so the one place that knows the
 * route is the client. This gate is deliberately tiny: it renders the
 * server-resolved module it is given unless the current route is one of the
 * transient screens or the return path identifies a browser-only district flow.
 */
export function AuthAppPromptGate({ children }: { children: React.ReactNode }) {
  return <React.Suspense fallback={null}><RoutePrompt>{children}</RoutePrompt></React.Suspense>;
}

function RoutePrompt({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams();
  if (isAuthAppPromptSuppressed(pathname) || knownDistrictReturn(search?.get("returnTo"))) return null;
  return <>{children}</>;
}
