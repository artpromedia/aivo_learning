"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/primitives";
import { ChartDataTable } from "@/components/ui/charts";
import {
  revocationsSchema, tenantSchema, providerTenantsSchema, previewSchema, outcomesSchema, auditSchema, connectionLogsSchema,
} from "@/lib/platform-api/cross-service-reads";

type Kind = "revocations" | "tenant" | "provider" | "preview" | "outcomes" | "audit" | "connectionLogs";
/** Every field `auditSchema` keeps on an audit item's `details`, in display order. */
const AUDIT_DETAIL_KEYS = [
  "action", "reason", "paused", "killSwitch", "fromStage", "toStage", "fromRollout", "toRollout",
  "toolId", "disabled", "incidentId", "title", "traceIds", "secondApprover",
] as const;
export function CrossServiceEvidence({ kind, data }: { kind: Kind; data: unknown }) {
  const t = useTranslations("crossServiceReads");
  const format = useFormatter();
  const missing = t("fields.notRecorded");
  const trField = (key: string, fallback: string) =>
    t.has(`fields.${key}`) ? t(`fields.${key}`) : fallback;
  const date = (value: string | null) => value
    ? format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }) : missing;
  const number = (value: number | null | undefined) => value == null ? missing : format.number(value);
  const field = (key: string) => t(`fields.${key}`);
  const table = (title: string, columns: string[], rows: ReactNode[][]) => (
    <div className="min-w-0 overflow-x-auto">
      <ChartDataTable caption={t.has(title) ? t(title) : title} disclosureLabel={t.has(title) ? t(title) : title} headerTextClassName="text-xs" open
        columns={columns.map((c) => trField(c, c))} rows={rows} emptyLabel={t("fields.empty")} />
      {!rows.length ? <p className="mt-2 text-sm">{t("fields.empty")}</p> : null}
    </div>
  );
  const pill = (value: string) => {
    const tone = ["connected", "operational", "fresh", "completed", "succeeded"].includes(value) ? "ok"
      : ["error", "major_outage", "critical", "major", "failed"].includes(value) ? "danger"
      : ["degraded", "stale", "degraded_performance", "partial_outage", "never_synced", "minor", "partial"].includes(value) ? "warn" : "neutral";
    return <Badge tone={tone}>{t.has(`states.${value}`) ? t(`states.${value}`) : t("states.unknown")}</Badge>;
  };
  const actor = (role: string | null) => <span>{t("fields.actorUnknown")}{role ? <> · {role}</> : null}</span>;
  const times = (readAt: string, sourceAsOf?: string | null) => <dl className="flex flex-wrap gap-4 text-xs">
    <div><dt className="font-bold">{field("readAt")}</dt><dd>{date(readAt)}</dd></div>
    {sourceAsOf !== undefined ? <div><dt className="font-bold">{field("sourceAsOf")}</dt><dd>{date(sourceAsOf)}</dd></div> : null}
  </dl>;
  const paging = (total: number | null, nextCursor: string | null, truncated = false) => <p className="text-xs">
    {total != null ? `${t("fields.total", { count: total })} ` : ""}{nextCursor ? t("fields.more") : null} {truncated ? t("fields.truncated") : null}
  </p>;

  if (kind === "revocations") {
    const parsed = revocationsSchema.safeParse(data);
    if (!parsed.success) return <p role="status">{t("unavailable")}</p>;
    const value = parsed.data;
    return <div className="space-y-3">
      {table("revocations", ["revokedAt", "actor", "consentId", "sessionId", "reason"], value.items.map((item) => [
        date(item.consent.revokedAt), actor(item.actorRole), item.consent.id,
        item.sessions.length ? item.sessions.map((session) => session.id).join(", ") : missing, item.reason ?? missing,
      ]))}
      {times(value.readAt)}{paging(value.total, value.nextCursor)}
    </div>;
  }
  if (kind === "tenant") {
    const parsed = tenantSchema.safeParse(data);
    if (!parsed.success) return <p role="status">{t("unavailable")}</p>;
    const value = parsed.data;
    return <div className="space-y-3">
      <p className="text-sm font-bold">{value.tenant.name} · {value.tenant.id}</p>
      <p className="text-sm">{field("connections")}: {number(value.summary.connections)} {pill(value.summary.health)}</p>
      {table("tenant", ["connection", "providerId", "status", "health", "freshness", "lastSync", "lastSuccess"], value.items.map((item) => [
        item.connectionId, item.providerId, pill(item.status), pill(item.health), pill(item.freshness), date(item.lastSyncAt), date(item.lastSuccessfulSyncAt),
      ]))}
      {times(value.readAt, value.sourceAsOf)}{paging(value.total, value.nextCursor, value.truncated)}
    </div>;
  }
  if (kind === "provider") {
    const parsed = providerTenantsSchema.safeParse(data);
    if (!parsed.success) return <p role="status">{t("unavailable")}</p>;
    const value = parsed.data;
    return <div className="space-y-3">
      <p className="text-sm font-bold">{value.providerId}</p>
      {table("provider", ["tenantName", "tenantId", "connections", "health", "fresh", "stale", "neverSynced", "notTracked", "lastSync", "lastSuccess"], value.items.map((item) => [
        item.tenantName, item.tenantId, number(item.connections), pill(item.health),
        number(item.freshCount), number(item.staleCount), number(item.neverSyncedCount), number(item.notTrackedCount),
        date(item.lastSyncAt), date(item.lastSuccessfulSyncAt),
      ]))}
      {times(value.readAt, value.sourceAsOf)}{paging(value.total, value.nextCursor, value.truncated)}
    </div>;
  }
  if (kind === "connectionLogs") {
    const parsed = connectionLogsSchema.safeParse(data);
    if (!parsed.success) return <p role="status">{t("unavailable")}</p>;
    const value = parsed.data;
    return <div className="space-y-3">
      <p className="text-xs font-mono text-slate-600">{value.connectionId} · {value.providerId} · {value.source}</p>
      {value.reauthRequired ? (
        <p role="status" className="text-xs font-bold text-amber-800">
          {trField("reauthRequired", "District reauthorization required")}
          {value.remediationOwner ? ` (${value.remediationOwner})` : ""}
        </p>
      ) : null}
      {table("connectionLogs", ["at", "action", "status", "synced", "failed", "detail"], value.items.map((item) => [
        date(item.startedAt),
        item.syncType,
        pill(item.status),
        number(item.recordsSynced),
        number(item.recordsFailed),
        item.errorSummaries.map((error) => error.summary).join("; ") || missing,
      ]))}
      {times(value.readAt)}{paging(null, value.nextCursor)}
    </div>;
  }
  if (kind === "preview") {
    const parsed = previewSchema.safeParse(data);
    if (!parsed.success) return <p role="status">{t("unavailable")}</p>;
    const value = parsed.data;
    return <div className="space-y-3">
      <p className="text-sm">{field("overall")}: {pill(value.page.overall)}</p>
      {table("fields.components", ["name", "group", "status"], value.page.components.map((item) => [item.name, item.group ?? missing, pill(item.status)]))}
      <h3 className="text-sm font-bold">{field("activeIncidents")}</h3>
      {table("fields.activeIncidents", ["title", "status", "impact", "updatedAt"], value.page.activeIncidents.map((item) => [item.title, pill(item.lifecycle), pill(item.impact), date(item.updatedAt)]))}
      <h3 className="text-sm font-bold">{field("recentIncidents")}</h3>
      {table("fields.recentIncidents", ["title", "impact", "resolvedAt"], value.page.recentIncidents.map((item) => [item.title, pill(item.impact), date(item.resolvedAt)]))}
      <h3 className="text-sm font-bold">{field("maintenance")}</h3>
      {table("fields.maintenance", ["title", "status", "from", "to"], value.page.upcomingMaintenances.map((item) => [item.title, pill(item.state), date(item.scheduledStart), date(item.scheduledEnd)]))}
      <p className="text-xs">{field("generatedAt")}: {date(value.page.generatedAt)} · {t("fields.cache", { seconds: value.publicCache.maxAgeSeconds })}</p>
      {times(value.readAt, value.sourceAsOf)}
    </div>;
  }
  if (kind === "outcomes") {
    const parsed = outcomesSchema.safeParse(data);
    if (!parsed.success) return <p role="status">{t("unavailable")}</p>;
    const value = parsed.data;
    const latency = (ms: number | null) => ms === null ? missing : t("fields.milliseconds", { value: format.number(ms) });
    return <div className="space-y-3">
      <p className="text-sm">{value.tutorKey} · {date(value.window.from)} – {date(value.window.to)}</p>
      {value.note === "no_traffic" ? <p className="text-sm">{field("noTraffic")}</p> : null}
      {table("outcomes", ["metric", "value"], [
        ...(["turns", "accepted", "fallback", "rejected", "skipped"] as const).map((key) => [field(key), number(value.totals[key])]),
        ...(["accepted", "fallback", "rejected"] as const).map((key) => [t("fields.rate", { label: field(key) }), format.number(value.rates[key], { style: "percent", maximumFractionDigits: 2 })]),
        [field("avgMs"), latency(value.latency.avgMs)], [field("p95Ms"), latency(value.latency.p95Ms)],
      ])}
      {table("fields.servingModes", ["mode", "turns"], Object.entries(value.servingModes).map(([mode, count]) => [mode, number(count)]))}
      {table("fields.fallbackReasons", ["reason", "turns"], value.topFallbackReasons.map((item) => [item.reason, number(item.count)]))}
      {table("fields.rejectionReasons", ["reason", "turns"], value.topRejectionReasons.map((item) => [item.reason, number(item.count)]))}
      {table("fields.byDay", ["day", "turns", "accepted", "fallback", "rejected"], value.byDay.map((item) => [
        format.dateTime(new Date(item.day + "T00:00:00Z"), { dateStyle: "medium", timeZone: "UTC" }),
        number(item.turns), number(item.accepted), number(item.fallback), number(item.rejected),
      ]))}
      <p className="text-xs">{field("basis")}: {value.basis}</p>
      {times(value.readAt, value.sourceAsOf)}
    </div>;
  }
  const parsed = auditSchema.safeParse(data);
  if (!parsed.success) return <p role="status">{t("unavailable")}</p>;
  const value = parsed.data;
  const detail = (details: typeof value.items[number]["details"]) => {
    // The schema strips unknown fields, so these are the only keys a detail
    // can carry; iterating the declared list keeps the label lookup finite.
    const present = AUDIT_DETAIL_KEYS.filter((detailKey) => details[detailKey] !== undefined);
    return <dl className="space-y-1">
      {present.map((detailKey) => {
        const item = details[detailKey];
        return <div key={detailKey}>
          <dt className="font-bold">{t(`details.${detailKey}`)}</dt>
          <dd>{typeof item === "boolean" ? field(item ? "yes" : "no") : Array.isArray(item) ? item.join(", ") || missing : item ?? missing}</dd>
        </div>;
      })}
      {!present.length ? missing : null}
    </dl>;
  };
  return <div className="space-y-3">
    {table("audit", ["at", "actor", "action", "detail"], value.items.map((item) => [
      date(item.at), actor(item.callerRole), item.details.action ?? item.event, detail(item.details),
    ]))}
    {times(value.readAt)}{paging(value.total, value.nextCursor)}
  </div>;
}
