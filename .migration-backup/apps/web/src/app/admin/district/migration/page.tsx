import { MigrationCenter } from "@/components/iep-canonical/MigrationCenter";

/**
 * `/admin/district/migration` — design_handoff_iep_agent
 * `01-information-architecture.md` "Migration" district-scope route (vendor
 * migration runs + receipts). Role gating and the enterprise-mode deployment
 * gate are enforced by `app/admin/district/layout.tsx`; `listMigrationRuns`
 * additionally re-checks DISTRICT_ADMIN/PLATFORM_ADMIN server-side
 * (`services/iep-svc/src/routes/migration.ts`).
 */
export default function MigrationCenterPage() {
  return <MigrationCenter />;
}
