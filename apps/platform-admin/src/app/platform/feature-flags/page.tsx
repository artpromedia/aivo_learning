import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader, Button } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getFeatureFlags } from "@/lib/platform-api/server";
import { FeatureFlagsClient } from "./FeatureFlagsClient";

export default async function FeatureFlagsPage() {
  const session = await requireConsole("feature-flags");
  const canManage = mayManage(session, "feature-flags");
  const rows = await getFeatureFlags();

  const enabled = rows.filter((r) => r.enabled).length;
  const disabled = rows.filter((r) => !r.enabled).length;
  const global = rows.filter((r) => r.scope === "global").length;

  return (
    <>
      <PageHeader
        title="Feature flags"
        subtitle="Global flags. Writes require step-up."
        actions={canManage ? <Button>New flag</Button> : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Flags", value: String(rows.length) },
          { label: "Enabled", value: String(enabled), tone: "ok" },
          { label: "Disabled", value: String(disabled), tone: "neutral" },
          { label: "Global", value: String(global) },
        ]}
      />
      <FeatureFlagsClient rows={rows} canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
