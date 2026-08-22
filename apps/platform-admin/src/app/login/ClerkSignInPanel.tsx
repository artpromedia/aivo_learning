"use client";

/**
 * Control-plane Clerk sign-in (red-team P1-5 — the reachable half of the
 * dedicated rail; WS-R2 built the exchange underneath it).
 *
 * Deliberately @clerk/clerk-react, not @clerk/nextjs: this app's server
 * never reads Clerk context — the ONLY thing that leaves the browser is the
 * session token, posted as a Bearer to our own BFF
 * (/api/auth/clerk/session), which identity-svc verifies against the
 * platform instance pinning. No clerkMiddleware, no shared cookie
 * machinery, no server coupling — the isolation posture of this app is
 * unchanged.
 *
 * Renders ONLY when the server page passes a publishable key (runtime env,
 * never build-inlined — one image serves every environment). The flow:
 * Clerk verifies the credential → the exchange forces the identity-svc MFA
 * challenge → /login/mfa → the aal2, Clerk-anchored host-only session.
 */
import * as React from "react";
import { ClerkProvider, SignIn, useAuth } from "@clerk/clerk-react";

function ExchangeOnSignIn() {
  const { isSignedIn, getToken } = useAuth();
  const [error, setError] = React.useState<string | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const runningRef = React.useRef(false);

  React.useEffect(() => {
    if (!isSignedIn || runningRef.current) return;
    runningRef.current = true;
    setError(null);
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("no session token");
        const res = await fetch("/api/auth/clerk/session", {
          method: "POST",
          headers: { authorization: `Bearer ${token}` },
        });
        const body = (await res.json().catch(() => ({}))) as { next?: string; error?: string };
        if (res.ok && body.next) {
          // MFA hop (always, for platform roles) — REPLACE so back never
          // re-enters the verification state.
          window.location.replace(body.next);
          return;
        }
        setError(body.error ?? "Sign-in is temporarily unavailable.");
      } catch {
        setError("Sign-in is temporarily unavailable.");
      } finally {
        runningRef.current = false;
      }
    })();
  }, [isSignedIn, getToken, attempt]);

  if (!isSignedIn || !error) return null;
  return (
    <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px]" role="alert">
      <p className="font-bold text-red-800">{error}</p>
      <button
        type="button"
        className="mt-1 font-bold text-red-700 underline underline-offset-2"
        onClick={() => setAttempt((n) => n + 1)}
      >
        Try again
      </button>
    </div>
  );
}

export function ClerkSignInPanel({ publishableKey }: { publishableKey: string }) {
  return (
    <ClerkProvider publishableKey={publishableKey}>
      <div className="mb-6" data-testid="platform-clerk-signin">
        <SignIn routing="hash" />
        <ExchangeOnSignIn />
        <div className="my-5 flex items-center gap-3 text-[11.5px] font-bold uppercase tracking-wide text-plane-500">
          <span className="h-px flex-1 bg-plane-300" aria-hidden />
          or
          <span className="h-px flex-1 bg-plane-300" aria-hidden />
        </div>
      </div>
    </ClerkProvider>
  );
}
