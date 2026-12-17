import styles from "@/components/auth/InnerAuthShell.module.css";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import { StartHero } from "@/components/marketing/landing/StartHero";
import { JourneyStrip } from "@/components/marketing/landing/JourneyStrip";
import { FreeVsPaid } from "@/components/marketing/landing/FreeVsPaid";
import { StartBand } from "@/components/marketing/landing/StartBand";
import { FamilyEntryCampaign } from "@/components/public-site/FamilyEntryCampaign";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { localizedAlternates, marketingOpenGraph } from "@/lib/seo";

const PATH = "/start";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.start.meta");
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(PATH),
    // A paid-campaign destination that retells the homepage story: kept out of
    // the index so it never competes with "/", while its links stay crawlable.
    robots: { index: false, follow: true },
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
    twitter: { card: "summary_large_image", title, description},
  };
}

/**
 * Campaign landing page — the Meta ad destination for parent acquisition
 * through AIVO Free (design_handoff_family_landing/README.md). One primary
 * action, the first-journey explainer, an honest Free-vs-paid block and a
 * visibly separate school route; every figure binds from the shared
 * family-pricing view model.
 */
export default async function StartPage() {
  const vm = await getFamilyPricingViewModel();
  if (oneProductPublicSiteEnabled()) {
    return (
      <>
        <MarketingPageView route={PATH} />
        <FamilyEntryCampaign vm={vm} />
      </>
    );
  }
  return (
    <div className={styles.surface}>
      <MarketingPageView route={PATH} />
      <StartHero vm={vm} />
      <JourneyStrip />
      <FreeVsPaid vm={vm} />
      <StartBand />
    </div>
  );
}
