import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { ShieldAlert } from "lucide-react";

/**
 * Shared centered card for /login and /login/mfa: the mandatory internal-use
 * band, an optional language
 * slot (login only), and the centered card. Sync server component so the
 * band copy comes straight from the `auth` catalog.
 */
export function AuthScreenFrame({
  children,
  languageSlot,
}: {
  children: ReactNode;
  /** Rendered above the card, aligned to the inline end (the language picker). */
  languageSlot?: ReactNode;
}) {
  const t = useTranslations("auth");
  return (
    <div className="platform-auth-canvas flex min-h-screen bg-plane-100">
      <div className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-2 bg-internal px-5 py-[7px] text-xs font-bold text-white">
          <ShieldAlert aria-hidden className="h-3.5 w-3.5 shrink-0" />
          <span className="opacity-95">{t("banner")}</span>
        </header>
        {languageSlot ? <div className="flex justify-end px-6 pt-4">{languageSlot}</div> : null}
        <main className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="platform-auth-card w-full max-w-[420px] rounded-xl border border-plane-200 bg-white p-7">
            <Image src="/brand/aivo-icon.png" alt="Aivo" width={36} height={36} className="mb-4" />
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
