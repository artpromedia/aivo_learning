import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readCurriculumSource } from "@/lib/platform-api/server";
import { CurriculumMappingsClient } from "./CurriculumMappingsClient";

/**
 * Curriculum mappings console. curriculum-svc owns the catalogue (ADR 0040);
 * admin-svc proxies jurisdiction CRUD to its authoring API and the resolver,
 * triggering a catalogue reload after each write. PLATFORM_ADMIN-gated and
 * audited on admin_audit_log. Writes persist + drive resolution only when
 * curriculum-svc runs with CURRICULUM_PERSISTENCE=postgres (banner in the UI).
 */
export default async function CurriculumMappingsPage() {
  const session = await requireConsole("curriculum-mappings");
  const canManage = mayManage(session, "curriculum-mappings");
  // The stat strip reads the catalogue summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time.
  const src = await readCurriculumSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const us = rows.filter((r) => r.country === "US").length;
  const intl = rows.length - us;
  const frameworks = new Set(rows.map((r) => r.frameworkCode).filter(Boolean)).size;

  return (
    <>
      <PageHeader
        title="Curriculum mappings"
        subtitle="Location → standards framework. Map countries, regions, and ZIP codes to the jurisdiction and curriculum a learner receives."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Mappings", value: v(rows.length) },
          { label: "US districts", value: v(us) },
          { label: "International", value: v(intl), tone: intl > 0 ? "ok" : "neutral" },
          { label: "Frameworks", value: v(frameworks) },
        ]}
      />
      <CurriculumMappingsClient canManage={canManage} />
    </>
  );
}
