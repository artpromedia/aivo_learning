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
    <div className={`aivo-access ${styles.surface} ${learner ? "aivo-access-learner" : ""} ${className ?? ""}`}>
      <div className="aivo-access-grid">
        <main id="main-content" className="aivo-access-card">
          {brand && <div className="aivo-access-brand mb-5 flex justify-center"><AivoLogo className="h-12 w-auto" /></div>}
          {children}
        </main>
        {aside && <aside className="aivo-access-trust">{aside}</aside>}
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
