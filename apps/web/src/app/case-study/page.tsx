import type { Metadata } from "next";
import { getValidatedCaseStudyPayload } from "@aivo/case-study-kit/payload";
import { CaseStudyDashboardClient } from "./CaseStudyDashboardClient";

export const metadata: Metadata = {
  title: "Multi-Site Neurodiverse & Bilingual Pilot Case Study (N=47)",
  description:
    "Before & After unassisted grade-level mastery, scaffolding fade, and k>=5 privacy-verified outcomes across IEP and ELL profiles.",
};

export default function CaseStudyPage() {
  const payload = getValidatedCaseStudyPayload();
  return <CaseStudyDashboardClient payload={payload} />;
}
