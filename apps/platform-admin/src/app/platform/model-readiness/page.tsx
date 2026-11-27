import { requireConsole } from "@/lib/auth/console";
import { Badge, Card, PageHeader } from "@/components/primitives";
import { getTranslations } from "next-intl/server";
import { readModelReadinessSource, type ModelReadinessRow } from "@/lib/platform-api/server";
import { CapacityPosture } from "./CapacityPosture";
import { ConsoleNote } from "@/components/platform-admin-b/ConsoleNote";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { StatStrip } from "@/components/ui/StatStrip";

/**
 * /platform/model-readiness — the per-tutor-model readiness matrix
 * (C2C-003), composed by model-serving-svc from the SAME deployment
 * bindings its inference gateway enforces: what this page shows is what
 * the runtime obeys.
 *
 * Honesty rules the rendering keeps:
 *  - "Never deployed" is a stated fact, not an empty row or a zero;
 *  - an unreachable registry renders as UNAVAILABLE — there is no fixture
 *    and no invented metric anywhere on this page;
 *  - `servable` is the gateway's own condition (an active canary or
 *    production binding), shown with the rollback target and the
 *    scorecard's data origin so "earned on real data" is visible
 *    (invariant 19).
 */
export default async function ModelReadinessPage() {
  const t = await getTranslations("platformB.modelReadiness");
  await requireConsole("model-readiness");
  const source = await readModelReadinessSource();

  const testBridgeActive = ["1", "true", "yes", "on"].includes(
    String(process.env.AIVO_TEST_BRIDGE_ENABLED ?? "").trim().toLowerCase(),
  );

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          testBridgeActive ? (
            <Badge tone="warn" data-testid="test-bridge-active-badge">
              Test model
            </Badge>
          ) : undefined
        }
      />
      <ConsoleNote tone="readOnly">{t("subtitle")}</ConsoleNote>
      <StatStrip
        sourceId={SOURCE_IDS.modelReadiness}
        provenance={source}
        items={[
          { label: t("models"), value: source.state === "ok" ? String(source.data?.length ?? 0) : null },
          { label: t("servable"), value: source.state === "ok" ? String((source.data ?? []).filter((row) => row.servable).length) : null },
          { label: t("neverDeployed"), value: source.state === "ok" ? String((source.data ?? []).filter((row) => row.observed === null).length) : null },
        ]}
      />
      {source.state !== "ok" && source.state !== "empty" ? (
        null
      ) : (
        <>
          <ModelMatrix rows={source.data ?? []} />
          <CapacityPosture rows={source.data ?? []} />
        </>
      )}
    </>
  );
}

async function ModelMatrix({ rows }: { rows: ModelReadinessRow[] }) {
  const t = await getTranslations("platformB.modelReadiness");
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {rows.map((row) => (
          <Card key={row.modelId}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <div className="font-mono text-sm font-semibold text-slate-800">{row.modelId}</div>
                  {row.servedBy === "test_bridge" ? (
                    <Badge tone="warn" data-testid="row-test-model-badge">
                      Test model
                    </Badge>
                  ) : null}
                </div>
                {row.observed === null ? (
                  <p className="mt-1 text-sm text-slate-500">
                    {t("neverDeployedDetail")}
                  </p>
                ) : (
                  <div className="mt-1 space-y-1 text-sm text-slate-600">
                    <p>
                      {t("stages")}: <span className="font-mono">{row.observed.stagesPresent.join(" → ") || "—"}</span>
                      {" · "}
                      {t("bindingCount", { count: row.observed.totalBindings })}
                    </p>
                    {row.observed.activeTraffic ? (
                      <p>
                        {t("serving")} <span className="font-mono">{row.observed.activeTraffic.modelVersion}</span> {t("at")}{" "}
                        <span className="font-mono">{row.observed.activeTraffic.stage}</span>
                        {` · ${t("rollback")} → `}
                        <span className="font-mono">
                          {row.observed.activeTraffic.rollbackDeploymentId ?? t("none")}
                        </span>
                      </p>
                    ) : (
                      <p>{t("noActiveTraffic")}</p>
                    )}
                    {row.observed.latestScorecard?.dataOrigin ? (
                      <p>
                        {t("scorecardOrigin")}{" "}
                        <span className="font-mono">{row.observed.latestScorecard.dataOrigin}</span>
                      </p>
                    ) : null}
                  </div>
                )}
                {row.reasonCodes.length > 0 ? (
                  <p className="mt-1 font-mono text-xs text-slate-500">{row.reasonCodes.join(", ")}</p>
                ) : null}
              </div>
              <Badge tone={row.servable ? "ok" : "neutral"}>
                {row.servable ? t("servable") : t("notServable")}
              </Badge>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
