import { DistrictBrainReview } from "@/components/brain/DistrictBrainReview";

export default async function DistrictLearnerBrainPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DistrictBrainReview key={id} learnerId={id} />;
}
