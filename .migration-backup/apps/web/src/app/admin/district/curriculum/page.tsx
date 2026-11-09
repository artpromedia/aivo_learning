import { DistrictCurriculumLibrary } from "@/components/admin/DistrictCurriculumLibrary";

/**
 * District curriculum console (DoD §15 + ADR 0013 curriculum library). The
 * district layout gates this route to DISTRICT_ADMIN / PLATFORM_ADMIN; the
 * backend (`/api/district/curriculum*` incl. the /library surface) re-checks
 * role + tenant scope and audits reads + every mutation. Presentation only.
 *
 * DistrictCurriculumLibrary renders the tabbed console: Library (versions,
 * review queue, publish/rollback) | Location mapping & policy (the existing
 * DistrictCurriculumConsole, unchanged) | Coverage.
 */
export default function DistrictCurriculumPage() {
  return <DistrictCurriculumLibrary />;
}
