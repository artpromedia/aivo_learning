import type { Metadata } from "next";
import { platformMetadata } from "@/components/marketing/PlatformPage";
import { PlatformFeaturePage } from "@/components/marketing/inner/PlatformFeaturePage";

export const generateMetadata = (): Promise<Metadata> => platformMetadata("virtualBrain", "/virtual-brain");

export default function VirtualBrainPage() {
  return <PlatformFeaturePage ns="virtualBrain" path="/virtual-brain" />;
}
