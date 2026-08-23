import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getCurrentPlatformUser } from "@/lib/auth/session";
import { AuthBrandPanel } from "../AuthBrandPanel";
import { MfaForm, type MfaMethod } from "./MfaForm";

/**
 * /login/mfa — second factor. The password/SSO step sets a short-lived MFA
 * challenge cookie (plus the server-issued factor in a sibling cookie) and
 * redirects here. If the operator already has a fully verified session,
 * bounce to /platform.
 */
export default async function MfaPage() {
  const user = await getCurrentPlatformUser();
  if (user) redirect("/platform");

  // The factor identity-svc issued the challenge for — set server-side by
  // /api/auth/login, never client input. Unknown/absent falls back to the
  // email-OTP flow (the baseline factor).
  const raw = (await cookies()).get("aivo_platform_mfa_method")?.value;
  const method: MfaMethod = raw === "webauthn" || raw === "totp" ? raw : "email";

  return (
    <div className="flex min-h-screen bg-plane-100">
      <AuthBrandPanel />
      <div className="relative flex min-w-0 flex-1 flex-col bg-plane-100">
        <div className="flex shrink-0 items-center gap-2 bg-internal px-5 py-[7px] text-[11.5px] font-bold text-white">
          <span className="opacity-95">Authorized AIVO platform staff only · access is monitored and audited</span>
        </div>
        <div className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-[412px]">
            <MfaForm method={method} />
          </div>
        </div>
      </div>
    </div>
  );
}
