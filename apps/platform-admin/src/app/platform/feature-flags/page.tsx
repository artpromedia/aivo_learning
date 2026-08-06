import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getFeatureFlags } from "@/lib/platform-api/server";
import { FeatureFlagsClient } from "./FeatureFlagsClient";

export default async function FeatureFlagsPage() {
  const session = await requireConsole("feature-flags");
  const canManage = mayManage(session, "feature-flags");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time (D20).
  const rows = await getFeatureFlags();

  const enabled = rows.filter((r) => r.enabled).length;
  const disabled = rows.filter((r) => !r.enabled).length;
  const global = rows.filter((r) => r.scope === "global").length;

  return (
    <>
      {/* No "New flag" CTA: the flag catalog is code-defined (admin-svc
          rejects unknown keys with 404) — there is no create-flag backend, so
          there is no create-flag affordance. Toggling lives on each row. */}
      <PageHeader
        title="Feature flags"
        subtitle="Global flags. Writes require step-up."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Flags", value: String(rows.length) },
          { label: "Enabled", value: String(enabled), tone: "ok" },
          { label: "Disabled", value: String(disabled), tone: "neutral" },
          { label: "Global", value: String(global) },
        ]}
      />
      <FeatureFlagsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
