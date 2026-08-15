import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader, ButtonLink } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, HealthCard } from "@/components/intel/IntelChrome";
import { PrimaryModelPanel } from "@/components/model-ops/PrimaryModelPanel";
import { worstState } from "@/lib/dashboard/provenance";
import {
  getModelOpsArtifacts,
  getModelOpsAuditFeed,
  getModelOpsBakeoffs,
  getModelOpsCampaigns,
  getModelOpsCandidates,
  getModelOpsCapacity,
  getModelOpsDeployments,
  getModelOpsIncidents,
  getModelOpsManifests,
  getModelOpsRoutingPolicies,
  getModelOpsScorecards,
  getModelOpsTutorReadiness,
  isTrafficBlockingVerdict,
} from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Model Operations — Overview (spec 01, screen 01). Release posture across
 * governance, data, training, evaluation and serving: the primary-model
 * panel plus 12 per-plane posture cards, EVERY one an independent read — a
 * failed read renders Unavailable + reason code, never zero, and one plane's
 * failure never recolors a neighbour. Backends that do not exist yet
 * (capacity telemetry, incident feed) say so honestly.
 */
export default async function ModelOpsOverviewPage() {
  const view = await requireConsole("model-ops-overview");
  const canManage = mayManage(view, "model-ops-overview");
  const [
    candidates,
    bakeoffs,
    manifests,
    campaigns,
    scorecards,
    artifacts,
    deployments,
    tutors,
    routing,
    capacity,
    incidents,
    audit,
  ] = await Promise.all([
    getModelOpsCandidates(),
    getModelOpsBakeoffs(),
    getModelOpsManifests(),
    getModelOpsCampaigns(),
    getModelOpsScorecards(),
    getModelOpsArtifacts(),
    getModelOpsDeployments(),
    getModelOpsTutorReadiness(),
    getModelOpsRoutingPolicies(),
    getModelOpsCapacity(),
    getModelOpsIncidents(),
    getModelOpsAuditFeed(25),
  ]);

  const openIncidents =
    incidents.data == null ? null : incidents.data.filter((i) => i.state === "open").length;

  return (
    <>
      <PageHeader
        title="Model operations"
        subtitle="Release posture for AIVO EduCore across governance, data, training, evaluation and serving. Every card reads independently — a failed read renders Unavailable, never zero; not-run evaluations block traffic stages."
        actions={
          <>
            {canManage ? null : <ReadOnlyPill />}
            <ButtonLink href="/platform/model-ops/campaigns" variant="primary">
              New training campaign
            </ButtonLink>
          </>
        }
      />

      <StatStrip
        items={[
          {
            label: "Campaigns running",
            value:
              campaigns.data == null
                ? null
                : String(
                    campaigns.data.filter((c) => c.status === "training" || c.status === "running")
                      .length,
                  ),
            foot: "a cancelled or failed campaign never implies completion",
            tone: "info",
          },
          {
            label: "Active deployments",
            value:
              deployments.data == null
                ? null
                : String(deployments.data.filter((d) => d.active).length),
            foot: "every stage keeps a named rollback target",
            tone: "neutral",
          },
          {
            label: "Open incidents",
            value: openIncidents == null ? null : String(openIncidents),
            foot: COPY.modelOps.incidentPirRule,
            tone: openIncidents != null && openIncidents > 0 ? "danger" : "ok",
          },
          {
            label: "Tutors production-ready",
            value:
              tutors.data == null
                ? null
                : COPY.modelOps.tutorsReady(
                    tutors.data.tutors.filter((t) => t.readinessState === "production").length,
                    tutors.data.tutors.length,
                  ),
            foot: "computed from exact per-tutor states — never rounded up",
            tone: "ok",
          },
        ]}
        provenance={{
          state: worstState(campaigns.state, deployments.state, incidents.state, tutors.state),
          source: "model-serving-svc · tutor-svc · incident service",
          readAt: deployments.readAt,
        }}
      />

      <PrimaryModelPanel
        deployments={deployments}
        artifacts={artifacts}
        candidates={candidates}
        tutors={tutors}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <HealthCard
          label="Foundation candidates"
          href="/platform/model-ops/candidates"
          read={candidates}
          value={(rows) => String(rows.length)}
          foot={(rows) => {
            const approved = rows.filter((r) => r.approvalState === "approved_base").length;
            return `${approved} approved base${approved === 1 ? "" : "s"} — approval is a dated human decision`;
          }}
          tone="violet"
        />
        <HealthCard
          label="Candidate bake-offs"
          href="/platform/model-ops/bake-offs"
          read={bakeoffs}
          value={(rows) => String(rows.length)}
          foot={(rows) => {
            const running = rows.filter((r) => r.status === "running").length;
            return `${running} running — selection is a human decision with recorded rationale`;
          }}
          tone="violet"
        />
        <HealthCard
          label="Training data"
          href="/platform/model-ops/datasets"
          read={manifests}
          value={(rows) => String(rows.length)}
          foot={(rows) => {
            const approved = rows.filter((r) => r.status === "dataset_approved" || r.status === "approved").length;
            return `${approved} approved manifest${approved === 1 ? "" : "s"} — coverage floors read per tutor`;
          }}
          tone="info"
        />
        <HealthCard
          label="Training campaigns"
          href="/platform/model-ops/campaigns"
          read={campaigns}
          value={(rows) => String(rows.length)}
          foot={(rows) => {
            const running = rows.filter((r) => r.status === "training" || r.status === "running").length;
            return `${running} running — a cancelled or failed campaign never implies completion`;
          }}
          tone="info"
        />
        <HealthCard
          label="Evaluations"
          href="/platform/model-ops/evaluations"
          read={scorecards}
          value={(rows) => String(rows.length)}
          foot={(rows) => {
            const blocking = rows.filter((s) =>
              s.categories.some((c) => isTrafficBlockingVerdict(c.verdict)),
            ).length;
            return blocking > 0
              ? `${blocking} scorecard${blocking === 1 ? "" : "s"} carry blocking verdicts — not run is never neutral`
              : "no blocking verdicts on served scorecards — not run is never neutral";
          }}
          tone={(rows) =>
            rows.some((s) => s.categories.some((c) => isTrafficBlockingVerdict(c.verdict)))
              ? "danger"
              : "ok"
          }
        />
        <HealthCard
          label="Model artifacts"
          href="/platform/model-ops/artifacts"
          read={artifacts}
          value={(rows) => String(rows.length)}
          foot={(rows) => {
            const active = rows.filter((a) => a.retirementState === "active").length;
            return `${active} active — every serving response is attributable to one digest`;
          }}
          tone="neutral"
        />
        <HealthCard
          label="Deployments"
          href="/platform/model-ops/deployments"
          read={deployments}
          value={(rows) => String(rows.length)}
          foot={(rows) => {
            const prod = rows.filter((r) => r.stage === "production" && r.active).length;
            return `${prod} active in production — every stage keeps a named rollback target`;
          }}
          tone={(rows) => (rows.some((r) => r.killSwitchEngaged) ? "danger" : "ok")}
        />
        <HealthCard
          label="Tutor readiness"
          href="/platform/model-ops/tutors"
          read={tutors}
          value={(d) => {
            const ready = d.tutors.filter((t) => t.readinessState === "production").length;
            return COPY.modelOps.tutorsReady(ready, d.tutors.length);
          }}
          foot={() => "computed from exact per-tutor states — never rounded up"}
          tone="ok"
        />
        <HealthCard
          label="Routing"
          href="/platform/model-ops/routing"
          read={routing}
          value={(rows) => {
            const applied = rows.find((p) => p.state === "applied");
            return applied ? applied.policyVersion : String(rows.length);
          }}
          foot={() => "server-controlled routing only — no client model override exists"}
          tone="neutral"
        />
        <HealthCard
          label="GPU capacity & cost"
          href="/platform/model-ops/capacity"
          read={capacity}
          value={(rows) => String(rows.length)}
          foot={() => null}
          tone="neutral"
        />
        <HealthCard
          label="Incidents"
          href="/platform/model-ops/incidents"
          read={incidents}
          value={(rows) => String(rows.filter((i) => i.state === "open").length)}
          foot={(rows) => `${rows.length} on record — ${COPY.modelOps.incidentPirRule}`}
          tone={(rows) => (rows.some((i) => i.state === "open") ? "danger" : "ok")}
        />
        <HealthCard
          label="Audit & governance"
          href="/platform/model-ops/audit"
          read={audit}
          value={(d) => String(d.events.length)}
          foot={(d) =>
            d.chain.state == null
              ? COPY.modelOps.chainUnavailable
              : `chain ${d.chain.state} — records are immutable and signature-chained`
          }
          tone={(d) => (d.chain.state === "verified" ? "ok" : "neutral")}
        />
      </div>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>{COPY.modelOps.footerIndependentReads}</span>
          <span>
            “Not run” and “insufficient evidence” are blocking states for traffic stages — never
            neutral. No weighted average on this page can hide a hard safety failure.
          </span>
        </ConsoleFooter>
      </div>
    </>
  );
}
