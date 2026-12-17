import { getLocale } from "next-intl/server";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { LegalHub } from "@/components/public-site/TrustPages";
import { Legal } from "@/components/gate3/PublicPages";
import type { Metadata } from "next";
export const metadata: Metadata = {title: "Legal documents | Aivo Learning", alternates: {canonical:"/legal"}};
export default async function Page() {
  if (!oneProductPublicSiteEnabled()) return <Legal />;
  return <LegalHub locale={await getLocale()} />;
}
