import { oneProductIepEnabled } from "@/lib/one-product/area-flags";
import { StaffIepAuthoring } from "@/components/staff-iep/author/StaffIepAuthoring";

/**
 * W4 §6.4 — Authoring (`/staff/iep/:learnerId/edit`) over the canonical
 * draft-section write routes (present levels, goals) — the plane that
 * writes canonically; see `StaffIepAuthoring` for the section-by-section
 * mapping and recorded divergences.
 */
export default async function StaffIepEditPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  return <StaffIepAuthoring learnerId={learnerId} checkVersions={await oneProductIepEnabled()} />;
}
