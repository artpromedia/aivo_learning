import { redirect } from "next/navigation";
import { PlatformLoginForm } from "@/components/auth/PlatformLoginForm";
import { getCurrentPlatformUser } from "@/lib/auth/session";
import { InternalUseBanner } from "@/components/shell/InternalUseBanner";

export default async function LoginPage() {
  const user = await getCurrentPlatformUser();
  if (user) redirect("/platform");

  return (
    <div className="min-h-screen bg-aivo-surface">
      <InternalUseBanner />
      {/* Soft AIVO purple background wash, matching the marketing sign-in style. */}
      <main
        className="relative mx-auto flex min-h-[calc(100vh-32px)] max-w-md flex-col justify-center px-6"
      >
        <div className="rounded-3xl border border-plane-200 bg-white p-10 shadow-lg">
          <div className="mb-7 flex items-center gap-3">
            <span
              aria-hidden
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-aivo-primary text-base font-bold text-white shadow-purple"
            >
              A
            </span>
            <div>
              <div className="font-heading text-xl font-semibold leading-tight text-ink">
                AIVO Platform Admin
              </div>
              <div className="text-xs uppercase tracking-wider text-slate-500">
                Internal control plane sign-in
              </div>
            </div>
          </div>
          <PlatformLoginForm />
        </div>
        <p className="mt-6 text-center text-xs text-slate-500">
          Trouble signing in? Contact <span className="font-medium text-slate-700">platform-ops@aivolearning.com</span>.
        </p>
      </main>
    </div>
  );
}
