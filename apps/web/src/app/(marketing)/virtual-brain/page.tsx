import type { Metadata } from "next";
import { PlatformPage, platformMetadata } from "@/components/marketing/PlatformPage";

export const generateMetadata = (): Promise<Metadata> => platformMetadata("virtualBrain", "/virtual-brain");

export default function VirtualBrainPage() {
  return <PlatformPage ns="virtualBrain" path="/virtual-brain" />;
}
