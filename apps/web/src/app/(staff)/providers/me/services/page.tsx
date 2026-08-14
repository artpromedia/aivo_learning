import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { ProviderWorkspace } from "@/components/iep-canonical/ProviderWorkspace";

/**
 * `/providers/me/services` — Provider Workspace (design_handoff_iep_agent
 * `01-information-architecture.md`). Lives in the `(staff)` route group
 * (URL unaffected — Next.js strips parenthesized group segments) so its
 * layout's `requireRole(["teacher", "therapist", "parent"])` gate covers the
 * `therapist` technical role every SLP/OT/PT/APE/behavioral-specialist
 * provider carries (02-roles-and-permissions.md role map), without adding a
 * new top-level segment to `scripts/generate-journey-inventory.mjs`'s
 * `SEGMENT_PERSONAS` map or `apps/mobile/src/routeParity.ts` — both outside
 * apps/web, this task's exclusive ownership boundary.
 *
 * Session identity IS the provider identity: `getIepProviderServices` scopes
 * every read to `providerId = claims.sub` server-side, so no learnerId or
 * provider id is ever accepted from the client.
 */
export default async function ProviderServicesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "therapist") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for service providers"
          body="Provider Workspace shows a provider's own prescribed services, session log, and make-up ledger. Sign in as the assigned provider to view it."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <ProviderWorkspace />;
}
