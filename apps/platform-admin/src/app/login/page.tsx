import { redirect } from "next/navigation";
import { PlatformLoginForm } from "@/components/auth/PlatformLoginForm";
import { getCurrentPlatformUser } from "@/lib/auth/session";
import { InternalUseBanner } from "@/components/shell/InternalUseBanner";

export default async function LoginPage() {
  const user = await getCurrentPlatformUser();
  if (user) redirect("/platform");

  return (
    <div className="min-h-screen bg-plane-50">
      <InternalUseBanner />
      <main className="mx-auto flex min-h-[calc(100vh-32px)] max-w-md flex-col justify-center px-6">
        <div className="rounded-2xl border border-plane-100 bg-white p-8 shadow-sm">
          <div className="mb-6">
            <div className="text-lg font-semibold text-ink">AIVO Platform Admin</div>
            <div className="text-sm text-slate-500">Internal control plane sign-in</div>
          </div>
          <PlatformLoginForm />
        </div>
      </main>
    </div>
  );
}
