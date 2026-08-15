import { redirect } from "next/navigation";

/**
 * Evaluations was ABSORBED into Model Operations (EduCore Production
 * spec 01). The console now lives at /platform/model-ops/evaluations; this
 * route only forwards so old links and bookmarks keep working.
 */
export default function AbsorbedIntelEvalsRedirect(): never {
  redirect("/platform/model-ops/evaluations");
}
