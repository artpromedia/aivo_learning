"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/primitives";
import { createDeployment, listDeployments, type CreateDeploymentInput, type Deployment, type DeploymentStatus } from "@/lib/platform-api/school-deployments";
import { useTranslations } from "next-intl";

const inputClass = "mt-1 w-full rounded-xl border border-plane-200 px-3 py-2 text-sm";
const emptyCreate: CreateDeploymentInput = {
  tenantId: "", schoolContact: { name: "", email: "", role: "" }, aivoOwnerUserId: "", aivoOwnerRole: "",
  launchScope: {}, objectives: [], milestonePlan: {}, reviewSchedule: [],
};

export function DeploymentsClient({ canManage }: { canManage: boolean }) {
  const t = useTranslations("schoolDeployments");
  const searchParams = useSearchParams();
  const tenantFilter = searchParams.get("tenantId") ?? "";
  const [rows, setRows] = useState<Deployment[]>([]);
  const [statusFilter, setStatusFilter] = useState<DeploymentStatus | "">("");
  const [state, setState] = useState<"loading" | "success" | "empty" | "error">("loading");
  const [error, setError] = useState("");
  const [form, setForm] = useState<CreateDeploymentInput>({ ...emptyCreate, tenantId: tenantFilter });
  const [jsonFields, setJsonFields] = useState({ launchScope: "{}", objectives: "[]", milestonePlan: "{}", reviewSchedule: "[]" });
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    setState("loading");
    setForm((f) => ({ ...f, tenantId: tenantFilter || f.tenantId }));
    listDeployments({ tenantId: tenantFilter || undefined, status: statusFilter || undefined }).then((r) => {
      if (!live) return;
      if (r.status === "success") { setRows(r.data); setState(r.data.length ? "success" : "empty"); }
      else if (r.status === "empty") { setRows([]); setState("empty"); }
      else {
        const unavailable = r.error === "NETWORK" || /^HTTP_5\d\d$/.test(r.error);
        setError(r.error.includes("403") ? t("forbidden") : unavailable ? t("unavailable") : r.error);
        setState("error");
      }
    });
    return () => { live = false; };
  }, [reload, tenantFilter, statusFilter, t]);
  const updateContact = (key: keyof CreateDeploymentInput["schoolContact"], value: string) =>
    setForm((f) => ({ ...f, schoolContact: { ...f.schoolContact, [key]: value } }));
  const submit = async () => {
    if (busy) return;
    let input: CreateDeploymentInput;
    try {
      input = {
        ...form,
        launchScope: JSON.parse(jsonFields.launchScope),
        objectives: JSON.parse(jsonFields.objectives),
        milestonePlan: JSON.parse(jsonFields.milestonePlan),
        reviewSchedule: JSON.parse(jsonFields.reviewSchedule),
      };
    } catch {
      setError(t("validation"));
      return;
    }
    setBusy(true); setError("");
    const result = await createDeployment(input);
    setBusy(false);
    if (result.status === "success") {
      setForm({ ...emptyCreate, tenantId: tenantFilter });
      setJsonFields({ launchScope: "{}", objectives: "[]", milestonePlan: "{}", reviewSchedule: "[]" });
      setReload((n) => n + 1);
    }
    else setError(result.status === "error" ? result.error : t("unavailable"));
  };
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-plane-200 bg-white p-5">
        <h2 className="font-heading text-lg font-semibold">{t("title")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("subtitle")}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {tenantFilter ? <span className="rounded-lg bg-plane-50 px-3 py-2 text-xs">{t("tenantId")}: {tenantFilter}</span> : null}
          <label className="text-sm">{t("status")}<select className="ml-2 rounded-xl border border-plane-200 px-3 py-2" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as DeploymentStatus | "")}><option value="">{t("allStatuses")}</option><option value="planning">{t("planning")}</option><option value="launching">{t("launching")}</option><option value="active">{t("activeStatus")}</option><option value="in_review">{t("inReview")}</option><option value="renewal_pending">{t("renewalPending")}</option><option value="expanded">{t("expandedStatus")}</option><option value="revised">{t("revisedStatus")}</option><option value="extended">{t("extendedStatus")}</option><option value="paused">{t("pausedStatus")}</option><option value="ended">{t("ended")}</option></select></label>
        </div>
        {state === "loading" ? <p className="mt-5 text-sm text-slate-500">{t("loading")}</p> : null}
        {state === "error" ? <div role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700"><p>{error || t("unavailable")}</p><Button className="mt-2" variant="secondary" onClick={() => setReload((n) => n + 1)}>{t("reload")}</Button></div> : null}
        {state === "empty" ? <p className="mt-5 text-sm text-slate-500">{t("emptyBody")}</p> : null}
        {rows.length ? <div className="mt-5 divide-y divide-plane-100">{rows.map((row) =>
          <Link key={row.id} href={`/platform/tenants/deployments/${row.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-plane-50">
            <div><div className="font-semibold">{row.schoolContact?.name || row.tenantId}</div><div className="text-xs text-slate-500">{({ planning: t("planning"), launching: t("launching"), active: t("activeStatus"), in_review: t("inReview"), renewal_pending: t("renewalPending"), expanded: t("expandedStatus"), revised: t("revisedStatus"), extended: t("extendedStatus"), paused: t("pausedStatus"), ended: t("ended") } as Record<DeploymentStatus, string>)[row.status]} · {t("version")} {row.version}</div></div>
            <span className="text-sm text-internal">{t("open")}</span>
          </Link>,
        )}</div> : null}
      </div>
      {canManage ? <div className="rounded-2xl border border-plane-200 bg-white p-5">
        <h2 className="font-heading text-lg font-semibold">{t("newDeployment")}</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-sm">{t("tenantId")}<input className={inputClass} value={form.tenantId} onChange={(e) => setForm({ ...form, tenantId: e.target.value })} /></label>
          <label className="text-sm">{t("schoolId")}<input className={inputClass} value={form.schoolId ?? ""} onChange={(e) => setForm({ ...form, schoolId: e.target.value || null })} /></label>
          <label className="text-sm">{t("contactName")}<input className={inputClass} value={form.schoolContact.name} onChange={(e) => updateContact("name", e.target.value)} /></label>
          <label className="text-sm">{t("contactEmail")}<input className={inputClass} type="email" value={form.schoolContact.email} onChange={(e) => updateContact("email", e.target.value)} /></label>
          <label className="text-sm">{t("contactRole")}<input className={inputClass} value={form.schoolContact.role} onChange={(e) => updateContact("role", e.target.value)} /></label>
          <label className="text-sm">{t("ownerId")}<input className={inputClass} value={form.aivoOwnerUserId} onChange={(e) => setForm({ ...form, aivoOwnerUserId: e.target.value })} /></label>
          <label className="text-sm">{t("ownerRole")}<input className={inputClass} value={form.aivoOwnerRole} onChange={(e) => setForm({ ...form, aivoOwnerRole: e.target.value })} /></label>
          <label className="text-sm">{t("contractId")}<input className={inputClass} value={form.enterpriseContractId ?? ""} onChange={(e) => setForm({ ...form, enterpriseContractId: e.target.value || null })} /></label>
          <label className="text-sm">{t("subscriptionId")}<input className={inputClass} value={form.subscriptionId ?? ""} onChange={(e) => setForm({ ...form, subscriptionId: e.target.value || null })} /></label>
          <label className="text-sm md:col-span-2">{t("launchScope")}<textarea className={`${inputClass} font-mono`} rows={2} value={jsonFields.launchScope} onChange={(e) => setJsonFields((f) => ({ ...f, launchScope: e.target.value }))} /></label>
          <label className="text-sm">{t("objectives")}<textarea className={`${inputClass} font-mono`} rows={3} value={jsonFields.objectives} onChange={(e) => setJsonFields((f) => ({ ...f, objectives: e.target.value }))} /></label>
          <label className="text-sm">{t("milestonePlan")}<textarea className={`${inputClass} font-mono`} rows={3} value={jsonFields.milestonePlan} onChange={(e) => setJsonFields((f) => ({ ...f, milestonePlan: e.target.value }))} /></label>
          <label className="text-sm md:col-span-2">{t("reviewSchedule")}<textarea className={`${inputClass} font-mono`} rows={3} value={jsonFields.reviewSchedule} onChange={(e) => setJsonFields((f) => ({ ...f, reviewSchedule: e.target.value }))} /></label>
        </div>
        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        <Button className="mt-4" disabled={busy} onClick={submit}>{busy ? t("creating") : t("create")}</Button>
      </div> : <p className="rounded-xl bg-plane-50 p-4 text-sm text-slate-600">{t("readOnly")}</p>}
    </div>
  );
}
