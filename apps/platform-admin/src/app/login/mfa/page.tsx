import { MfaForm } from "@/components/auth/MfaForm";
import { InternalUseBanner } from "@/components/shell/InternalUseBanner";

export default function MfaPage() {
  return (
    <div className="min-h-screen bg-aivo-surface">
      <InternalUseBanner />
      <main className="mx-auto flex min-h-[calc(100vh-32px)] max-w-md flex-col justify-center px-6">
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
                Multi-factor verification
              </div>
              <div className="text-xs uppercase tracking-wider text-slate-500">
                Step-up assurance required
              </div>
            </div>
          </div>
          <p className="mb-5 text-sm text-slate-600">
            Enter the verification code from your authenticator to continue.
          </p>
          <MfaForm />
        </div>
      </main>
    </div>
  );
}
