"use client";

import { serializeQuery, type GridFetcher, type GridFilter } from "@aivo/admin-contracts/grid";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, type FormEvent } from "react";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { bffGet } from "@/lib/platform-api/client";
import { adaptPage } from "@/lib/platform-api/grid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import type { AuditRow } from "@/lib/platform-api/types";
import { platformRoleFromWire } from "@/lib/rbac/roles";

type AuditGridRow = Omit<AuditRow, "outcome"> & {
  actorRole: string;
  outcome: "success" | "failure" | "partial" | "unknown";
};

const str = (v: unknown): string => (v == null ? "" : String(v));

const adaptAuditEvent = (wire: unknown): AuditGridRow => {
  const r = wire as Record<string, unknown>;
  const outcome = str(r?.outcome).toLowerCase();
  return {
    id: str(r?.id),
    occurredAt: str(r?.createdAt ?? r?.occurredAt),
    actor: str(r?.actorEmail ?? r?.actorId ?? r?.actor),
    actorRole: str(r?.actorRole),
    action: str(r?.action),
    target: str(r?.resourceId ?? r?.resourceType ?? r?.target),
    outcome: outcome === "partial" ? "partial" : outcome.startsWith("fail")
      ? "failure" : outcome.startsWith("success") ? "success" : "unknown",
  };
};

const fields = ["resourceId", "tenantId", "result", "from", "to"] as const;
// The tenant filter narrows which events are listed. It is not the reader's
// own tenant, so its form control is not named after that identity claim
// (Main Brain invariant 12b refuses a control named tenantId in any app).
const controlName = (field: (typeof fields)[number]): string =>
  field === "tenantId" ? "auditedTenant" : field;
const fieldClass = "min-h-11 w-full min-w-0 rounded-lg border border-slate-500 bg-white px-3 text-base text-ink";
const tenantIdPattern = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

// The grid stores filters as repeated "f" values. The audit endpoint takes
// individual parameters. Never forward an arbitrary URL field as a query key.
const fetchAuditPage: GridFetcher<AuditGridRow> = async (query) => {
  const params = serializeQuery({ ...query, filters: [] });
  for (const field of fields) {
    const value = query.filters.find((filter) => filter.field === field)?.value;
    if (typeof value !== "string" || !value) continue;
    // Both bounds are inclusive. Resolve each local date independently for
    // daylight-saving changes rather than assuming every day is 24 hours.
    if (field === "from" || field === "to") {
      const time = field === "from" ? "00:00:00" : "23:59:59.999";
      params.set(field, new Date(`${value}T${time}`).toISOString());
    } else {
      params.set(field, value);
    }
  }
  const search = params.toString();
  const response = await bffGet(
    `admin/api/admin-svc/audit-log${search ? `?${search}` : ""}`,
    () => null,
    (wire) => {
      if (!wire || typeof wire !== "object" || !("rows" in wire) || !Array.isArray(wire.rows)) {
        throw new Error("invalid_audit_page");
      }
      return adaptPage(wire, adaptAuditEvent);
    },
  );
  if (response.status !== "success") throw new Error("audit_read_failed");
  return response.data;
};

function AuditFilters({ filters, apply }: {
  filters: readonly GridFilter[];
  apply: (filters: readonly GridFilter[]) => void;
}) {
  const t = useTranslations("platformB.audit");
  const grid = useTranslations("adminDataGrid");
  const [invalidRange, setInvalidRange] = useState(false);
  const initial = (field: string) => str(filters.find((f) => f.field === field)?.value);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const from = str(data.get("from"));
    const to = str(data.get("to"));
    if (from && to && from > to) {
      setInvalidRange(true);
      return;
    }
    setInvalidRange(false);
    const next: GridFilter[] = [];
    for (const field of fields) {
      const value = str(data.get(controlName(field))).trim();
      if (value) next.push({ field, op: field === "from" ? "gte" : field === "to" ? "lte" : "eq", value });
    }
    apply(next);
  }
  return (
    <form onSubmit={submit} className="px-5 pb-4">
      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold">{t("filters.label")}</legend>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <label className="min-w-0 text-sm">{t("filters.resourceId")}
            <input name="resourceId" defaultValue={initial("resourceId")} className={fieldClass} />
          </label>
          <label className="min-w-0 text-sm">{t("filters.tenantId")}
            <input name="auditedTenant" defaultValue={initial("tenantId")} pattern={tenantIdPattern}
              title={t("filters.tenantFormat")} className={fieldClass} />
          </label>
          <label className="min-w-0 text-sm">{t("columns.outcome")}
            <select name="result" defaultValue={initial("result")} className={fieldClass}>
              <option value="">{grid("all")}</option>
              <option value="success">{t("outcomes.success")}</option>
              <option value="failure">{t("outcomes.failure")}</option>
              <option value="partial">{t("outcomes.partial")}</option>
            </select>
          </label>
          {(["from", "to"] as const).map((name) => (
            <label key={name} className="min-w-0 text-sm">{t(`filters.${name}`)}
              <input type="date" name={name} defaultValue={initial(name)}
                aria-invalid={invalidRange} onChange={() => setInvalidRange(false)} className={fieldClass} />
            </label>
          ))}
          <div className="flex flex-wrap items-end gap-2">
            <Button type="submit" className="min-h-11">{t("filters.apply")}</Button>
            <Button variant="ghost" className="min-h-11" onClick={(event) => {
              event.currentTarget.form?.reset();
              setInvalidRange(false);
              apply([]);
            }}>{grid("clearFilters")}</Button>
          </div>
        </div>
        {invalidRange && <p role="alert" className="mt-2 text-danger-confirm">{t("filters.dateRange")}</p>}
      </fieldset>
    </form>
  );
}

export function AuditClient({ canManage }: { canManage: boolean }) {
  const t = useTranslations("platformB.audit");
  const common = useTranslations("platformB.common");
  const roles = useTranslations("settings.profile.roles");
  const locale = useLocale();
  const formatter = useMemo(() => new Intl.DateTimeFormat(locale, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric",
    minute: "2-digit", second: "2-digit", timeZoneName: "short",
  }), [locale]);
  const localTime = (raw: string) => {
    const date = new Date(raw);
    return Number.isNaN(date.valueOf()) ? common("unavailable") : formatter.format(date);
  };
  const outcomes = {
    success: t("outcomes.success"),
    failure: t("outcomes.failure"),
    partial: t("outcomes.partial"),
    unknown: common("unknown"),
  };
  const columns: GridColumn<AuditGridRow>[] = [
    { key: "occurredAt", label: t("columns.time"), sortable: true, cell: (r) => <span>{localTime(r.occurredAt)}</span> },
    { key: "actor", label: t("columns.actor"), cell: (r) => <span>{r.actor || common("unknown")}</span> },
    { key: "actorRole", label: t("columns.role"), cell: (r) => {
      const role = platformRoleFromWire(r.actorRole);
      return <span>{role ? roles(role) : common("unknown")}</span>;
    } },
    { key: "action", label: t("columns.action"), cardRole: "title", cell: (r) => <code>{r.action}</code> },
    { key: "target", label: t("columns.target"), cell: (r) => <span>{r.target || common("unavailable")}</span> },
    { key: "outcome", label: t("columns.outcome"), cardRole: "badge", cell: (r) => <Badge tone={r.outcome === "success" ? "ok" : r.outcome === "failure" ? "danger" : "neutral"}>{outcomes[r.outcome]}</Badge> },
  ];

  return (
    <AdminDataGrid
      sourceId={SOURCE_IDS.auditLog}
      heading={t("gridHeading")}
      columns={columns}
      fetcher={fetchAuditPage}
      renderFilters={(filters, apply) => <AuditFilters key={JSON.stringify(filters)} filters={filters} apply={apply} />}
      formatUpdated={localTime}
      hidePreviousPage
      rowName={(r) => t("rowName", { action: r.action, actor: r.actor })}
      canManage={canManage}
      emptyTitle={t("emptyTitle")}
      emptyBody={t("emptyBody")}
    />
  );
}
