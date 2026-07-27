import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { ResourcesView } from "@/components/parent/views/ResourcesView";
import { ResourcesViewV2 } from "@/components/parent/views/ResourcesViewV2";

export default function ParentResourcesPage() {
  // Rides the W2 parent-surface wave flag (design_handoff_home_experience):
  // the home-framework recomposition of the library; rollback = flag off.
  if (resolveEnterpriseFlags().homeFrameworkW2) {
    return <ResourcesViewV2 />;
  }
  return <ResourcesView />;
}
