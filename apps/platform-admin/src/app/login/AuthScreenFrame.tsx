import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";

/** Password and MFA share the same sign-in frame and language control. */
export function AuthScreenFrame({
  children,
  languageSlot,
}: {
  children: ReactNode;
  languageSlot: ReactNode;
}) {
  const t = useTranslations("auth");
  return (
    <main className="flex min-h-screen min-w-0 flex-col bg-plane-100">
      <div className="flex justify-end px-6 pt-4 [&_button[aria-haspopup=listbox]]:min-h-12">
        {languageSlot}
      </div>
      <div className="flex flex-1 items-center justify-center px-6 py-10">
        <div className="w-full max-w-[420px] rounded-xl border border-plane-200 bg-white p-7">
          <div className="mb-4 w-36 max-w-full rounded-xl bg-ink px-3 py-2">
            <Image
              src="/assets/aivo-logo-white-sm.png"
              alt="Aivo Learning"
              width={640}
              height={258}
              className="h-auto w-full"
              unoptimized
              priority
            />
          </div>
          <p className="mb-4 text-sm text-slate-600"><span>{t("banner")}</span></p>
          {children}
        </div>
      </div>
    </main>
  );
}
