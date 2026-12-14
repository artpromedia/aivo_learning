"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useTranslations } from "next-intl";
import {
  createCurriculumMapping,
  updateCurriculumMapping,
  deleteCurriculumMapping,
  previewJurisdiction,
  type CurriculumMappingInput,
} from "@/lib/platform-api";
import type { CurriculumMappingRow as BaseMappingRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

type CurriculumMappingRow = BaseMappingRow & { zipCodesKnown?: boolean };

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

// Client-safe port of server.ts's jurisdiction adapter (server.ts is
// server-only and must not be imported here).
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));

const adaptMapping = (wire: unknown): CurriculumMappingRow => {
  const r = wire as Record<string, unknown>;
  return {
    id: str(r?.id),
    name: str(r?.name),
    country: str(r?.country),
    region: str(r?.region, ""),
    state: str(r?.state, ""),
    zipCodesKnown: Array.isArray(r?.zipCodes),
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
  const copy = useTranslations("paA.curriculumMappings");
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
      <div role="dialog" aria-modal="true" aria-label={editing ? copy("editMapping") : copy("newMapping")} className="w-[min(520px,100%)] rounded-xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">{editing ? copy("editCurriculumMapping") : copy("newCurriculumMapping")}</h2>
        <p className="mt-1.5 text-sm text-slate-500">
          {" "}{copy("aJurisdictionRoutesALocationCountryRegion")}{" "}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            {" "}{copy("jurisdictionId")}{" "}<input value={id} disabled={editing} onChange={(e) => setId(e.target.value)} placeholder={"us-ca-riverside"} className={`${FIELD} ${editing ? "opacity-60" : ""}`} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            {" "}{copy("countryISO")}{" "}<input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} maxLength={8} placeholder={"US"} className={FIELD} />
          </label>
        </div>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          {" "}{copy("name")}{" "}<input value={name} onChange={(e) => setName(e.target.value)} placeholder={"Riverside USD"} className={FIELD} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            {" "}{copy("region")}{" "}<input value={region} onChange={(e) => setRegion(e.target.value)} placeholder={"CA / Nairobi"} className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            {" "}{copy("stateUS")}{" "}<input value={state} onChange={(e) => setState(e.target.value)} placeholder={"CA"} className={FIELD} />
          </label>
        </div>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          {" "}{copy("zIPPostalCodesCommaSeparated")}{" "}<input value={zipCodes} onChange={(e) => setZipCodes(e.target.value)} placeholder="92501, 92503" className={FIELD} />
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>{copy("cancel")}</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!editing && id.trim().length < 2) return setErr(copy("enterAJurisdictionId"));
              if (name.trim().length < 2) return setErr(copy("enterAName"));
              if (country.trim().length < 2) return setErr(copy("enterACountryCode"));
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
                setErr(copy("saveFailed"));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? copy("saving") : editing ? copy("saveChanges") : copy("createMapping")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PreviewPanel() {
  const copy = useTranslations("paA.curriculumMappings");
  const [country, setCountry] = useState("US");
  const [region, setRegion] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [language, setLanguage] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="mb-4 rounded-xl border border-plane-200 bg-white p-5">
      <h3 className="font-heading text-sm font-semibold text-ink">{copy("previewResolution")}</h3>
      <p className="mt-1 text-xs text-slate-500">
        {" "}{copy("dryRunResolveALocationToThe")}{" "}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} placeholder={copy("countryUS")} className={FIELD} />
        <input value={region} onChange={(e) => setRegion(e.target.value)} placeholder={copy("region")} className={FIELD} />
        <input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder={copy("zIPPostal")} className={FIELD} />
        <input value={districtId} onChange={(e) => setDistrictId(e.target.value)} placeholder={copy("districtId")} className={FIELD} />
        <input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder={copy("languageEGEn")} className={FIELD} />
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
                  ? copy("previewUnavailableTheControlPlaneCouldNot")
                  : copy("previewFailedValue0", { value0: String(res.error) }),
              );
              return;
            }
            const data = res.status === "success" ? res.data : undefined;
            if (data?.status === "resolved" && data.authority?.authorityId) {
              setResult(copy("resolvedAuthority", { scope: data.districtName ?? data.districtId ?? copy("noSeededScope"), authority: data.authority.authorityId, edition: data.authority.edition ?? copy("unavailable"), language: data.authority.language ?? copy("unavailable"), coverage: data.coverage?.state ?? copy("unavailable") }));
            } else if (data?.status === "unresolved" && data.reason) {
              setError(copy("unresolvedResolution", { reason: data.reason, languages: data.availableLanguages?.join(", ") || copy("notRecorded"), detail: data.message ?? "" }));
            } else if (data?.districtId) {
              setResult(`${data.districtName ?? data.districtId} → ${data.frameworkName ?? data.frameworkCode ?? copy("unavailable")}`);
            } else setError(copy("noResolution"));
          }}
        >
          {busy ? copy("resolving") : copy("resolve")}
        </Button>
        {result ? <span className="text-sm font-semibold text-emerald-700">{result}</span> : null}
        {error ? <span className="text-sm font-semibold text-internal">{error}</span> : null}
      </div>
    </div>
  );
}

export function CurriculumMappingsClient({ canManage }: { canManage: boolean }) {
  const copy = useTranslations("paA.curriculumMappings");
  const t = useTranslations("confirmDialog");
  const router = useRouter();
  const [dialog, setDialog] = useState<{ mode: "new" } | { mode: "edit"; row: CurriculumMappingRow } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  // Bumped after a successful write so the grid re-fetches its page;
  // router.refresh() still runs for the server-rendered stat strip.
  const [reload, setReload] = useState(0);

  const fetcher = useMemo(
    () => async () => {
      const response = await fetch("/api/bff/admin/api/admin-svc/curriculum/jurisdictions", { cache: "no-store", headers: { accept: "application/json" } });
      if (!response.ok) throw new Error("mapping_read_unavailable");
      const wire = await response.json();
      if (!Array.isArray(wire?.districts) || !wire.districts.every((row: Record<string, unknown>) => row && typeof row.id === "string")) throw new Error("invalid_mapping_list");
      const rows = wire.districts.map(adaptMapping) as CurriculumMappingRow[];
      return { rows, total: rows.length, offset: 1, nextCursor: null, prevCursor: null, hiddenColumns: [], missingSources: [], asOf: "" };
    },
    [],
  );

  const columns: GridColumn<CurriculumMappingRow>[] = [
    { key: "name", label: copy("jurisdiction"), cardRole: "title", cell: (r) => (
      <div>
        <div className="font-semibold text-ink">{r.name || copy("unavailable")}</div>
        <code className="text-xs text-slate-500">{r.id}</code>
      </div>
    ) },
    { key: "country", label: copy("location"), cell: (r) => (
      <span className="text-slate-500">{r.country || copy("unavailable")}{r.region ? ` · ${r.region}` : ""}</span>
    ) },
    { key: "frameworkCode", label: copy("framework"), cardRole: "badge", cell: (r) => (
      r.frameworkCode ? <Badge tone="info">{r.frameworkCode}</Badge> : <span className="text-slate-500">{copy("unavailable")}</span>
    ) },
    { key: "zipCodes", label: copy("zIPs"), align: "right", cell: (r) => (
      <span className="text-slate-500">{!r.country ? copy("unavailable") : r.country !== "US" ? copy("notApplicable") : r.zipCodesKnown ? r.zipCodes.length : copy("unavailable")}</span>
    ) },
  ];

  const rowActions = (r: CurriculumMappingRow): GridRowAction<CurriculumMappingRow>[] => [
    { label: copy("edit"), manage: true, onSelect: () => setDialog({ mode: "edit", row: r }) },
    {
      label: copy("delete"),
      manage: true,
      onSelect: () =>
        setConfirm({
          operationKey: `curriculum-mapping.delete:${r.id}`,
          title: copy("deleteMappingValue0", { value0: String(r.name) }),
          body: copy("removesTheJurisdictionFromTheCurriculumCatalogue"),
          confirmLabel: copy("delete"),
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
      {canManage ? (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          {copy("authoringWritesPersistAndDriveLearnerCurriculum")}{" "}
          <code className="mx-1 rounded bg-amber-100 px-1">{"CURRICULUM_PERSISTENCE=postgres"}</code>
          {copy("or")}{" "}<code className="mx-1 rounded bg-amber-100 px-1">{"memory"}</code>{" "}
          {copy("inDevInTheDefaultSnapshotMode")}
        </div>
      ) : null}
      <p className="mb-4 text-xs text-muted">{copy("legacyAliasNote")}</p>
      <PreviewPanel />
      {canManage ? (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setDialog({ mode: "new" })}>{copy("newMapping2")}</Button>
        </div>
      ) : null}
      <AdminDataGrid
        sourceId={SOURCE_IDS.curriculumJurisdictions}
        heading={copy("curriculumMappings")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.name}
        canManage={canManage}
        rowActions={canManage ? rowActions : undefined}
        queryControls={false}
        emptyTitle={copy("noCurriculumMappingsYet")}
        emptyBody={canManage ? copy("createAMappingToRouteALocation") : undefined}
        reloadKey={reload}
      />
      {canManage && dialog ? (
        <MappingDialog
          initial={dialog.mode === "edit" ? dialog.row : undefined}
          onCancel={() => setDialog(null)}
          onSubmit={async (v) => {
            let result;
            if (dialog.mode === "edit") {
              result = await updateCurriculumMapping(v.id, { name: v.name, country: v.country, region: v.region, state: v.state, zipCodes: v.zipCodes });
            } else {
              result = await createCurriculumMapping(v);
            }
            if (result.status !== "success") throw new Error("mapping_write_failed");
            setDialog(null);
            setReload((n) => n + 1);
            router.refresh();
          }}
        />
      ) : null}
      <ConfirmDialog config={canManage ? confirm : null} onClose={() => setConfirm(null)} />
    </>
  );
}
