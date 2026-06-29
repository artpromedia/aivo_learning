import Link from "next/link";
import { AlertTriangle } from "lucide-react";

/** Shared empty/expired/invalid state for the password-invite surface. */
export function InviteUnavailable({ reason, status }: { reason: string; status?: number }) {
  const title =
    status === 409
      ? "You already have an account"
      : status === 410
        ? "This invitation has expired"
        : "This invitation isn't available";
  return (
    <div className="theme-cool grid min-h-screen place-items-center bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#F1EAFE_0%,transparent_55%)] bg-[#F4F1FA] px-6">
      <div className="w-full max-w-[480px] animate-pop-in rounded-[26px] bg-white px-8 py-9 text-center shadow-[0_24px_60px_-28px_rgba(124,58,237,0.3)]">
        <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-amber-50">
          <AlertTriangle className="size-7 text-amber-600" aria-hidden />
        </div>
        <h1 className="font-heading text-[23px] font-bold text-ink">{title}</h1>
        <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-muted">{reason}</p>
        <Link
          href="/signin"
          className="mt-5 inline-block text-[14.5px] font-extrabold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Go to sign in
        </Link>
      </div>
    </div>
  );
}
