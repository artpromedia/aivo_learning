import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readCorrectionsOverview } from "@/lib/platform-api/corrections-server";
import { CorrectionsClient } from "./CorrectionsClient";

export default async function CorrectionsPage() {
  const session = await requireConsole("corrections");
  const canManage = mayManage(session, "corrections");
  const overview = await readCorrectionsOverview();
  const incidents = overview.data;
  const count = (status: string) =>
    incidents?.filter((incident) => incident.status === status).length;

  return (
    <>
      <PageHeader
        title="Corrections"
        subtitle="Review and resolve learning-correction incidents. Impact and outcomes are reported by learning-svc."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={overview}
        items={[
          {
            label: "Identified",
            value:
              count("identified") == null ? null : String(count("identified")),
          },
          {
            label: "Impact previewed",
            value:
              count("impact_previewed") == null
                ? null
                : String(count("impact_previewed")),
          },
          {
            label: "Quarantined",
            value:
              count("quarantined") == null
                ? null
                : String(count("quarantined")),
            tone: "warn",
          },
          {
            label: "Correcting",
            value:
              count("correcting") == null ? null : String(count("correcting")),
            tone: "warn",
          },
          {
            label: "Recomputing",
            value:
              count("recomputing") == null
                ? null
                : String(count("recomputing")),
            tone: "warn",
          },
          {
            label: "Reconciling",
            value:
              count("reconciling") == null
                ? null
                : String(count("reconciling")),
            tone: "warn",
          },
          {
            label: "Closed",
            value: count("closed") == null ? null : String(count("closed")),
            tone: "ok",
          },
          {
            label: "Cancelled",
            value:
              count("cancelled") == null ? null : String(count("cancelled")),
          },
        ]}
      />
      <CorrectionsClient canManage={canManage} />
    </>
  );
}
