"use client";

import { useState } from "react";
import { CrossServiceRead } from "@/components/platform-admin-b/CrossServiceRead";
import { useRouter } from "next/navigation";
import { Badge, Button, Card } from "@/components/primitives";
import { useFormatter, useTranslations } from "next-intl";
import {
  createStatusIncident,
  postStatusIncidentUpdate,
  scheduleStatusMaintenance,
  setStatusComponentStatus,
  setStatusIncidentLifecycle,
} from "@/lib/platform-api";
import type { Result } from "@/lib/platform-api/types";
import {
  COMPONENT_STATUSES,
  INCIDENT_IMPACTS,
  type StatusComponentRow,
  type StatusIncidentRow,
  type StatusMaintenanceRow,
} from "@/lib/platform-api/status-page";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

const STATUS_TONE: Record<string, "ok" | "warn" | "danger" | "info" | "neutral"> = {
  operational: "ok",
  degraded_performance: "warn",
  partial_outage: "warn",
  major_outage: "danger",
  under_maintenance: "info",
};
const LIFECYCLE_TONE: Record<string, "ok" | "warn" | "danger" | "info" | "neutral"> = {
  investigating: "danger",
  identified: "warn",
  monitoring: "info",
  resolved: "ok",
};
/** Forward-only lifecycle steps offered from each state (matches the service). */
const NEXT_LIFECYCLE: Record<string, string[]> = {
  investigating: ["identified", "monitoring", "resolved"],
  identified: ["monitoring", "resolved"],
  monitoring: ["resolved"],
  resolved: [],
};

const fmt = (iso: string | null) => (iso ? iso.replace("T", " ").slice(0, 16) + " UTC" : "—");

/**
 * Interactive island for /platform/status. Every mutation goes browser → BFF →
 * status-page-svc (which authorizes each operation and audits it); on success
 * the router refreshes so the server-read sources re-render the REAL store —
 * nothing is optimistically invented client-side. `null` rows mean the feed
 * was unavailable; that is stated, never rendered as an empty healthy list.
 */
export function StatusPageClient({
  canManage,
  canManageIncidents = canManage,
  components,
  incidents,
  maintenances,
}: {
  canManage: boolean;
  /** Declaring incidents, changing their lifecycle and posting public updates. */
  canManageIncidents?: boolean;
  components: StatusComponentRow[] | null;
  incidents: StatusIncidentRow[] | null;
  maintenances: StatusMaintenanceRow[] | null;
}) {
  const t = useTranslations("platformB.status");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<Result<unknown>>) {
    setBusy(true);
    setError(null);
    const res = await action();
    setBusy(false);
    if (res.status === "error") {
      setError(res.error);
      return false;
    }
    router.refresh();
    return true;
  }

  const active = (incidents ?? []).filter((i) => i.lifecycle !== "resolved");
  const resolved = (incidents ?? []).filter((i) => i.lifecycle === "resolved");

  return (
    <div className="space-y-6">
      <CrossServiceRead kind="preview" />
      {error ? (
        <Card className="border-red-200 bg-red-50">
          <p className="text-sm font-semibold text-red-800">{t("mutationRefused", { reason: error })}</p>
        </Card>
      ) : null}

      <ComponentsSection
        components={components}
        canManage={canManage}
        busy={busy}
        onSetStatus={(id, status) => run(() => setStatusComponentStatus(id, status))}
      />

      <IncidentsSection
        active={active}
        resolved={resolved}
        unavailable={incidents === null}
        components={components ?? []}
        canManage={canManageIncidents}
        busy={busy}
        onCreate={(input) => run(() => createStatusIncident(input))}
        onTransition={(id, lifecycle, message) => run(() => setStatusIncidentLifecycle(id, lifecycle, message))}
        onPostUpdate={(id, body) => run(() => postStatusIncidentUpdate(id, body))}
      />

      <MaintenanceSection
        maintenances={maintenances}
        components={components ?? []}
        canManage={canManage}
        busy={busy}
        onSchedule={(input) => run(() => scheduleStatusMaintenance(input))}
      />
    </div>
  );
}

function Unavailable({ what }: { what: "components" | "incidents" | "maintenance" }) {
  const t = useTranslations("platformB.status");
  return <p role="status" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{t(`readFailure.${what}`)}</p>;
}

// ── Components ─────────────────────────────────────────────────────────────

function ComponentsSection({
  components,
  canManage,
  busy,
  onSetStatus,
}: {
  components: StatusComponentRow[] | null;
  canManage: boolean;
  busy: boolean;
  onSetStatus: (id: string, status: string) => Promise<boolean>;
}) {
  const t = useTranslations("platformB.status");
  const [pending, setPending] = useState<Record<string, string>>({});
  return (
    <Card>
      <h2 className="font-heading text-lg font-semibold text-ink">{t("components.title")}</h2>
      <p className="mt-1 text-sm text-slate-500">
        {t("components.description")}
      </p>
      <div className="mt-4 space-y-2.5">
        {components === null ? (
          <Unavailable what="components" />
        ) : components.length === 0 ? (
          <p className="text-sm text-slate-500">{t("components.empty")}</p>
        ) : (
          components.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-plane-200 px-4 py-3"
            >
              <div>
                <div className="text-sm font-semibold text-slate-800">{c.name}</div>
                <div className="text-xs text-slate-500">
                  {c.group || t("ungrouped")} · <span className="font-mono">{c.id}</span>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Badge tone={STATUS_TONE[c.effectiveStatus] ?? "neutral"}>{t(`labels.${c.effectiveStatus}`)}</Badge>
                {canManage ? (
                  <>
                    <select
                      aria-label={t("components.setStatus", { name: c.name })}
                      value={pending[c.id] ?? c.status}
                      onChange={(e) => setPending((p) => ({ ...p, [c.id]: e.target.value }))}
                      className="rounded-xl border border-plane-200 px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                    >
                      {COMPONENT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {t(`labels.${s}`)}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="secondary"
                      disabled={busy || (pending[c.id] ?? c.status) === c.status}
                      onClick={() => void onSetStatus(c.id, pending[c.id] ?? c.status)}
                    >
                      {t("apply")}
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

// ── Incidents ──────────────────────────────────────────────────────────────

function ComponentPicker({
  components,
  selected,
  onToggle,
}: {
  components: StatusComponentRow[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  const t = useTranslations("platformB.status");
  if (components.length === 0) {
    return <p className="mt-1 text-xs text-slate-500">{t("components.noneToAttach")}</p>;
  }
  return (
    <div className="mt-1 flex flex-wrap gap-2">
      {components.map((c) => (
        <label
          key={c.id}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-plane-200 px-3 py-1.5 text-xs text-slate-700 has-[:checked]:border-aivo-primary has-[:checked]:bg-aivo-primary/5"
        >
          <input
            type="checkbox"
            checked={selected.includes(c.id)}
            onChange={() => onToggle(c.id)}
            className="accent-aivo-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
          {c.name}
        </label>
      ))}
    </div>
  );
}

function IncidentsSection({
  active,
  resolved,
  unavailable,
  components,
  canManage,
  busy,
  onCreate,
  onTransition,
  onPostUpdate,
}: {
  active: StatusIncidentRow[];
  resolved: StatusIncidentRow[];
  unavailable: boolean;
  components: StatusComponentRow[];
  canManage: boolean;
  busy: boolean;
  onCreate: (input: { title: string; impact: string; affectedComponentIds: string[]; message?: string }) => Promise<boolean>;
  onTransition: (id: string, lifecycle: string, message?: string) => Promise<boolean>;
  onPostUpdate: (id: string, body: string) => Promise<boolean>;
}) {
  const t = useTranslations("platformB.status");
  const format = useFormatter();
  const componentNames = new Map(components.map((c) => [c.id, c.name?.trim()]));
  const [title, setTitle] = useState("");
  const [impact, setImpact] = useState("minor");
  const [componentIds, setComponentIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [updateDrafts, setUpdateDrafts] = useState<Record<string, string>>({});

  return (
    <Card>
      <h2 className="font-heading text-lg font-semibold text-ink">{t("incidents.title")}</h2>
      <p className="mt-1 text-sm text-slate-500">
        {t("incidents.description")}
      </p>

      <div className="mt-4 space-y-3">
        {unavailable ? (
          <Unavailable what="incidents" />
        ) : active.length === 0 ? (
          <p className="text-sm text-slate-500">{t("incidents.empty")}</p>
        ) : (
          active.map((i) => (
            <div key={i.id} className="rounded-xl border border-plane-200 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-slate-800">{i.title}</span>
                  <span className="ml-2 font-mono text-xs text-slate-500">{i.id}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={LIFECYCLE_TONE[i.lifecycle] ?? "neutral"}>{t(`labels.${i.lifecycle}`)}</Badge>
                  <Badge tone="neutral">
                    {t("incidents.impact")} · {t(i.impact === "none" ? "none" : `impacts.${i.impact}`)}
                  </Badge>
                </div>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {t("incidents.components")} · {i.affectedComponentIds.length
                  ? format.list(i.affectedComponentIds.map((id) => componentNames.get(id) || t("stats.unavailable")))
                  : t("none")}
                {" · "}<time dateTime={i.createdAt}>{fmt(i.createdAt)}</time>
              </p>
              {canManage ? (
                <div className="mt-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {(NEXT_LIFECYCLE[i.lifecycle] ?? []).map((next) => (
                      <Button
                        key={next}
                        variant={next === "resolved" ? "primary" : "secondary"}
                        disabled={busy}
                        onClick={() => void onTransition(i.id, next)}
                      >
                        {t("incidents.mark", { status: t(`labels.${next}`) })}
                      </Button>
                    ))}
                  </div>
                  <div className="flex items-end gap-2">
                    <label className="grow text-xs font-semibold text-slate-600">
                      {t("incidents.postUpdate")}
                      <input
                        value={updateDrafts[i.id] ?? ""}
                        onChange={(e) => setUpdateDrafts((d) => ({ ...d, [i.id]: e.target.value }))}
                        placeholder={t("incidents.updatePlaceholder")}
                        className={FIELD}
                      />
                    </label>
                    <Button
                      variant="secondary"
                      disabled={busy || !(updateDrafts[i.id] ?? "").trim()}
                      onClick={async () => {
                        if (await onPostUpdate(i.id, (updateDrafts[i.id] ?? "").trim())) {
                          setUpdateDrafts((d) => ({ ...d, [i.id]: "" }));
                        }
                      }}
                    >
                      {t("post")}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>

      {canManage && !unavailable ? (
        <div className="mt-5 rounded-xl border border-plane-200 bg-plane-50/50 px-4 py-4">
          <h3 className="text-sm font-semibold text-slate-800">{t("incidents.declare")}</h3>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600">
              {t("titleLabel")}
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("incidents.titlePlaceholder")} className={FIELD} />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              {t("impactLabel")}
              <select value={impact} onChange={(e) => setImpact(e.target.value)} className={FIELD}>
                {INCIDENT_IMPACTS.map((v) => (
                  <option key={v} value={v}>
                    {t(v === "none" ? "none" : `impacts.${v}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-2 text-xs font-semibold text-slate-600">
            {t("incidents.affectedComponents")}
            <ComponentPicker
              components={components}
              selected={componentIds}
              onToggle={(id) =>
                setComponentIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
              }
            />
          </div>
          <label className="mt-2 block text-xs font-semibold text-slate-600">
            {t("incidents.initialUpdate")}
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("incidents.initialUpdatePlaceholder")}
              className={FIELD}
            />
          </label>
          <div className="mt-3">
            <Button
              disabled={busy || !title.trim()}
              onClick={async () => {
                const ok = await onCreate({
                  title: title.trim(),
                  impact,
                  affectedComponentIds: componentIds,
                  ...(message.trim() ? { message: message.trim() } : {}),
                });
                if (ok) {
                  setTitle("");
                  setImpact("minor");
                  setComponentIds([]);
                  setMessage("");
                }
              }}
            >
              {t("incidents.declare")}
            </Button>
          </div>
        </div>
      ) : null}

      {resolved.length > 0 ? (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-slate-600">{t("incidents.recentlyResolved")}</h3>
          <ul className="mt-2 space-y-1.5">
            {resolved.slice(0, 5).map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 text-sm text-slate-600">
                <span>{i.title}</span>
                <span className="text-xs text-slate-500">{t("incidents.resolvedAt", { time: fmt(i.resolvedAt) })}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

// ── Maintenance ────────────────────────────────────────────────────────────

function MaintenanceSection({
  maintenances,
  components,
  canManage,
  busy,
  onSchedule,
}: {
  maintenances: StatusMaintenanceRow[] | null;
  components: StatusComponentRow[];
  canManage: boolean;
  busy: boolean;
  onSchedule: (input: {
    title: string;
    description?: string;
    componentIds: string[];
    scheduledStart: string;
    scheduledEnd: string;
  }) => Promise<boolean>;
}) {
  const t = useTranslations("platformB.status");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [componentIds, setComponentIds] = useState<string[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const toIso = (local: string): string | null => {
    const d = new Date(local);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  };
  const startIso = start ? toIso(start) : null;
  const endIso = end ? toIso(end) : null;

  return (
    <Card>
      <h2 className="font-heading text-lg font-semibold text-ink">{t("maintenance.title")}</h2>
      <div className="mt-4 space-y-2.5">
        {maintenances === null ? (
          <Unavailable what="maintenance" />
        ) : maintenances.length === 0 ? (
          <p className="text-sm text-slate-500">{t("maintenance.empty")}</p>
        ) : (
          maintenances.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-plane-200 px-4 py-3"
            >
              <div>
                <div className="text-sm font-semibold text-slate-800">{m.title}</div>
                <div className="text-xs text-slate-500">
                  {fmt(m.scheduledStart)} → {fmt(m.scheduledEnd)}
                  {m.componentIds.length > 0 ? ` · ${m.componentIds.join(", ")}` : ""}
                </div>
              </div>
              <Badge tone={m.state === "in_progress" ? "info" : m.state === "scheduled" ? "neutral" : "ok"}>
                {t(`labels.${m.state}`)}
              </Badge>
            </div>
          ))
        )}
      </div>

      {canManage && maintenances !== null ? (
        <div className="mt-5 rounded-xl border border-plane-200 bg-plane-50/50 px-4 py-4">
          <h3 className="text-sm font-semibold text-slate-800">{t("maintenance.schedule")}</h3>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600">
              {t("titleLabel")}
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("maintenance.titlePlaceholder")} className={FIELD} />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              {t("descriptionLabel")}
              <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("maintenance.descriptionPlaceholder")} className={FIELD} />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              {t("maintenance.starts")}
              <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={FIELD} />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              {t("maintenance.ends")}
              <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className={FIELD} />
            </label>
          </div>
          <div className="mt-2 text-xs font-semibold text-slate-600">
            {t("components.title")}
            <ComponentPicker
              components={components}
              selected={componentIds}
              onToggle={(id) =>
                setComponentIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
              }
            />
          </div>
          <div className="mt-3">
            <Button
              disabled={busy || !title.trim() || !startIso || !endIso}
              onClick={async () => {
                if (!startIso || !endIso) return;
                const ok = await onSchedule({
                  title: title.trim(),
                  ...(description.trim() ? { description: description.trim() } : {}),
                  componentIds,
                  scheduledStart: startIso,
                  scheduledEnd: endIso,
                });
                if (ok) {
                  setTitle("");
                  setDescription("");
                  setComponentIds([]);
                  setStart("");
                  setEnd("");
                }
              }}
            >
              {t("maintenance.schedule")}
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
