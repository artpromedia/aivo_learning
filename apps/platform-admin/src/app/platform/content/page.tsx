import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readContentSource } from "@/lib/platform-api/server";
import { ContentClient } from "./ContentClient";

/**
 * /platform/content — read-only global content console. Follows the tenants
 * template: server page (auth + fetch) → StatStrip + PageHeader → client island.
 */
export default async function ContentPage() {
  const session = await requireConsole("content");
  const canManage = mayManage(session, "content");
  // The stat strip reads the summary server-side; the list itself is fetched
  // by the grid through the cursor endpoint one page at a time (D20).
  const src = await readContentSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const published = rows.filter((r) => r.status === "published").length;
  const inReview = rows.filter((r) => r.status === "in_review").length;
  const draft = rows.filter((r) => r.status === "draft").length;

  return (
    <>
      {/* Pack creation is the client island's "Import pack…" flow (validate →
          persisted import via content-cms) — the header carries no server-side
          CTA because the dialog needs client state. */}
      <PageHeader
        title="Global content"
        subtitle="Platform-wide content library, review, and publishing."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Items", value: v(rows.length), foot: "across the platform" },
          { label: "Published", value: v(published), tone: "ok" },
          { label: "In review", value: v(inReview), tone: "warn" },
          { label: "Draft", value: v(draft), tone: "neutral" },
        ]}
      />
      <ContentClient canManage={canManage} />
    </>
  );
}
