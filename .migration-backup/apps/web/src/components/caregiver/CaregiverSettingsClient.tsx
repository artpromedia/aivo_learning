"use client";

import * as React from "react";
import { ConnectedAccountsPanel } from "@/components/account/ConnectedAccountsPanel";
import { useTranslations } from "next-intl";
import { Check, UserRound, X } from "lucide-react";
import { initialsFrom } from "@aivo/identity-display";
import type { User } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import * as api from "@/lib/api";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
import { useCaregiverScope } from "./CaregiverScope";
import { CarePage, CarePageHeader } from "@/components/care-workspace/CarePage";

export function CaregiverSettingsClient({ user }: { user: User }) {
  const t = useTranslations("caregiver.settings");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const { has } = useCaregiverScope();
  const [profile, setProfile] = React.useState({ name: user.name, email: user.email });
  const initials = initialsFrom(profile.name);
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(profile);
  const [saving, setSaving] = React.useState(false);

  const openEdit = () => {
    setDraft(profile);
    setEditing(true);
  };

  const saveProfile = async () => {
    setSaving(true);
    const r = await api.updateProfile({ name: draft.name, email: draft.email });
    setSaving(false);
    if (r.status === "success") {
      setProfile(draft);
      setEditing(false);
      toast(tc("states.savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  const fields = [
    { label: t("name"), value: profile.name },
    { label: t("emailLabel"), value: profile.email || t("notConfigured") },
    { label: t("relationship"), value: t("relationshipManaged") },
    { label: t("caringFor"), value: t("caringForManaged") },
  ];
  // Real, per-grant capabilities from the caregiver's effective permission set
  // (was a hardcoded allow/deny list shown to every caregiver). Billing and
  // privacy are never part of a caregiver grant — those stay parent-only.
  const perms: { key: string; allowed: boolean }[] = [
    { key: "progress", allowed: has("caregiver.progress.view") },
    { key: "messages", allowed: has("caregiver.message.teacher") },
    { key: "calendar", allowed: has("caregiver.schedule.view") },
    { key: "billing", allowed: false },
    { key: "privacy", allowed: false },
  ];

  return (
    <CarePage>
      <CarePageHeader title={t("title")} description={t("subtitle")} />

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-lg border border-default bg-card p-[22px] ">
          <div className="mb-[18px] flex items-start justify-between gap-3">
            <div>
              <div className="font-heading text-lg font-bold text-ink">{t("profileTitle")}</div>
              <div className="mt-0.5 text-sm text-muted">{t("profileSubtitle")}</div>
            </div>
            <button type="button" onClick={openEdit} className="rounded-md border border-subtle bg-card px-3.5 py-2 text-sm font-extrabold text-muted-strong hover:bg-surface">{t("edit")}</button>
          </div>
          <div className="flex items-start gap-5">
            <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-amber-500 font-heading text-xl font-bold text-white">
              {initials || <UserRound className="size-6" aria-hidden />}
            </span>
            <div className="grid flex-1 gap-4 sm:grid-cols-2">
              {fields.map((f) => (
                <div key={f.label}>
                  <div className="mb-1 text-xs font-bold text-muted-faint">{f.label}</div>
                  <div className="text-sm font-bold text-ink">{f.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-default bg-card p-5 ">
          <div className="font-heading text-base font-bold text-ink">{t("accessHeading")}</div>
          <p className="mb-3.5 mt-0.5 text-xs text-muted">Care-team access is resolved by the family collaboration service.</p>
          <div className="flex flex-col gap-2.5">
            {perms.map((p) => (
              <div key={p.key} className="flex items-center gap-2.5">
                <span className={cn("grid size-[22px] shrink-0 place-items-center rounded-full", p.allowed ? "bg-emerald-50" : "bg-slate-100")}>
                  {p.allowed
                    ? <Check className="size-3.5 text-emerald-600" strokeWidth={2.6} aria-hidden />
                    : <X className="size-3.5 text-muted-faint" strokeWidth={2.4} aria-hidden />}
                </span>
                <span className={cn("text-sm font-bold", p.allowed ? "text-ink" : "text-muted-faint")}>
                  {t(`perms.${p.key}`)}
                  {!p.allowed && <span className="ml-1.5 text-xs font-bold text-muted-faint">{t("parentOnly")}</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title={t("profileTitle")}
        description={t("profileSubtitle")}
        footer={
          <>
            <button type="button" onClick={() => setEditing(false)} className="rounded-md border border-subtle bg-card px-4 py-2 text-sm font-extrabold text-muted-strong hover:bg-surface">{tc("actions.cancel")}</button>
            <button type="button" onClick={saveProfile} disabled={saving} className="rounded-sm bg-action px-4 py-2 text-sm font-bold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-not-allowed disabled:opacity-60">{tc("actions.save")}</button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div>
            <Label htmlFor="caregiver-name">{t("name")}</Label>
            <Input id="caregiver-name" containerClassName="border-default bg-card focus-within:border-action focus-within:ring-0" value={draft.name} onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))} />
          </div>
          <div>
            <Label htmlFor="caregiver-email">Email</Label>
            <Input id="caregiver-email" type="email" containerClassName="border-default bg-card focus-within:border-action focus-within:ring-0" value={draft.email} onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))} />
          </div>
        </div>
      </Modal>

      {/* Linked sign-in identities — same surface as mobile Settings */}
      <ConnectedAccountsPanel />
    </CarePage>
  );
}
