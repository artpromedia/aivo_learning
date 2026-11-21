import type { Metadata } from "next";
import { getPublicFamilyExperiencesProjection } from "@aivo/case-study-kit/publicProjection";
import { localizedAlternates, marketingOpenGraph } from "@/lib/seo";
import { FamilyExperiencesView } from "@/components/marketing/testimonials/FamilyExperiencesView";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";

const PATH = "/testimonials";

function readWithdrawnIds(): string[] {
  const raw = process.env.AIVO_WITHDRAWN_TESTIMONIAL_IDS ?? "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function generateMetadata(): Promise<Metadata> {
  const title = "Family experiences with Aivo | Pilot parent testimonials";
  const description =
    "Read de-identified experiences from parents who took part in the Aivo pilot, alongside an illustrative example of how Aivo reports learning progress.";
  return {
    title,
    description,
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
  };
}

export default function TestimonialsPage() {
  const projection = getPublicFamilyExperiencesProjection({
    channel: "web_testimonials",
    withdrawnIds: readWithdrawnIds(),
  });

  return (
    <>
      <MarketingPageView route={PATH} />
      <FamilyExperiencesView projection={projection} />
    </>
  );
}
