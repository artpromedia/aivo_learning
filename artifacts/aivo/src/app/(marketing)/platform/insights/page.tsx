import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("insights", "/platform/insights");

export default function InsightsPage() {
  return <InnerPage ns="insights" path="/platform/insights" audience="platform" />;
}
