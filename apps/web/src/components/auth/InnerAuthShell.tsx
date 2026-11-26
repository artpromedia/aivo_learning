import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { AuthAside } from "./AuthShell";
import { AuthRouteReentryGuard } from "./clerk/AuthRouteReentryGuard";
import styles from "./InnerAuthShell.module.css";

export function InnerAuthShell({
  children,
  aside,
  className,
  brand = false,
  learner = false,
}: {
  children: ReactNode;
  aside?: ReactNode;
  className?: string;
  brand?: boolean;
  learner?: boolean;
}) {
  return (
    <div className={`${styles.surface} ${learner ? styles.learner : ""} ${className ?? ""}`}>
      <div className={styles.grid}>
        <main id="main-content" className={styles.card}>
          {brand && <div className={styles.brand}><AivoLogo className="h-12 w-auto" /></div>}
          {children}
        </main>
        {aside && <aside className={styles.aside}>{aside}</aside>}
      </div>
    </div>
  );
}

export async function InnerAuthScreenShell({ children }: { children: ReactNode }) {
  const t = await getTranslations("auth.adultPanel");
  return (
    <InnerAuthShell brand aside={<AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />}>
      <AuthRouteReentryGuard />
      {children}
    </InnerAuthShell>
  );
}
