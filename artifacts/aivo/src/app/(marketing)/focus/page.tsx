import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { PlatformPage, platformMetadata } from "@/components/marketing/PlatformPage";

export const generateMetadata = (): Promise<Metadata> => platformMetadata("focus", "/focus");

export default function FocusPage() {
  return <MarketingSurface variant="solution"><PlatformPage ns="focus" path="/focus" /></MarketingSurface>;
}
