import Link from "next/link";
import { AccessFrame } from "@/components/auth/AccessFrame";
import * as React from "react";
import { getTranslations } from "next-intl/server";
import { AuthAside } from "@/components/auth/AuthShell";
import { BrandHeader } from "./BrandHeader";
import { AuthCard } from "./AuthCard";
import { AuthRouteReentryGuard } from "./AuthRouteReentryGuard";

/** Keep the route guard and child form mounted independently of viewport size. */
export async function AuthScreenShell({ children, oneProduct = false }: { children: React.ReactNode; oneProduct?: boolean }) {
  const t = await getTranslations("auth.adultPanel");
  if (oneProduct) {
    return (
      <>
        <AuthRouteReentryGuard />
        <AccessFrame footer={<Link href="/trust/privacy-child-data">{t("trust")}</Link>}>
          {children}
        </AccessFrame>
      </>
    );
  }
  return (
    <div className="aivo-access-grid">
      {/* BFCache re-entry guard (red-team §E): a restored auth document under
          a live session replaces itself forward — the server guard cannot see
          a navigation that never issues a request. */}
      <AuthRouteReentryGuard />
      <main id="main-content" className="w-full min-w-0">
        <BrandHeader />
        <AuthCard>{children}</AuthCard>
      </main>
      <aside className="aivo-access-trust">
        <AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />
      </aside>
    </div>
  );
}
