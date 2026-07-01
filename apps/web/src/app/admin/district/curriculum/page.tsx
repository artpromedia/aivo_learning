import { DistrictCurriculumConsole } from "@/components/admin/DistrictCurriculumConsole";

/**
 * District curriculum console (DoD §15). The district layout gates this route to
 * DISTRICT_ADMIN / PLATFORM_ADMIN; the backend (`/api/district/curriculum*`)
 * re-checks role + tenant scope and audits reads + the policy edit. Presentation
 * only.
 */
export default function DistrictCurriculumPage() {
  return <DistrictCurriculumConsole />;
}
