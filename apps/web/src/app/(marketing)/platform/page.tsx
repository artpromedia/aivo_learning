import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("platform", "/platform");

export default function PlatformOverviewPage() {
  return <GtmSubPage ns="platform" path="/platform" audience="platform" />;
}
