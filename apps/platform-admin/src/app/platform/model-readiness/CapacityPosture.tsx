import { Badge, Card } from "@/components/primitives";
import type { ModelReadinessRow } from "@/lib/platform-api/server";
import type { ReactNode } from "react";

const CAPACITY_ACTIONS = [
  "Dry-run plan",
  "Approved prewarm",
  "Bounded policy update",
  "Pause overflow",
  "Drain",
  "Rollback",
  "Emergency stop",
];

const UNKNOWN = "Unknown — not published";

export function CapacityPosture({ rows }: { rows: ModelReadinessRow[] }) {
  return (
    <div className="mt-8 space-y-5" data-testid="capacity-posture">
      <section aria-labelledby="capacity-posture-title" className="space-y-4">
        <div>
          <h2 id="capacity-posture-title" className="text-lg font-bold text-slate-900">
            Capacity posture
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Serving permission and signed ceilings come from readiness; capacity and cost read models are not published.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4">
          {rows.map((row, index) => (
            <section
              key={row.modelId}
              aria-labelledby={`capacity-pool-${index}-title`}
              className="min-w-0"
            >
              <Card>
                <h3
                  id={`capacity-pool-${index}-title`}
                  className="break-words font-mono text-sm font-semibold text-slate-900"
                >
                  {row.modelId}
                </h3>
                <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                  <Fact label="Serving permission">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={row.servable ? "ok" : "warn"}>{row.servable ? "Servable" : "Held"}</Badge>
                      {row.reasonCodes.length > 0 ? (
                        <span className="break-words font-mono text-xs text-slate-600">{row.reasonCodes.join(", ")}</span>
                      ) : null}
                    </div>
                  </Fact>
                  <Fact label="Signed ceiling">
                    <p className="break-words text-sm text-slate-800">
                      {row.ceiling ? `${row.ceiling.name} · max stage ${row.ceiling.maxStage}` : "None in force"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Signed — cannot be changed from this console.</p>
                  </Fact>
                  <Fact label="Rollout">
                    {row.observed?.activeTraffic ? row.observed.activeTraffic.stage : "No active traffic"}
                  </Fact>
                  <Fact label="Learner availability">
                    {row.servable ? (
                      "Unknown — capacity read model not published"
                    ) : (
                      <span>
                        Blocked
                        {row.reasonCodes.length > 0 ? ` (${row.reasonCodes.join(", ")})` : ""}
                      </span>
                    )}
                  </Fact>
                  <Fact label="Warm workers (desired · observed · ready · starting · draining · unhealthy)">
                    {UNKNOWN}
                  </Fact>
                  <Fact label="Overflow ready">{UNKNOWN}</Fact>
                  <Fact label="Queue age">{UNKNOWN}</Fact>
                  <Fact label="Admitted headroom">{UNKNOWN}</Fact>
                  <Fact label="Prewarm windows / measured lead time">{UNKNOWN}</Fact>
                  <Fact label="Last reconciliation">{UNKNOWN}</Fact>
                  <Fact label="Cost (estimated · reserved · observed · reconciled; baseline / overflow budget)">
                    {UNKNOWN}
                    <p className="mt-1 text-xs text-slate-500">
                      Estimates are not spending caps; the provider cap is not guaranteed.
                    </p>
                  </Fact>
                </dl>
              </Card>
            </section>
          ))}
        </div>
      </section>
      <section aria-labelledby="capacity-actions-title">
        <Card>
          <h2 id="capacity-actions-title" className="text-base font-bold text-slate-900">
            Capacity actions
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CAPACITY_ACTIONS.map((action) => (
              <li key={action} className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
                <span>{action}</span>
                <Badge tone="neutral">Unavailable — no server operation route yet</Badge>
              </li>
            ))}
          </ul>
          <p className="mt-4 break-words text-xs text-slate-500">
            Capacity details and actions remain unpublished: docs/handoffs/capacity-recovery-dv-gaps.md (G2/G3).
          </p>
        </Card>
      </section>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-slate-800">{children}</dd>
    </div>
  );
}
