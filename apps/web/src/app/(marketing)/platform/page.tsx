import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("platform", "/platform");

export default function PlatformOverviewPage() {
  return <InnerPage ns="platform" path="/platform" audience="platform" />;
}
