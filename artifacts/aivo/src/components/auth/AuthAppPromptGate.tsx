"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { isAuthAppPromptSuppressed } from "@/lib/auth/app-prompt-routes";

/**
 * Route gate for the auth-zone app prompt.
 *
 * The (auth) layout is a server component with no access to the pathname
 * (the middleware injects no path header), so the one place that knows the
 * route is the client. This gate is deliberately tiny: it renders the
 * server-resolved module it is given unless the current route is one of the
 * transient screens in AUTH_APP_PROMPT_HIDDEN_ROUTES. It reads nothing else —
 * no query string, no cookies, no auth state.
 */
export function AuthAppPromptGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (isAuthAppPromptSuppressed(pathname)) return null;
  return <>{children}</>;
}
