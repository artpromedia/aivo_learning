import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { LockKeyhole } from "lucide-react";
import { ControlBrand } from "./ControlBrand";
import styles from "./ControlLogin.module.css";

/**
 * Both sign-in screens keep their internal-use notice and use a server-only
 * brand panel. The catalog sent to client components omits auth.brand.
 */
export function AuthScreenFrame({
  children,
  controlPlane = false,
  languageSlot,
}: {
  children: ReactNode;
  controlPlane?: boolean;
  /** Rendered above the card, aligned to the inline end (the language picker). */
  languageSlot?: ReactNode;
}) {
  const t = useTranslations("auth");
  if (controlPlane) {
    return (
      <main className={styles.screen} data-testid="pa-control-login">
        <ControlBrand />
        <div className={styles.workspace}>
          <header className={styles.header}>
            <div className={styles.notice}>
              <LockKeyhole size={16} aria-hidden="true" />
              <span>{t("banner")}</span>
            </div>
            {languageSlot && <div className={styles.language}>{languageSlot}</div>}
          </header>
          <div className={styles.center}>
            <div className={styles.form}>{children}</div>
          </div>
        </div>
      </main>
    );
  }
  return (
    <div className="flex min-h-screen bg-plane-100">
      <div className="relative flex min-w-0 flex-1 flex-col bg-plane-100">
        <div className="flex shrink-0 items-center gap-2 bg-internal px-5 py-[7px] text-xs font-bold text-white">
          <span className="opacity-95">{t("banner")}</span>
        </div>
        {languageSlot ? <div className="flex justify-end px-6 pt-4 [&_button[aria-haspopup=listbox]]:min-h-12">{languageSlot}</div> : null}
        <div className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-[420px] rounded-xl border border-plane-200 bg-white p-7">
            <Image src="/brand/aivo-icon.png" alt="Aivo" width={36} height={36} className="mb-4" />
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
