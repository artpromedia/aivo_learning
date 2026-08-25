import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("aiGovernance", "/trust/ai-governance");

export default function AiGovernancePage() {
  return (
    <GtmSubPage ns="aiGovernance" path="/trust/ai-governance" audience="trust" surface="dark" />
  );
}
