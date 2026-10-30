import { Badge } from "@/components/primitives";
import {
  classifyComplianceControl,
  complianceControlTone,
  GUARD_DEPENDENCY,
  type WireComplianceControl,
} from "@/lib/platform-api/compliance-evidence";
import type { OverviewSourceResult } from "@/lib/platform-api/types";

export function ComplianceControlRow({
  control,
  now,
}: {
  control: WireComplianceControl;
  now: number;
}) {
  const evidence = classifyComplianceControl(control, now);
  const runbook =
    control.runbook && /^https?:\/\//i.test(control.runbook)
      ? control.runbook
      : null;
  return (
    <li className="space-y-2 rounded-card border border-ws-border bg-ws-surface p-4">
      <h3 className="font-bold text-ink">{control.label}</h3>
      <p>
        {control.category ?? "Control"} · Reported probe result:{" "}
        <strong>{evidence.reported}</strong>
      </p>
      <Badge tone={complianceControlTone(evidence)}>
        Evidence level: {evidence.evidenceLevel}
      </Badge>
      <p>{evidence.basis}</p>
      {control.evidence ? <p>Probe detail: {control.evidence}</p> : null}
      <p>
        {evidence.source} · Checked: {evidence.checkedAt ?? "unknown"}
      </p>
      <p>Candidate: not bound</p>
      <p>Dependency: {evidence.dependency}</p>
      {runbook ? (
        <a href={runbook} className="font-bold text-aivo-primary underline">
          Runbook
        </a>
      ) : null}
    </li>
  );
}

export function ComplianceClient({
  source,
}: {
  source: OverviewSourceResult<WireComplianceControl[]>;
}) {
  const now = Date.parse(source.readAt);
  return (
    <section
      aria-label="Compliance controls"
      className="my-6 space-y-3 text-sm"
    >
      <h2 className="text-lg font-bold text-ink">Controls</h2>
      {source.data === null ? (
        <p role="status">
          {source.state === "permission_limited"
            ? `Permission-limited: the backend refused this read. Dependency: ${GUARD_DEPENDENCY}.`
            : "Controls unavailable — the source could not be read. This is not an empty or successful result."}
        </p>
      ) : source.data.length === 0 ? (
        <p>
          No controls returned by the source. No compliance conclusion is
          available.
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
