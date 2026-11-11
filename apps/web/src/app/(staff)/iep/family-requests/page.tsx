import { FamilyRequestQueue } from "@/components/staff-iep/engage/FamilyRequestQueue";

// Case-manager inbox over the canonical B06 family-request queue. The queue
// is scoped server-side to requests the caller may respond to.
export default function IepFamilyRequestsPage() {
  return <FamilyRequestQueue />;
}
