import type { Metadata } from "next";
import { getValidatedCaseStudyPayload } from "@aivo/case-study-kit/payload";
import { InvestorTeaserClient } from "./InvestorTeaserClient";

export const metadata: Metadata = {
  title: "Executive 1-Page Investor Outcome Summary",
  robots: { index: false, follow: false },
};

export default function InvestorTeaserPage() {
  const payload = getValidatedCaseStudyPayload();
  return <InvestorTeaserClient payload={payload} />;
}
