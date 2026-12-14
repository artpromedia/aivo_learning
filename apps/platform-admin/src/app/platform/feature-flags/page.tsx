import { controlPlaneEnabled } from "@/lib/control-plane";
import { rolloutGap } from "@/lib/platform-api/flag-inventory";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readFeatureFlagsSource } from "@/lib/platform-api/server";
import { FeatureFlagsClient } from "./FeatureFlagsClient";
import { getTranslations } from "next-intl/server";

export default async function FeatureFlagsPage() {
  const session = await requireConsole("feature-flags");
  const copy = await getTranslations("platformB.featureFlags");
  if (controlPlaneEnabled()) {
    // The audited inventory is available only in the verified workforce shell.
    const gap = rolloutGap();
    return (
      <>
        <PageHeader title={copy("title")} subtitle={copy("workforceRequired")} actions={<ReadOnlyPill />} />
        <section data-state={gap.state} role="status" className="rounded-xl border border-plane-200 p-5">
          {copy("rolloutGap")}
        </section>
      </>
    );
  }
  const canManage = mayManage(session, "feature-flags");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time (D20).
  const src = await readFeatureFlagsSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const enabled = rows.filter((r) => r.enabled).length;
  const disabled = rows.filter((r) => !r.enabled).length;
  const global = rows.filter((r) => r.scope === "global").length;

  return (
    <>
      {/* No "New flag" CTA: the flag catalog is code-defined (admin-svc
          rejects unknown keys with 404) — there is no create-flag backend, so
          there is no create-flag affordance. Toggling lives on each row. */}
      <PageHeader
        title={copy("title")}
        subtitle={copy("description")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: copy("flags"), value: v(rows.length) },
          { label: copy("enabled"), value: v(enabled), tone: "ok" },
          { label: copy("disabled"), value: v(disabled), tone: "neutral" },
          { label: copy("global"), value: v(global) },
        ]}
      />
      <FeatureFlagsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
