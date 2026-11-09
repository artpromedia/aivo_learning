import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { PlatformPage, platformMetadata } from "@/components/marketing/PlatformPage";

export const generateMetadata = (): Promise<Metadata> => platformMetadata("functioningLevels", "/functioning-levels");

export default function FunctioningLevelsPage() {
  return <MarketingSurface variant="solution"><PlatformPage ns="functioningLevels" path="/functioning-levels" /></MarketingSurface>;
}
