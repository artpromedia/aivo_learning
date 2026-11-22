import type { Metadata } from "next";
import { getPublicFamilyExperiencesProjection } from "@aivo/case-study-kit/publicProjection";
import { getFamilyExperiencesPublication } from "@/server/marketing/family-experiences";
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
    robots: { index: false, follow: false },
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
  };
}

/**
 * Public `/case-study` route — backed by the fail-closed server publication
 * boundary (`getFamilyExperiencesPublication` + `getPublicFamilyExperiencesProjection`).
 *
 * Security & privacy boundary (01_Web_Frontend.md #6, docs/billing/family-offer-2026-11.md §7):
 *   - Never serializes the 47 individual learner rows, consent hashes,
 *     channel-size cards, regional cohort titles, monitoring check-in feeds, or
 *     diagnostic profile joins.
 *   - Never publishes unverified preview testimonials (`parentAccounts` stays
 *     empty until verified consent records exist).
 *   - Never links publicly to internal `/investor-teaser` or
 *     `/console/pilot-monitor` tools.
 */
export default function CaseStudyPage() {
  // Enforce the publication safety boundary on the server before projecting.
  getFamilyExperiencesPublication("marketing_web");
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
