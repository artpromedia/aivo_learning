import type { Metadata } from "next";
import { getPublicFamilyExperiencesProjection } from "@aivo/case-study-kit/publicProjection";
import { localizedAlternates, marketingOpenGraph } from "@/lib/seo";
import { SiteHeader } from "@/components/marketing/nav/SiteHeader";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { FamilyExperiencesView } from "@/components/marketing/testimonials/FamilyExperiencesView";

const PATH = "/case-study";

function readWithdrawnIds(): string[] {
  const raw = process.env.AIVO_WITHDRAWN_TESTIMONIAL_IDS ?? "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function generateMetadata(): Promise<Metadata> {
  const title = "Family experiences & modeled reporting overview | Aivo Learning";
  const description =
    "De-identified pilot parent testimonials and an illustrative digital-twin overview showing how Aivo summarizes independent work and assisted practice.";
  return {
    title,
    description,
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
  };
}

/**
 * Public `/case-study` route — strictly backed by the minimal allowlisted
 * `getPublicFamilyExperiencesProjection("web_case_study")`.
 *
 * Security & privacy boundary (01_Web_Frontend.md #6):
 *   - Never serializes the 47 individual learner rows, consent hashes,
 *     monitoring check-in feeds, or diagnostic profile joins.
 *   - Never links publicly to internal `/investor-teaser` or
 *     `/console/pilot-monitor` tools.
 */
export default function CaseStudyPage() {
  const projection = getPublicFamilyExperiencesProjection({
    channel: "web_case_study",
    withdrawnIds: readWithdrawnIds(),
  });

  return (
    <div className="flex min-h-screen flex-col bg-card">
      <SiteHeader compact />
      <main id="main" className="flex-1">
        <FamilyExperiencesView projection={projection} />
      </main>
      <SiteFooter />
    </div>
  );
}
