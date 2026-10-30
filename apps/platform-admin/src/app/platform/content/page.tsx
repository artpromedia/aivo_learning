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
export default async function ContentPage() {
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
        title="Global content"
        subtitle="CMS lifecycle records — publication is not runtime discovery or curriculum qualification."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          {
            label: "CMS packs",
            value: v(rows.length),
            foot: "not runtime inventory",
          },
          { label: "Published (CMS only)", value: v(published) },
          { label: "Unknown lifecycle", value: v(unknown), tone: "warn" },
          { label: "Draft", value: v(draft), tone: "neutral" },
        ]}
      />
      <ContentQualificationNotice />
      <ContentActionLoop coverage={coverage} />
      <ContentClient canManage={canManage} source={src} />
    </>
  );
}
