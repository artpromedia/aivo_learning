import { getTranslations } from "next-intl/server";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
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
  const copy = await getTranslations("paA.curriculumMappings");
  const session = await requireConsole("curriculum-mappings");
  const canManage = mayManage(session, "curriculum-mappings");
  const src = await readCurriculumSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const us = rows.filter((r) => r.country === "US").length;
  const intl = rows.filter((row) => row.country && row.country !== "US").length;
  const locationKnown = rows.every((row) => row.country);
  const frameworksKnown = rows.every((row) => row.frameworkCode);
  const frameworks = new Set(rows.map((r) => r.frameworkCode).filter(Boolean)).size;

  return (
    <>
      <PageHeader
        title={copy("curriculumMappings")}
        subtitle={canManage ? copy("locationStandardsFrameworkMapCountriesRegionsAnd") : undefined}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={SOURCE_IDS.curriculumJurisdictions}
        provenance={src}
        items={[
          { label: copy("mappings"), value: v(rows.length) },
          { label: copy("uSDistricts"), value: locationKnown ? v(us) : null },
          { label: copy("international"), value: locationKnown ? v(intl) : null, tone: intl > 0 ? "ok" : "neutral" },
          { label: copy("frameworkAliases"), value: frameworksKnown ? v(frameworks) : null },
        ]}
      />
      <CurriculumMappingsClient canManage={canManage} />
    </>
  );
}
