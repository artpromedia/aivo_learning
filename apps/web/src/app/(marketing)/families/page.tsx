import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("families", "/families");

export default function FamiliesHubPage() {
  return <GtmSubPage ns="families" path="/families" audience="family" />;
}
