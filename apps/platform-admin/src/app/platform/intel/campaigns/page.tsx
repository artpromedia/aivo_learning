import { redirect } from "next/navigation";

/**
 * Training Campaigns was ABSORBED into Model Operations (EduCore Production
 * spec 01). The console now lives at /platform/model-ops/campaigns; this
 * route only forwards so old links and bookmarks keep working.
 */
export default function AbsorbedIntelCampaignsRedirect(): never {
  redirect("/platform/model-ops/campaigns");
}
