import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("privacyChildData", "/trust/privacy-child-data");

export default function PrivacyChildDataPage() {
  return (
    <GtmSubPage ns="privacyChildData" path="/trust/privacy-child-data" audience="trust" surface="dark" />
  );
}
