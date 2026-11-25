import { getTranslations } from "next-intl/server";
import { CONTENT_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readContentLifecycleSource } from "@/lib/platform-api/content-lifecycle-server";
import { ContentClient } from "./ContentClient";
import { ContentActionLoop } from "./ContentActionLoop";
import { ContentQualificationNotice } from "./ContentQualificationNotice";
import { readTutorCoverage } from "@/lib/platform-api/tutor-release-evidence-server";

/**
 * /platform/content — read-only global content console. Follows the tenants
 * template: server page (auth + fetch) → StatStrip + PageHeader → client island.
 */
export default async function ContentPage({
  searchParams = Promise.resolve({}),
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
} = {}) {
  const { tab } = await searchParams;
  const copy = await getTranslations("paA.content");
  const session = await requireConsole("content");
  const canManage = mayManage(session, "content");
  const [src, coverage] = await Promise.all([
    readContentLifecycleSource(),
    readTutorCoverage(),
  ]);
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const published = rows.filter((r) => r.lifecycle === "Published").length;
  const unknown = rows.filter((r) => r.lifecycle === "Unknown").length;
  const draft = rows.filter((r) => r.lifecycle === "Draft").length;

  return (
    <>
      {/* Pack creation is the client island's "Import pack…" flow (validate →
          persisted import via content-cms) — the header carries no server-side
          CTA because the dialog needs client state. */}
      <PageHeader
        title={copy("globalContent")}
        subtitle={copy("cMSLifecycleRecordsPublicationIsNotRuntime")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={CONTENT_SOURCE_IDS.packs}
        provenance={src}
        items={[
          {
            label: copy("cMSPacks"),
            value: v(rows.length),
            foot: copy("notRuntimeInventory"),
          },
          { label: copy("publishedCMSOnly"), value: v(published), foot: copy("notRuntimeDiscovery") },
          { label: copy("unknownLifecycle"), value: v(unknown), tone: "warn" },
          { label: copy("draft"), value: v(draft), tone: "neutral" },
        ]}
      />
      <ContentClient canManage={canManage} actorId={session.operatorId} source={src} inReview={tab === "In review"} />
      <ContentQualificationNotice />
      <ContentActionLoop coverage={coverage} />
    </>
  );
}
