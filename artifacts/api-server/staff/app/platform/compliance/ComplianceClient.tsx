import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/primitives";
import {
  classifyComplianceControl,
  complianceControlTone,
  GUARD_DEPENDENCY,
  type WireComplianceControl,
} from "@/lib/platform-api/compliance-evidence";
import type { OverviewSourceResult } from "@/lib/platform-api/types";

export async function ComplianceControlRow({
  control,
  now,
}: {
  control: WireComplianceControl;
  now: number;
}) {
  const t = await getTranslations("platformB.complianceWork");
  const evidence = classifyComplianceControl(control, now);
  const runbook =
    control.runbook && /^https?:\/\//i.test(control.runbook)
      ? control.runbook
      : null;
  const reported: Record<string, string> = {
    pass: t("reported.pass"),
    warn: t("reported.warn"),
    fail: t("reported.fail"),
    unknown: t("unknown"),
  };
  const level: Record<string, string> = {
    verified: t("verified"),
    observed: t("observed"),
    configured: t("configured"),
    stale: t("stale"),
    unknown: t("unknown"),
  };
  const basis = evidence.evidenceLevel === "configured"
    ? t("basis.configured")
    : evidence.evidenceLevel === "unknown"
      ? t("basis.unknown")
      : t("basis.serverState", { state: level[evidence.evidenceLevel] ?? t("unknown") });
  return (
    <li className="space-y-2 rounded-xl border border-plane-200 bg-plane-50 p-4">
      <h3 className="font-bold text-ink">{control.label}</h3>
      <p>
        {control.category ?? t("control")} · {t("reportedLabel")}:{" "}
        <strong>{reported[evidence.reported] ?? t("unknown")}</strong>
      </p>
      <Badge tone={complianceControlTone(evidence)}>
        {t("evidenceLevel", { level: level[evidence.evidenceLevel] ?? t("unknown") })}
      </Badge>
      <p>{basis}</p>
      {control.evidence ? <p>{t("probeDetail", { detail: control.evidence })}</p> : null}
      <p>
        {evidence.source} · {t("checkedAt", { date: evidence.checkedAt ?? t("unknown") })}
      </p>
      <p>{t("candidateNotBound")}</p>
      <p>{t("dependencyLabel")}: {evidence.dependency}</p>
      {runbook ? (
        <a href={runbook} className="font-bold text-aivo-primary underline">
          {t("runbook")}
        </a>
      ) : null}
    </li>
  );
}

export async function ComplianceClient({
  source,
}: {
  source: OverviewSourceResult<WireComplianceControl[]>;
}) {
  const t = await getTranslations("platformB.complianceWork");
  const now = Date.parse(source.readAt);
  return (
    <section
      aria-label={t("controls")}
      className="my-6 space-y-3 text-sm"
    >
      <h2 className="text-lg font-bold text-ink">{t("controls")}</h2>
      {source.data === null ? (
        <p role="status">
          {source.state === "permission_limited"
            ? t("permissionLimited", { dependency: GUARD_DEPENDENCY })
            : t("controlsUnavailable")}
        </p>
      ) : source.data.length === 0 ? (
        <p>
          {t("noControls")}
        </p>
      ) : (
        <ul className="space-y-3">
          {source.data.map((control) => (
            <ComplianceControlRow
              key={control.id}
              control={control}
              now={now}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
