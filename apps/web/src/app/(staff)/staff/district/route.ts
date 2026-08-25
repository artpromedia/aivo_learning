import { redirect } from "next/navigation";

/**
 * `/staff/district` — W4 §4.5 district admin home: a TESTED REDIRECT, not a
 * page (route-migration-map.md, Phase 7 addendum; same alias pattern as
 * `/learner/home`).
 *
 * Why a redirect: the canonical district home already exists at
 * `/admin/district/sped` (`DistrictSpedCommandCenter` over
 * `getIepDistrictSummary` + `getIepDistrictRecommendationPipeline`, both
 * cohort-suppressed) behind the district console gate. The `(staff)` group
 * layout owning `/staff/*` admits only teacher/therapist/parent, so a page
 * here could never render for a district_admin. One canonical destination
 * per concept; the W6 §9 target becomes the alias. Wrong roles reaching the
 * target get the admin layout's honest permission screen, never a blank.
 *
 * Per-school freshness (§4.5 ledger rows): NOT shipped — the district
 * summary wire (`DistrictSpedSummaryWire`) is district-wide aggregate only
 * and carries no per-school sync/freshness field, so no per-school
 * freshness claim is rendered anywhere (the command center's own
 * cohort-suppression + "unavailable, never 0" rendering is the honest
 * treatment that exists today).
 */
export function GET(): never {
  redirect("/admin/district/sped");
}
