"use client";

// Incidents console island (spec 12, screen 15): table + 600px detail drawer.
// The feed's read result arrives fully adapted from the server; this island
// only holds UI state (selected row, drawer open). Honest states:
//   · unavailable — names the reason code, offers Retry, never renders an
//     empty-but-plausible "all clear" table;
//   · empty — a truthful zero from the incident service;
//   · data — severity/state/type as word chips, session impact live or an
//     explicit em-dash ("not a zero").
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Drawer, DrawerHeader } from "@/components/ui/Drawer";
import { UnavailableValue } from "@/components/ui/FreshnessBadge";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import {
  IncidentStateChip,
  IncidentTypeWord,
  SeverityChip,
} from "@/components/model-ops/ModelOpsBits";
import { IncidentRecord } from "@/components/model-ops/IncidentRecord";
import type { ModelOpsIncidentRow } from "@/lib/platform-api/model-ops-shared";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { COPY } from "@/copy";

export function IncidentsClient({
  read,
}: {
  read: OverviewSourceResult<ModelOpsIncidentRow[]>;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = read.data ?? [];
  const selected = rows.find((i) => i.incidentId === selectedId) ?? null;

  // Drawer leaves Esc to the parent — wire it here.
  useEffect(() => {
    if (selected == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  if (read.data == null) {
    return (
      <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center shadow-sm">
        <div className="text-[13.5px] font-semibold text-freshness-unavailable">
          {COPY.modelOps.unavailableTitle}
          {read.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody}
        </div>
        <div className="mt-3 flex justify-center">
          <UnavailableValue onRetry={() => router.refresh()} />
        </div>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
        {COPY.modelOps.incidentsEmpty}
      </div>
    );
  }

  return (
    <>
      <div className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left">
            <caption className="sr-only">
              Model operations incidents — severity, type, affected model, tutor, tenants, session
              impact, state
            </caption>
            <thead>
              <tr className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                <th scope="col" className="px-5 py-3">Incident</th>
                <th scope="col" className="px-3 py-3">Type</th>
                <th scope="col" className="px-3 py-3">Model · artifact</th>
                <th scope="col" className="px-3 py-3">Tutor</th>
                <th scope="col" className="px-3 py-3">Tenants</th>
                <th scope="col" className="px-3 py-3">Session impact</th>
                <th scope="col" className="px-3 py-3">State</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr
                  key={i.incidentId}
                  tabIndex={0}
                  onClick={() => setSelectedId(i.incidentId)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(i.incidentId);
                    }
                  }}
                  aria-label={`Open incident ${i.incidentId}`}
                  className="cursor-pointer border-t border-plane-100 text-[12px] font-semibold text-slate-600 hover:bg-aivo-primary/[.03] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aivo-primary"
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <SeverityChip severity={i.severity} />
                      <MonoCode className="text-[12px] text-ink">{i.incidentId}</MonoCode>
                    </div>
                    <div className="mt-1 max-w-[260px] text-[12.5px] font-bold leading-snug text-ink">
                      {i.title}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <IncidentTypeWord type={i.incidentType} />
                  </td>
                  <td className="px-3 py-3">
                    {i.modelVersion ? <MonoCode>{i.modelVersion}</MonoCode> : "—"}
                    {i.artifactDigest ? (
                      <div className="mt-0.5">
                        <MonoCode title={i.artifactDigest}>
                          {i.artifactDigest.length > 18
                            ? `${i.artifactDigest.slice(0, 16)}…`
                            : i.artifactDigest}
                        </MonoCode>
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">{i.tutorKey ?? "—"}</td>
                  <td className="px-3 py-3 tabular-nums">
                    {i.tenantCount == null ? "—" : i.tenantCount.toLocaleString("en-US")}
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    {i.sessionImpact == null ? (
                      <span title={COPY.modelOps.sessionImpactUnavailable}>—</span>
                    ) : (
                      i.sessionImpact.toLocaleString("en-US")
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <IncidentStateChip state={i.state} />
                    {i.openedAt ? (
                      <div className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
                        {i.openedAt}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ConsoleFooter>
          <span>Rows open the incident record. Kill/rollback controls live on the deployment.</span>
          <span>{COPY.modelOps.incidentPirRule}</span>
        </ConsoleFooter>
      </div>

      <Drawer open={selected != null} onClose={() => setSelectedId(null)} width={600}>
        {selected ? (
          <>
            <DrawerHeader onClose={() => setSelectedId(null)}>
              <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
                Incident record
              </div>
            </DrawerHeader>
            <div className="px-[22px] py-5">
              <IncidentRecord incident={selected} />
              <div className="mt-5 border-t border-plane-100 pt-3">
                <Link
                  href={`/platform/model-ops/incidents/${encodeURIComponent(selected.incidentId)}`}
                  className="text-[12.5px] font-bold text-aivo-primary hover:text-aivo-primary-dark"
                >
                  Open full record →
                </Link>
              </div>
            </div>
          </>
        ) : null}
      </Drawer>
    </>
  );
}
