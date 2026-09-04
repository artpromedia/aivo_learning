import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { StateGallery } from "@/components/adaptive-intel/StateGallery";

/**
 * Adaptive Intelligence Operations — State Gallery (ADMIN-GALLERY-11;
 * doc 03: "Rendered live in the prototype: Platform Admin → State Gallery").
 *
 * The COMPLETE Day-One state vocabulary — data states, workflow states,
 * learner-state language, token mapping — as a living reference. Static
 * vocabulary rendering is legitimate here BY DESIGN: this page documents the
 * design system's closed vocabularies; it makes no claim about any runtime.
 * The one deliberately jarring tile is `mock` — red, internal-only,
 * impossible in production builds, exactly per doc 03.
 */
export default async function StateGalleryPage() {
  await requireConsole("intel-overview");
  return (
    <>
      <PageHeader
        title="State Gallery"
        subtitle="The complete Day-One state vocabulary (doc 03) — a design-system reference, not a runtime status board. Nothing on this page reflects live system state."
        actions={<ReadOnlyPill />}
      />
      <StateGallery />
    </>
  );
}
