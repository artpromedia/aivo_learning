import { redirect } from "next/navigation";

/**
 * Deployments was ABSORBED into Model Operations (EduCore Production
 * spec 01). The console now lives at /platform/model-ops/deployments; this
 * route only forwards so old links and bookmarks keep working.
 */
export default function AbsorbedIntelDeploymentsRedirect(): never {
  redirect("/platform/model-ops/deployments");
}
