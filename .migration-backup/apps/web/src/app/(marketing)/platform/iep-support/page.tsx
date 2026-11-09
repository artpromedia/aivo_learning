import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("iepSupport", "/platform/iep-support");

export default function IepSupportPage() {
  return <InnerPage ns="iepSupport" path="/platform/iep-support" audience="platform" />;
}
