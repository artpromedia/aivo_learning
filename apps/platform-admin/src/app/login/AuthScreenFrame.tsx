import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AuthBrandPanel } from "./AuthBrandPanel";

/**
 * Shared split-screen chrome for /login and /login/mfa: brand panel on the
 * inline-start side, the mandatory internal-use band, an optional language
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
    <div className="flex min-h-screen bg-plane-100">
      <AuthBrandPanel />
      <div className="relative flex min-w-0 flex-1 flex-col bg-plane-100">
        <div className="flex shrink-0 items-center gap-2 bg-internal px-5 py-[7px] text-[11.5px] font-bold text-white">
          <span className="opacity-95">{t("banner")}</span>
        </div>
        {languageSlot ? <div className="flex justify-end px-6 pt-4">{languageSlot}</div> : null}
        <div className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-[412px]">{children}</div>
        </div>
      </div>
    </div>
  );
}
