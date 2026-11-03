import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("privacyChildData", "/trust/privacy-child-data");

export default function PrivacyChildDataPage() {
  return (
    <InnerPage ns="privacyChildData" path="/trust/privacy-child-data" audience="trust" surface="dark" />
  );
}
