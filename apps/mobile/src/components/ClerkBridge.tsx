import * as React from "react";
import { useAuth } from "@clerk/expo";
import { setClerkSignOut, setClerkTokenSource } from "@mobile/auth";

/**
 * Bridges the Clerk React tree into the non-React auth module (ADR 0022).
 *
 * The auth layer (src/auth.ts) renews Clerk-established AIVO sessions by
 * RE-EXCHANGING a live Clerk token — but Clerk tokens are only reachable
 * through React hooks. This component, mounted directly under ClerkProvider
 * (and inside AppProvider, so its effect runs BEFORE the provider's
 * restoreSession effect — React flushes child effects first), registers:
 *
 *   - the token source (`getToken`; `forceRefresh` → Clerk's skipCache, used
 *     exactly once for the exchange 401 retry), and
 *   - the Clerk-side sign-out, so auth.signOut() ends the Clerk session too.
 *
 * Renders nothing. Never mounted in legacy builds (App gates it on
 * `clerkEnabled()`), so legacy behavior is byte-identical.
 */
export function ClerkSessionBridge() {
  const { isLoaded, getToken, signOut } = useAuth();

  React.useEffect(() => {
    if (!isLoaded) return;
    setClerkTokenSource(async (opts) => {
      try {
        return await getToken(opts?.forceRefresh ? { skipCache: true } : undefined);
      } catch {
        // Treat a hook-level failure as "no Clerk session" — the auth layer's
        // outcome mapping decides what that means for the AIVO session.
        return null;
      }
    });
    setClerkSignOut(async () => {
      await signOut();
    });
    return () => {
      setClerkTokenSource(null);
      setClerkSignOut(null);
    };
  }, [isLoaded, getToken, signOut]);

  return null;
}
