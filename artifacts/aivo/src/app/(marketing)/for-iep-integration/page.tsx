import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { AudiencePage, audienceMetadata } from "@/components/marketing/AudiencePage";

export const generateMetadata = (): Promise<Metadata> => audienceMetadata("iepIntegration", "/for-iep-integration");

export default function IepIntegrationPage() {
  return <MarketingSurface variant="solution"><AudiencePage ns="iepIntegration" path="/for-iep-integration" /></MarketingSurface>;
}
