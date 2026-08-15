import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter } from "@/components/intel/IntelChrome";
import { RoutingClient } from "@/components/model-ops/RoutingClient";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import { getModelOpsRoutingPolicies } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Routing Policy (spec 10, screen 13). Server-controlled routing only:
 * learner and parent apps cannot choose a model, and no client-supplied
 * model override exists. Policies are versioned RP-n; superseded versions
 * stay viewable read-only; the sensitive-attribute prohibition is enforced
 * in the policy SCHEMA (validator rejections render verbatim), not by
 * convention.
 */
export default async function ModelOpsRoutingPage() {
  const view = await requireConsole("model-ops-routing");
  const canManage = mayManage(view, "model-ops-routing");
  const read = await getModelOpsRoutingPolicies();
  const policies = read.data ?? [];
  const applied = policies.find((p) => p.state === "applied");

  return (
    <>
      <PageHeader
        title={applied ? `Routing policy · ${applied.policyVersion}` : "Routing policy"}
        subtitle={`${COPY.modelOps.routingNoOverride} Model identity is an operations concern; learning continuity is the learner-facing concern.`}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Policies", value: read.data == null ? null : String(policies.length) },
          {
            label: "Applied",
            value: read.data == null ? null : String(policies.filter((p) => p.state === "applied").length),
            tone: "ok",
            foot: applied?.appliedBy ? `by ${applied.appliedBy}` : undefined,
          },
          {
            label: "Drafts",
            value: read.data == null ? null : String(policies.filter((p) => p.state === "draft").length),
            tone: "info",
          },
          {
            label: "Rules in applied policy",
            value: read.data == null ? null : String(applied?.rules.length ?? 0),
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <RoutingClient
        initial={read}
        canManage={canManage}
        role={modelOpsRoleFor(view.role)}
        operator={operatorOf(view)}
      />

      <section className="mt-4 rounded-[20px] border border-red-200 bg-red-50 p-5">
        <h2 className="text-[12.5px] font-extrabold uppercase tracking-[0.06em] text-red-800">
          {COPY.modelOps.routingProhibitedHeading}
        </h2>
        <p className="mt-1.5 text-[12.5px] font-semibold leading-relaxed text-red-800">
          {COPY.modelOps.routingProhibitedBody} This console shows the validator&apos;s rejection
          verbatim from the server; the client additionally mirrors the closed predicate allowlist.
        </p>
      </section>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            {applied?.appliedBy
              ? COPY.modelOps.routingAppliedFooter(
                  applied.policyVersion,
                  applied.appliedBy,
                  applied.appliedAt ? applied.appliedAt.slice(0, 10) : null,
                )
              : COPY.modelOps.routingNoAppliedFooter}
            {" · draft/apply: ML Platform + Platform Super Admin."}
          </span>
          <span>IEP task classes never name a specialist route — validator-enforced.</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
