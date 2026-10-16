import { DistrictCorrectionDetail } from "@/components/admin/DistrictCorrections";

export default async function DistrictCorrectionDetailPage({ params }: { params: Promise<{ incidentId: string }> }) {
  const { incidentId } = await params;
  return <DistrictCorrectionDetail incidentId={incidentId} />;
}
