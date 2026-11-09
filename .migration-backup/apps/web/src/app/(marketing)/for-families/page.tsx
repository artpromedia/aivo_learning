import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { AudiencePage, audienceMetadata } from "@/components/marketing/AudiencePage";

export const generateMetadata = (): Promise<Metadata> => audienceMetadata("families", "/for-families");

export default function ForFamiliesPage() {
  return <MarketingSurface variant="solution"><AudiencePage ns="families" path="/for-families" /></MarketingSurface>;
}
