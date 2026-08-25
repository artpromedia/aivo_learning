import { StaffIepImportReview } from "@/components/staff-iep/author/StaffIepImportReview";

/**
 * W4 §6.2 — Import review (`/staff/iep/import/:reviewId`) over the real
 * assessment-svc ingestion loaded by id, composing `IepIngestionFlow`'s
 * exported review step. Teacher/therapist gate inherited from
 * `(staff)/staff/layout.tsx`.
 */
export default async function StaffIepImportReviewPage({ params }: { params: Promise<{ reviewId: string }> }) {
  const { reviewId } = await params;
  return <StaffIepImportReview reviewId={reviewId} />;
}
