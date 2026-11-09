import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import { ResourcesViewV2 } from "@/components/parent/views/ResourcesViewV2";

export default function ParentResourcesPage() {
  // Role Home Framework (design_handoff_home_experience): the recomposed
  // library is the only composition — the legacy view is gone.
  return <ParentPageSurface><ResourcesViewV2 /></ParentPageSurface>;
}
