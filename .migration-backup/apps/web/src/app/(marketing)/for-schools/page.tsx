import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { AudiencePage, audienceMetadata } from "@/components/marketing/AudiencePage";

export const generateMetadata = (): Promise<Metadata> => audienceMetadata("schools", "/for-schools");

export default function ForSchoolsPage() {
  return <MarketingSurface variant="solution"><AudiencePage ns="schools" path="/for-schools" /></MarketingSurface>;
}
