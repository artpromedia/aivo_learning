import { MfaForm } from "@/components/auth/MfaForm";
import { InternalUseBanner } from "@/components/shell/InternalUseBanner";

export default function MfaPage() {
  return (
    <div className="min-h-screen bg-plane-50">
      <InternalUseBanner />
      <main className="mx-auto flex min-h-[calc(100vh-32px)] max-w-md flex-col justify-center px-6">
        <div className="rounded-2xl border border-plane-100 bg-white p-8 shadow-sm">
          <div className="mb-6">
            <div className="text-lg font-semibold text-ink">Multi-factor verification</div>
            <div className="text-sm text-slate-500">
              Enter the verification code from your authenticator to continue.
            </div>
          </div>
          <MfaForm />
        </div>
      </main>
    </div>
  );
}
