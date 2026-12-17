import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { Trust } from "@/components/gate3/PublicPages";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";
import { TrustOverview, trustLabels } from "@/components/public-site/Trust";
import { TrustUnavailable } from "@/components/public-site/TrustPages";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import { PUBLIC_BRAND_NAME } from "@/lib/marketing/public-site-reads";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";

function showOverview() {
  return oneProductPublicSiteEnabled() && LEGAL_PUBLICATION.trust.status === "published";
}

export async function generateMetadata(): Promise<Metadata> {
  const metadata = await legalPageMetadata("trust");
  if (!showOverview()) return metadata;
  const { title } = trustLabels(await getLocale());
  return {
    ...metadata,
    title: { absolute: `${title} · ${PUBLIC_BRAND_NAME}` },
    openGraph: { ...metadata.openGraph, title },
  };
}

export default async function TrustPage() {
  if (!oneProductPublicSiteEnabled()) return <Trust page="home" />;
  const Page = LEGAL_PUBLICATION.trust.status === "published" ? TrustOverview : TrustUnavailable;
  return <Page locale={await getLocale()} />;
}
