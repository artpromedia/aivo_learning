import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("insights", "/platform/insights");

export default function InsightsPage() {
  return <GtmSubPage ns="insights" path="/platform/insights" audience="platform" />;
}
