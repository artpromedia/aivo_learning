import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("iepSupport", "/platform/iep-support");

export default function IepSupportPage() {
  return <GtmSubPage ns="iepSupport" path="/platform/iep-support" audience="platform" />;
}
