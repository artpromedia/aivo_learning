import { redirect } from "next/navigation";

/**
 * Training Data was ABSORBED into Model Operations (EduCore Production
 * spec 01). The console now lives at /platform/model-ops/datasets; this
 * route only forwards so old links and bookmarks keep working.
 */
export default function AbsorbedIntelDatasetsRedirect(): never {
  redirect("/platform/model-ops/datasets");
}
