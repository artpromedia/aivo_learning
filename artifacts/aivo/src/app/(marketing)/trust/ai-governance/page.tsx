import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("aiGovernance", "/trust/ai-governance");

export default function AiGovernancePage() {
  return (
    <InnerPage ns="aiGovernance" path="/trust/ai-governance" audience="trust" surface="dark" />
  );
}
