import * as React from "react";
import { getTranslations } from "next-intl/server";
import { AuthAside } from "@/components/auth/AuthShell";
import { BrandHeader } from "./BrandHeader";
import { AuthCard } from "./AuthCard";
import { AuthRouteReentryGuard } from "./AuthRouteReentryGuard";

/**
 * Standard Clerk auth screen: brand lockup over the 440px card, with the
 * cloud-coach mascot aside on large screens — the same AuthAside the legacy
 * flow renders, so the auth zone keeps its brand identity across the rollout
 * (design-contract amendment: docs/design/clerk-auth-ux.md §7). The aside is
 * decorative and lg-only; small screens keep the contract's single card.
 * Server component (async for translations) — pages compose it directly.
 */
export async function AuthScreenShell({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("auth.adultPanel");
  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col items-center gap-9 lg:flex-row lg:justify-center">
      {/* BFCache re-entry guard (red-team §E): a restored auth document under
          a live session replaces itself forward — the server guard cannot see
          a navigation that never issues a request. */}
      <AuthRouteReentryGuard />
      <main id="main-content" className="w-full max-w-[440px] lg:shrink-0">
        <BrandHeader />
        <AuthCard>{children}</AuthCard>
      </main>
      <aside className="hidden max-w-[480px] flex-1 lg:block">
        <AuthAside heading={t("heading")} body={t("body")} trust={t("trust")} />
      </aside>
    </div>
  );
}
