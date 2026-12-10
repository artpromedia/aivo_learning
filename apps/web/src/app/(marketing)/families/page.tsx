import Family from "@/components/gate3/Family";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("families", "/families");

export default async function FamiliesHubPage() {
  return <><GtmStructuredData ns="families" path="/families" /><Family path="/families" locale={await getLocale()} /></>;
}
