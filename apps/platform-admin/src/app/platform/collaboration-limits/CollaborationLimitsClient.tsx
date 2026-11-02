"use client";

import { useTranslations } from "next-intl";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useSectionSource } from "@/components/ui/SectionState";
import { useState } from "react";
import { Card, Button } from "@/components/primitives";
import { getContractCollaborationLimits, setContractCollaborationLimits } from "@/lib/platform-api";
import type { ContractCollaborationLimits } from "@/lib/platform-api/types";

type CollabRoleField =
  | "parentsPerLearner"
  | "caregiversPerLearner"
  | "parentInvitedTherapistsPerLearner"
  | "parentInvitedTeachersPerLearner";

const COLLAB_ROLE_FIELDS: { field: CollabRoleField; label: string; allow: keyof ContractCollaborationLimits["allow"] }[] = [
  { field: "parentsPerLearner", label: "parents", allow: "allowParentInvitations" },
  { field: "caregiversPerLearner", label: "caregivers", allow: "allowCaregiverInvitations" },
  { field: "parentInvitedTherapistsPerLearner", label: "therapists", allow: "allowTherapistInvitations" },
  { field: "parentInvitedTeachersPerLearner", label: "teachers", allow: "allowTeacherInvitations" },
];

interface CollabRowState { value: string; unlimited: boolean; allow: boolean }
const blank = (): CollabRowState => ({ value: "", unlimited: false, allow: true });

function rowFrom(c: ContractCollaborationLimits, field: CollabRoleField, allowKey: keyof ContractCollaborationLimits["allow"]): CollabRowState {
  if (!c.collaborationLimitsProvisioned) return { ...blank(), allow: c.allow[allowKey] };
  const v = c.limits[field];
  return { value: v === null || v === undefined ? "" : String(v), unlimited: v === null, allow: c.allow[allowKey] };
}

export function CollaborationLimitsClient({ canManage }: { canManage: boolean }) {
  const t = useTranslations("paA.collaborationLimits");
  const tc = useTranslations("confirmDialog");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [contractId, setContractId] = useState("");
  const [loaded, setLoaded] = useState<ContractCollaborationLimits | null>(null);
  const [rows, setRows] = useState<Record<CollabRoleField, CollabRowState>>({
    parentsPerLearner: blank(), caregiversPerLearner: blank(),
    parentInvitedTherapistsPerLearner: blank(), parentInvitedTeachersPerLearner: blank(),
  });
  const [version, setVersion] = useState("");
  const [busy, setBusy] = useState(false);
  const [readStatus, setReadStatus] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useSectionSource("admin-svc · collaboration-limits", readStatus === "idle" ? null : { kind: "summary", status: readStatus, freshness: readStatus === "failed" ? "unavailable" : "live" }, () => { void load(); });

  const apply = (c: ContractCollaborationLimits) => {
    setLoaded(c);
    setVersion(c.contractVersion ?? "");
    setRows({
      parentsPerLearner: rowFrom(c, "parentsPerLearner", "allowParentInvitations"),
      caregiversPerLearner: rowFrom(c, "caregiversPerLearner", "allowCaregiverInvitations"),
      parentInvitedTherapistsPerLearner: rowFrom(c, "parentInvitedTherapistsPerLearner", "allowTherapistInvitations"),
      parentInvitedTeachersPerLearner: rowFrom(c, "parentInvitedTeachersPerLearner", "allowTeacherInvitations"),
    });
  };

  const clearLoaded = () => {
    setLoaded(null); setVersion(""); setReadStatus("idle");
    setRows({ parentsPerLearner: blank(), caregiversPerLearner: blank(), parentInvitedTherapistsPerLearner: blank(), parentInvitedTeachersPerLearner: blank() });
  };

  const load = async () => {
    const id = contractId.trim();
    if (!id) return;
    clearLoaded(); setBusy(true); setMsg(null); setReadStatus("loading");
    const res = await getContractCollaborationLimits(id);
    setBusy(false);
    if (res.status !== "success") { setReadStatus("failed"); setMsg({ kind: "err", text: t("failedLoad") }); return; }
    setReadStatus("ready"); apply(res.data);
  };

  const save = async () => {
    const id = contractId.trim();
    if (!id || !loaded || !canManage || loaded.contractId !== id) return;
    const limits: ContractCollaborationLimits["limits"] = {
      parentsPerLearner: 0, caregiversPerLearner: 0, parentInvitedTherapistsPerLearner: 0, parentInvitedTeachersPerLearner: 0,
    };
    const allow: ContractCollaborationLimits["allow"] = {
      allowParentInvitations: true, allowCaregiverInvitations: true, allowTeacherInvitations: true, allowTherapistInvitations: true,
    };
    for (const { field, allow: allowKey, label } of COLLAB_ROLE_FIELDS) {
      const r = rows[field];
      allow[allowKey] = r.allow;
      if (r.unlimited) { limits[field] = null; continue; }
      if (r.value === "" || (!/^\d+$/.test(r.value) || !Number.isSafeInteger(Number(r.value)))) { setMsg({ kind: "err", text: t("invalid", { role: t(label) }) }); return; }
      limits[field] = Number(r.value);
    }
    const body = { limits, allow, contractVersion: version.trim() || undefined };
    setConfirm({
      operationKey: `collaboration.limits:${id}`,
      title: t("confirmTitle"),
      body: t("confirmBody", { contract: id }) + "\n" + COLLAB_ROLE_FIELDS.map(({ field, label, allow: key }) =>
        `${t(label)}: ${!loaded.collaborationLimitsProvisioned ? t("unprovisioned") : loaded.limits[field] === null ? t("unlimited") : loaded.limits[field]} → ${limits[field] === null ? t("unlimited") : limits[field]}; ${t("allow")}: ${!loaded.collaborationLimitsProvisioned ? t("unprovisioned") : loaded.allow[key] ? t("yes") : t("no")} → ${allow[key] ? t("yes") : t("no")}`
      ).join("\n") + "\n" + t("version") + ": " + (loaded.contractVersion ?? t("unavailable")) + " → " + (body.contractVersion ?? t("unavailable")),
      confirmLabel: t("save"),
      tone: "neutral",
      onConfirm: async () => {
        setBusy(true); setMsg(null);
        const res = await setContractCollaborationLimits(id, body);
        setBusy(false);
        if (res.status === "success") { apply(res.data); setMsg({ kind: "ok", text: t("saved") }); }
        else setMsg({ kind: "err", text: t("failedSave") });
        return outcomeFromResult(res, tc("failedFallback"), (requestId) => tc("supportReference", { requestId }));
      },
    });
  };

  return (
    <div>
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1">
            <span className="mb-1 block text-xs font-semibold text-slate-500">{t("contractId")}</span>
            <input disabled={busy} aria-label={t("contractId")} value={contractId} onChange={(e) => { setContractId(e.target.value); clearLoaded(); setMsg(null); }} placeholder={t("contractPlaceholder")}
              className="h-10 w-full rounded-lg border border-plane-200 px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-aivo-primary/30" />
          </label>
          <Button variant="ghost" onClick={load} disabled={busy}>{t("load")}</Button>
        </div>
        {loaded ? (
          <p className="mt-2 text-xs text-slate-500">{loaded.organizationName ?? t("contract")} — {loaded.collaborationLimitsProvisioned ? t("provisioned") : t("unprovisioned")}</p>
        ) : null}
      </Card>

      <Card>
        {!loaded ? <p className="text-sm text-slate-600">{t("loadPrompt")}</p> : <>
        <div className="space-y-3">
          {COLLAB_ROLE_FIELDS.map(({ field, label }) => {
            const r = rows[field];
            return (
              <div key={field} className="flex flex-wrap items-center gap-3 rounded-lg border border-plane-100 p-3">
                <span className="w-48 text-sm font-semibold text-ink">{t(label)}</span>
                <input type="number" min={0} aria-label={t("perLearner", { role: t(label) })} value={r.value} disabled={busy || !loaded || r.unlimited || !canManage}
                  onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], value: e.target.value } }))}
                  className="h-9 w-24 rounded-md border border-plane-200 px-2 text-sm text-ink disabled:bg-plane-50" />
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <input type="checkbox" checked={r.unlimited} disabled={busy || !loaded || !canManage} onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], unlimited: e.target.checked } }))} /> {t("unlimited")}
                </label>
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <input type="checkbox" checked={r.allow} disabled={busy || !loaded || !canManage} onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], allow: e.target.checked } }))} /> {t("allow")}
                </label>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <input aria-label={t("version")} value={version} onChange={(e) => setVersion(e.target.value)} placeholder={t("versionPlaceholder")} disabled={busy || !loaded || !canManage}
            className="h-9 flex-1 rounded-md border border-plane-200 px-2 text-sm text-ink" />
          <Button onClick={save} disabled={busy || !loaded || !canManage}>{t("save")}</Button>
        </div>

        </>}

        {msg ? (
          <div role={msg.kind === "err" ? "alert" : undefined}
            className={`mt-3 rounded-lg px-3 py-2 text-sm font-semibold ${msg.kind === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-internal-soft text-internal"}`}>
            {msg.text}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
