import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { PlatformPage, platformMetadata } from "@/components/marketing/PlatformPage";

export const generateMetadata = (): Promise<Metadata> => platformMetadata("features", "/features");

export default function FeaturesPage() {
  return <MarketingSurface variant="solution"><PlatformPage ns="features" path="/features" /></MarketingSurface>;
}
