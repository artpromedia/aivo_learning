import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { isFocusGloballyKilled, resolveEnterpriseFlags } from "@aivo/feature-flags";
import Link from "next/link";
import { PlatformPage, platformMetadata } from "@/components/marketing/PlatformPage";

export const generateMetadata = (): Promise<Metadata> => platformMetadata("focus", "/focus");

function focusFeatureLive(): boolean {
  return !isFocusGloballyKilled() && resolveEnterpriseFlags().focusSessions;
}

export default function FocusPage() {
  if (!focusFeatureLive()) {
    return (
      <MarketingSurface variant="solution">
        <section className="mx-auto max-w-3xl px-6 py-20 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Coming later
          </p>
          <h1 className="mt-3 font-heading text-3xl font-bold text-ink">
            Aivo Focus is not currently available
          </h1>
          <p className="mt-4 text-base text-muted-foreground">
            The Aivo Focus add-on is currently switched off in production and is not available for purchase.
          </p>
          <div className="mt-8">
            <Link href="/pricing" className="underline font-semibold text-ink">
              View available Aivo plans
            </Link>
          </div>
        </section>
      </MarketingSurface>
    );
  }
  return <MarketingSurface variant="solution"><PlatformPage ns="focus" path="/focus" /></MarketingSurface>;
}
