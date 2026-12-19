import { getLocale } from "next-intl/server";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { TrustProviders } from "@/components/public-site/TrustPages";
import { Trust } from "@/components/gate3/PublicPages";
import type { Metadata } from "next";
export const metadata: Metadata = {title: "Service providers | Aivo Learning", alternates: {canonical:"/trust/subprocessors"}};
export default async function Page() {
  if (!oneProductPublicSiteEnabled()) return <Trust page="providers" />;
  return <TrustProviders locale={await getLocale()} />;
}
