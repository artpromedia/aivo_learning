"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useTranslations } from "next-intl";
import { cursorFetcher } from "@/lib/platform-api/grid";
import {
  createCurriculumMapping,
  updateCurriculumMapping,
  deleteCurriculumMapping,
  previewJurisdiction,
  type CurriculumMappingInput,
} from "@/lib/platform-api";
import { describeJurisdictionPreview } from "@/lib/platform-api/curriculum-preview";
import type { CurriculumMappingRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

// Client-safe port of server.ts's jurisdiction adapter (server.ts is
// server-only and must not be imported here).
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));

const adaptMapping = (wire: unknown): CurriculumMappingRow => {
  const r = wire as Record<string, unknown>;
  return {
    id: str(r?.id),
    name: str(r?.name, "—"),
    country: str(r?.country, "US"),
    region: str(r?.region, ""),
    state: str(r?.state, ""),
    zipCodes: Array.isArray(r?.zipCodes) ? r.zipCodes.map(String) : [],
    frameworkCode: str(r?.frameworkCode, ""),
    frameworkName: str(r?.frameworkName, ""),
  };
};

function MappingDialog({
  initial,
  onCancel,
  onSubmit,
}: {
  initial?: CurriculumMappingRow;
  onCancel: () => void;
  onSubmit: (v: CurriculumMappingInput) => Promise<void>;
}) {
  const editing = Boolean(initial);
  const [id, setId] = useState(initial?.id ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [country, setCountry] = useState(initial?.country ?? "US");
  const [region, setRegion] = useState(initial?.region ?? "");
  const [state, setState] = useState(initial?.state ?? "");
  const [zipCodes, setZipCodes] = useState((initial?.zipCodes ?? []).join(", "));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label={editing ? "Edit mapping" : "New mapping"} className="w-[min(520px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">{editing ? "Edit curriculum mapping" : "New curriculum mapping"}</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          A jurisdiction routes a location (country + region/ZIP) to its governing standards framework.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            Jurisdiction id
            <input value={id} disabled={editing} onChange={(e) => setId(e.target.value)} placeholder="us-ca-riverside" className={`${FIELD} ${editing ? "opacity-60" : ""}`} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Country (ISO)
            <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} maxLength={8} placeholder="US" className={FIELD} />
          </label>
        </div>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Riverside USD" className={FIELD} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            Region
            <input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="CA / Nairobi" className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            State (US)
            <input value={state} onChange={(e) => setState(e.target.value)} placeholder="CA" className={FIELD} />
          </label>
        </div>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          ZIP / postal codes (comma-separated)
          <input value={zipCodes} onChange={(e) => setZipCodes(e.target.value)} placeholder="92501, 92503" className={FIELD} />
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!editing && id.trim().length < 2) return setErr("Enter a jurisdiction id.");
              if (name.trim().length < 2) return setErr("Enter a name.");
              if (country.trim().length < 2) return setErr("Enter a country code.");
              setBusy(true);
              setErr(null);
              try {
                await onSubmit({
                  id: id.trim(),
                  name: name.trim(),
                  country: country.trim().toUpperCase(),
                  region: region.trim() || undefined,
                  state: state.trim() || undefined,
                  zipCodes: zipCodes.split(",").map((z) => z.trim()).filter(Boolean),
                });
              } catch {
                setErr("Save failed.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : editing ? "Save changes" : "Create mapping"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PreviewPanel() {
  const [country, setCountry] = useState("US");
  const [region, setRegion] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [language, setLanguage] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mb-4 rounded-3xl border border-plane-200 bg-white p-5">
      <h3 className="font-heading text-sm font-semibold text-ink">Preview resolution</h3>
      <p className="mt-1 text-[12.5px] text-slate-500">
        Dry-run: resolve a location to the authority edition, language and coverage state a learner there would receive today.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} placeholder="Country (US)" className={FIELD} />
        <input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Region" className={FIELD} />
        <input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="ZIP / postal" className={FIELD} />
        <input value={districtId} onChange={(e) => setDistrictId(e.target.value)} placeholder="District id" className={FIELD} />
        <input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="Language (e.g. en)" className={FIELD} />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button
          disabled={busy || country.trim().length < 2}
          onClick={async () => {
            setBusy(true);
            setResult(null);
            setError(null);
            const res = await previewJurisdiction({
              country: country.trim().toUpperCase(),
              region: region.trim() || undefined,
              postalCode: postalCode.trim() || undefined,
              districtId: districtId.trim() || undefined,
              language: language.trim() || undefined,
            });
            setBusy(false);
            if (res.status === "error") {
              setError(
                res.error === "NETWORK"
                  ? "Preview unavailable — the control plane could not reach admin-svc."
                  : `Preview failed (${res.error}).`,
              );
              return;
            }
            const verdict = describeJurisdictionPreview(res.status === "success" ? res.data : undefined);
            if ("result" in verdict) setResult(verdict.result);
            else setError(verdict.error);
          }}
        >
          {busy ? "Resolving…" : "Resolve"}
        </Button>
        {result ? <span className="text-[13px] font-semibold text-emerald-700">{result}</span> : null}
        {error ? <span className="text-[13px] font-semibold text-internal">{error}</span> : null}
      </div>
    </div>
  );
}

/**
 * Jurisdiction catalogue on the server-cursor grid: search, tabs, sort and
 * paging round-trip through admin-svc, so the browser holds one page, never
 * the full catalogue. Tab keys equal the old DataTable tab labels so existing
 * ?tab= deep links keep resolving.
 */
export function CurriculumMappingsClient({ canManage }: { canManage: boolean }) {
  const t = useTranslations("confirmDialog");
  const router = useRouter();
  const [dialog, setDialog] = useState<{ mode: "new" } | { mode: "edit"; row: CurriculumMappingRow } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  // Bumped after a successful write so the grid re-fetches its page;
  // router.refresh() still runs for the server-rendered stat strip.
  const [reload, setReload] = useState(0);

  const fetcher = useMemo(
    () => cursorFetcher("admin/api/admin-svc/curriculum/jurisdictions", adaptMapping),
    [],
  );

  const columns: GridColumn<CurriculumMappingRow>[] = [
    { key: "name", label: "Jurisdiction", sortable: true, cardRole: "title", cell: (r) => (
      <div>
        <div className="font-semibold text-ink">{r.name}</div>
        <code className="text-[11.5px] text-slate-400">{r.id}</code>
      </div>
    ) },
    { key: "country", label: "Location", sortable: true, cell: (r) => (
      <span className="text-slate-500">{r.country}{r.region ? ` · ${r.region}` : ""}</span>
    ) },
    { key: "frameworkCode", label: "Framework", sortable: true, cardRole: "badge", cell: (r) => (
      r.frameworkCode ? <Badge tone="info">{r.frameworkCode}</Badge> : <span className="text-slate-300">—</span>
    ) },
    { key: "zipCodes", label: "ZIPs", align: "right", sortable: true, cell: (r) => (
      <span className="text-slate-400">{r.zipCodes.length || "—"}</span>
    ) },
  ];

  const rowActions = (r: CurriculumMappingRow): GridRowAction<CurriculumMappingRow>[] => [
    { label: "Edit", manage: true, onSelect: () => setDialog({ mode: "edit", row: r }) },
    {
      label: "Delete",
      manage: true,
      onSelect: () =>
        setConfirm({
          operationKey: `curriculum-mapping.delete:${r.id}`,
          title: `Delete mapping “${r.name}”?`,
          body: "Removes the jurisdiction from the curriculum catalogue and reloads the read model. Learners in this location fall back to country/region resolution.",
          confirmLabel: "Delete",
          tone: "danger",
          needReason: false,
          onConfirm: async () => {
            const result = await deleteCurriculumMapping(r.id);
            if (result.status === "success") {
              setReload((n) => n + 1);
              router.refresh();
            }
            return outcomeFromResult(result, t("failedFallback"), (requestId) => t("supportReference", { requestId }));
          },
        }),
    },
  ];

  return (
    <>
      <div className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-800">
        Authoring writes persist and drive learner curriculum resolution only when curriculum-svc runs with
        <code className="mx-1 rounded bg-amber-100 px-1">CURRICULUM_PERSISTENCE=postgres</code>
        (or <code className="mx-1 rounded bg-amber-100 px-1">memory</code> in dev). In the default snapshot mode, writes return 503.
      </div>
      <PreviewPanel />
      {canManage ? (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setDialog({ mode: "new" })}>New mapping…</Button>
        </div>
      ) : null}
      <AdminDataGrid
        heading="Curriculum mappings"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.name}
        canManage={canManage}
        rowActions={rowActions}
        tabs={[
          { key: "US", label: "US" },
          { key: "International", label: "International" },
        ]}
        emptyTitle="No curriculum mappings yet"
        emptyBody="Create a mapping to route a location to its standards framework."
        reloadKey={reload}
      />
      {dialog ? (
        <MappingDialog
          initial={dialog.mode === "edit" ? dialog.row : undefined}
          onCancel={() => setDialog(null)}
          onSubmit={async (v) => {
            setDialog(null);
            if (dialog.mode === "edit") {
              await updateCurriculumMapping(v.id, { name: v.name, country: v.country, region: v.region, state: v.state, zipCodes: v.zipCodes });
            } else {
              await createCurriculumMapping(v);
            }
            setReload((n) => n + 1);
            router.refresh();
          }}
        />
      ) : null}
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
