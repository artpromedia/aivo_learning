"use client";

import { useState } from "react";
import { CrossServiceRead } from "@/components/platform-admin-b/CrossServiceRead";
import { useRouter } from "next/navigation";
import { Badge, Button, Card } from "@/components/primitives";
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
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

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

const label = (v: string) => v.replaceAll("_", " ");
const fmt = (iso: string | null) => (iso ? iso.replace("T", " ").slice(0, 16) + " UTC" : "—");

/**
 * Interactive island for /platform/status. Every mutation goes browser → BFF →
 * status-page-svc (which re-authorizes PLATFORM_ADMIN and audits); on success
 * the router refreshes so the server-read sources re-render the REAL store —
 * nothing is optimistically invented client-side. `null` rows mean the feed
 * was unavailable; that is stated, never rendered as an empty healthy list.
 */
export function StatusPageClient({
  canManage,
  components,
  incidents,
  maintenances,
}: {
  canManage: boolean;
  components: StatusComponentRow[] | null;
  incidents: StatusIncidentRow[] | null;
  maintenances: StatusMaintenanceRow[] | null;
}) {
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
          <p className="text-[13px] font-semibold text-red-800">
            The status service refused the change: {error}
          </p>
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
        canManage={canManage}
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

function Unavailable({ what }: { what: string }) {
  return (
    <p className="text-[13px] text-slate-500">
      {what} could not be read — the store is unknown, not empty. See the banner above.
    </p>
  );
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
  const [pending, setPending] = useState<Record<string, string>>({});
  return (
    <Card>
      <h2 className="font-heading text-lg font-semibold text-ink">Components</h2>
      <p className="mt-1 text-[13px] text-slate-500">
        Effective status includes dependency rollup — it is what the public page shows.
      </p>
      <div className="mt-4 space-y-2.5">
        {components === null ? (
          <Unavailable what="Components" />
        ) : components.length === 0 ? (
          <p className="text-[13px] text-slate-500">No components exist yet in the status store.</p>
        ) : (
          components.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-plane-200 px-4 py-3"
            >
              <div>
                <div className="text-[14px] font-semibold text-slate-800">{c.name}</div>
                <div className="text-[12px] text-slate-500">
                  {c.group || "Ungrouped"} · <span className="font-mono">{c.id}</span>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Badge tone={STATUS_TONE[c.effectiveStatus] ?? "neutral"}>{label(c.effectiveStatus)}</Badge>
                {canManage ? (
                  <>
                    <select
                      aria-label={`Set status for ${c.name}`}
                      value={pending[c.id] ?? c.status}
                      onChange={(e) => setPending((p) => ({ ...p, [c.id]: e.target.value }))}
                      className="rounded-xl border border-plane-200 px-2.5 py-1.5 text-[12.5px] text-ink"
                    >
                      {COMPONENT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {label(s)}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="secondary"
                      disabled={busy || (pending[c.id] ?? c.status) === c.status}
                      onClick={() => void onSetStatus(c.id, pending[c.id] ?? c.status)}
                    >
                      Apply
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
  if (components.length === 0) {
    return <p className="mt-1 text-[12px] text-slate-500">No components available to attach.</p>;
  }
  return (
    <div className="mt-1 flex flex-wrap gap-2">
      {components.map((c) => (
        <label
          key={c.id}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-plane-200 px-3 py-1.5 text-[12.5px] text-slate-700 has-[:checked]:border-aivo-primary has-[:checked]:bg-aivo-primary/5"
        >
          <input
            type="checkbox"
            checked={selected.includes(c.id)}
            onChange={() => onToggle(c.id)}
            className="accent-aivo-primary"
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
  const [title, setTitle] = useState("");
  const [impact, setImpact] = useState("minor");
  const [componentIds, setComponentIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [updateDrafts, setUpdateDrafts] = useState<Record<string, string>>({});

  return (
    <Card>
      <h2 className="font-heading text-lg font-semibold text-ink">Incidents</h2>
      <p className="mt-1 text-[13px] text-slate-500">
        Declaring an incident posts an opening update and degrades its components on the public page;
        resolving restores them.
      </p>

      <div className="mt-4 space-y-3">
        {unavailable ? (
          <Unavailable what="Incidents" />
        ) : active.length === 0 ? (
          <p className="text-[13px] text-slate-500">No active incidents in the status store.</p>
        ) : (
          active.map((i) => (
            <div key={i.id} className="rounded-xl border border-plane-200 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[14px] font-semibold text-slate-800">{i.title}</span>
                  <span className="ml-2 font-mono text-[11px] text-slate-400">{i.id}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={LIFECYCLE_TONE[i.lifecycle] ?? "neutral"}>{i.lifecycle}</Badge>
                  <Badge tone="neutral">impact: {i.impact}</Badge>
                </div>
              </div>
              <p className="mt-1 text-[12px] text-slate-500">
                Components: {i.affectedComponentIds.length > 0 ? i.affectedComponentIds.join(", ") : "none"} ·
                opened {fmt(i.createdAt)}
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
                        Mark {next}
                      </Button>
                    ))}
                  </div>
                  <div className="flex items-end gap-2">
                    <label className="grow text-[12px] font-semibold text-slate-600">
                      Post a public update
                      <input
                        value={updateDrafts[i.id] ?? ""}
                        onChange={(e) => setUpdateDrafts((d) => ({ ...d, [i.id]: e.target.value }))}
                        placeholder="What subscribers and the public page should read"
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
                      Post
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
          <h3 className="text-[14px] font-semibold text-slate-800">Declare an incident</h3>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-[12px] font-semibold text-slate-600">
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Elevated API latency" className={FIELD} />
            </label>
            <label className="text-[12px] font-semibold text-slate-600">
              Impact
              <select value={impact} onChange={(e) => setImpact(e.target.value)} className={FIELD}>
                {INCIDENT_IMPACTS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-2 text-[12px] font-semibold text-slate-600">
            Affected components
            <ComponentPicker
              components={components}
              selected={componentIds}
              onToggle={(id) =>
                setComponentIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
              }
            />
          </div>
          <label className="mt-2 block text-[12px] font-semibold text-slate-600">
            Initial update (public)
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="We are investigating elevated latency…"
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
              Declare incident
            </Button>
          </div>
        </div>
      ) : null}

      {resolved.length > 0 ? (
        <div className="mt-5">
          <h3 className="text-[13px] font-semibold text-slate-600">Recently resolved</h3>
          <ul className="mt-2 space-y-1.5">
            {resolved.slice(0, 5).map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 text-[13px] text-slate-600">
                <span>{i.title}</span>
                <span className="text-[12px] text-slate-400">resolved {fmt(i.resolvedAt)}</span>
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
      <h2 className="font-heading text-lg font-semibold text-ink">Scheduled maintenance</h2>
      <div className="mt-4 space-y-2.5">
        {maintenances === null ? (
          <Unavailable what="Maintenance windows" />
        ) : maintenances.length === 0 ? (
          <p className="text-[13px] text-slate-500">No maintenance windows in the status store.</p>
        ) : (
          maintenances.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-plane-200 px-4 py-3"
            >
              <div>
                <div className="text-[14px] font-semibold text-slate-800">{m.title}</div>
                <div className="text-[12px] text-slate-500">
                  {fmt(m.scheduledStart)} → {fmt(m.scheduledEnd)}
                  {m.componentIds.length > 0 ? ` · ${m.componentIds.join(", ")}` : ""}
                </div>
              </div>
              <Badge tone={m.state === "in_progress" ? "info" : m.state === "scheduled" ? "neutral" : "ok"}>
                {label(m.state)}
              </Badge>
            </div>
          ))
        )}
      </div>

      {canManage && maintenances !== null ? (
        <div className="mt-5 rounded-xl border border-plane-200 bg-plane-50/50 px-4 py-4">
          <h3 className="text-[14px] font-semibold text-slate-800">Schedule maintenance</h3>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-[12px] font-semibold text-slate-600">
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Database failover drill" className={FIELD} />
            </label>
            <label className="text-[12px] font-semibold text-slate-600">
              Description
              <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Brief read-only window possible" className={FIELD} />
            </label>
            <label className="text-[12px] font-semibold text-slate-600">
              Starts (local time)
              <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={FIELD} />
            </label>
            <label className="text-[12px] font-semibold text-slate-600">
              Ends (local time)
              <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className={FIELD} />
            </label>
          </div>
          <div className="mt-2 text-[12px] font-semibold text-slate-600">
            Components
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
              Schedule
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
