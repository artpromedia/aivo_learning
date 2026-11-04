import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { AudiencePage, audienceMetadata } from "@/components/marketing/AudiencePage";

export const generateMetadata = (): Promise<Metadata> => audienceMetadata("districts", "/for-districts");

export default function ForDistrictsPage() {
  return <MarketingSurface variant="solution"><AudiencePage ns="districts" path="/for-districts" /></MarketingSurface>;
}
