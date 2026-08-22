import { redirect } from "next/navigation";
import { getCurrentPlatformUser } from "@/lib/auth/session";
import { AuthBrandPanel } from "./AuthBrandPanel";
import { ClerkSignInPanel } from "./ClerkSignInPanel";
import { SignInForm } from "./SignInForm";

/**
 * /login — split-screen sign-in. Left brand panel (dark violet glow), right
 * white card with SSO + work email/password. The internal-use banner is
 * mandatory. On success the API sets the session cookie and returns { next }.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const user = await getCurrentPlatformUser();
  if (user) redirect("/platform");
  const { next, error } = await searchParams;

  // Control-plane Clerk rail (red-team P1-5): rendered only when BOTH the
  // flag and the dedicated instance's publishable key are configured at
  // RUNTIME (read server-side per request — one image serves every
  // environment; nothing is build-inlined). Dark by default; the exchange
  // route underneath is independently 404 while PLATFORM_CLERK_ENABLED is
  // off, so a stray key alone exposes nothing.
  const clerkPublishableKey =
    process.env.PLATFORM_CLERK_ENABLED === "true"
      ? process.env.PLATFORM_CLERK_PUBLISHABLE_KEY || null
      : null;

  return (
    <div className="flex min-h-screen bg-plane-100">
      <AuthBrandPanel />
      <div className="relative flex min-w-0 flex-1 flex-col bg-plane-100">
        <div className="flex shrink-0 items-center gap-2 bg-internal px-5 py-[7px] text-[11.5px] font-bold text-white">
          <span className="opacity-95">Authorized AIVO platform staff only · access is monitored and audited</span>
        </div>
        <div className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-[412px]">
            {clerkPublishableKey ? <ClerkSignInPanel publishableKey={clerkPublishableKey} /> : null}
            <SignInForm next={next} initialError={error} />
          </div>
        </div>
      </div>
    </div>
  );
}
