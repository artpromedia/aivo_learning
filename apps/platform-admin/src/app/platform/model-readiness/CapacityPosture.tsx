import { Badge, Card } from "@/components/primitives";
import type { ModelReadinessRow } from "@/lib/platform-api/server";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";

const CAPACITY_ACTIONS = ["dryRun", "prewarm", "policy", "pause", "drain", "rollback", "stop"];

export async function CapacityPosture({ rows }: { rows: ModelReadinessRow[] }) {
  const t = await getTranslations("platformB.modelReadiness");
  const c = await getTranslations("platformB.modelReadiness.capacity");
  return (
    <div className="mt-8 space-y-5" data-testid="capacity-posture">
      <section aria-labelledby="capacity-posture-title" className="space-y-4">
        <div>
          <h2 id="capacity-posture-title" className="text-lg font-bold text-slate-900">
            {c("title")}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {c("subtitle")}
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
                  <Fact label={c("permission")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={row.servable ? "ok" : "warn"}>{row.servable ? t("servable") : c("held")}</Badge>
                      {row.reasonCodes.length > 0 ? (
                        <span className="break-words font-mono text-xs text-slate-600">{row.reasonCodes.join(", ")}</span>
                      ) : null}
                    </div>
                  </Fact>
                  <Fact label={c("ceiling")}>
                    <p className="break-words text-sm text-slate-800">
                      {row.ceiling ? c("ceilingValue", { name: row.ceiling.name, stage: row.ceiling.maxStage }) : c("none")}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{c("signed")}</p>
                  </Fact>
                  <Fact label={c("rollout")}>
                    {row.observed?.activeTraffic ? row.observed.activeTraffic.stage : c("noTraffic")}
                  </Fact>
                  <Fact label={c("availability")}>
                    {row.servable ? (
                      c("availabilityUnknown")
                    ) : (
                      <span>
                        {c("blocked")}
                        {row.reasonCodes.length > 0 ? ` (${row.reasonCodes.join(", ")})` : ""}
                      </span>
                    )}
                  </Fact>
                  <Fact label={c("workers")}>
                    {c("unknown")}
                  </Fact>
                  <Fact label={c("overflow")}>{c("unknown")}</Fact>
                  <Fact label={c("queueAge")}>{c("unknown")}</Fact>
                  <Fact label={c("headroom")}>{c("unknown")}</Fact>
                  <Fact label={c("prewarm")}>{c("unknown")}</Fact>
                  <Fact label={c("reconciliation")}>{c("unknown")}</Fact>
                  <Fact label={c("cost")}>
                    {c("unknown")}
                    <p className="mt-1 text-xs text-slate-500">
                      {c("costNote")}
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
            {c("actionsTitle")}
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CAPACITY_ACTIONS.map((action) => (
              <li key={action} className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
                <span>{c(`actions.${action}`)}</span>
                <Badge tone="neutral">{c("unavailable")}</Badge>
              </li>
            ))}
          </ul>
          <p className="mt-4 break-words text-xs text-slate-500">
            {c("gap", { gap: "docs/handoffs/capacity-recovery-dv-gaps.md (G2/G3)" })}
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
