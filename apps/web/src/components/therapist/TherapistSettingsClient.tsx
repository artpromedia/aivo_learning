"use client";

import * as React from "react";
import { ConnectedAccountsPanel } from "@/components/account/ConnectedAccountsPanel";
import { useTranslations } from "next-intl";
import { CreditCard, UserRound } from "lucide-react";
import { initialsFrom } from "@aivo/identity-display";
import type { User } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";

export function TherapistSettingsClient({ user }: { user: User }) {
  const t = useTranslations("therapist.settings");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [editing, setEditing] = React.useState(false);
  const [billingOpen, setBillingOpen] = React.useState(false);
  const [profile, setProfile] = React.useState({ name: user.name, email: user.email });
  const initials = initialsFrom(profile.name);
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
    { label: "Email", value: profile.email || "Not configured" },
    { label: t("credential"), value: "Managed by district roster" },
    { label: t("license"), value: "Managed by district roster" },
  ];

  return (
    <div>
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-base text-muted">{t("subtitle")}</p>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-4">
          <div className="rounded-lg border border-default bg-card p-[22px] shadow-card">
            <div className="mb-[18px] flex items-start justify-between gap-3">
              <div>
                <div className="font-heading text-lg font-bold text-ink">{t("profileTitle")}</div>
                <div className="mt-0.5 text-sm text-muted">{t("profileSubtitle")}</div>
              </div>
              <button type="button" onClick={openEdit} className="rounded-md border border-subtle bg-card px-3.5 py-2 text-sm font-extrabold text-muted-strong hover:bg-surface">{t("edit")}</button>
            </div>
            <div className="flex items-start gap-5">
              <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-pink-700 font-heading text-xl font-bold text-white">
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

          <div className="rounded-lg border border-default bg-card p-[22px] shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("billingTitle")}</div>
            <p className="mb-4 mt-1 text-sm leading-relaxed text-muted">Billing access is managed through the parent or organization billing service.</p>
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-subtle bg-surface px-4 py-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-pink-50">
                <CreditCard className="size-5 text-pink-700" aria-hidden />
              </span>
              <div className="min-w-[180px] flex-1">
                <div className="text-sm font-extrabold text-ink">{t("invoicingTitle")}</div>
                <div className="text-xs text-muted">No therapist self-service invoice data is exposed on this surface.</div>
              </div>
              <button type="button" onClick={() => setBillingOpen(true)} className="rounded-md bg-pink-700 px-4 py-2.5 text-sm font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("manage")}</button>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-pink-200 bg-pink-50/60 p-5">
          <div className="mb-2 font-heading text-base font-bold text-pink-800">{t("twoWaysTitle")}</div>
          {[t("twoWaysDistrict"), t("twoWaysParent")].map((line) => {
            const idx = line.indexOf(":");
            const label = line.slice(0, idx);
            const rest = line.slice(idx + 1);
            return (
              <p key={label} className="mb-2.5 text-xs leading-relaxed text-pink-900/80 last:mb-0">
                <b>{label}:</b>{rest}
              </p>
            );
          })}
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
            <button type="button" onClick={saveProfile} disabled={saving} className="rounded-md bg-pink-700 px-4 py-2 text-sm font-extrabold text-white hover:brightness-105 disabled:opacity-60">{tc("actions.save")}</button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div>
            <Label htmlFor="therapist-name">{t("name")}</Label>
            <Input id="therapist-name" value={draft.name} onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))} />
          </div>
          <div>
            <Label htmlFor="therapist-email">Email</Label>
            <Input id="therapist-email" type="email" value={draft.email} onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))} />
          </div>
        </div>
      </Modal>

      <Modal
        open={billingOpen}
        onClose={() => setBillingOpen(false)}
        title={t("billingTitle")}
        description="Billing access is managed through the parent or organization billing service."
        icon={
          <span className="grid size-12 place-items-center rounded-lg bg-pink-50">
            <CreditCard className="size-6 text-pink-700" aria-hidden />
          </span>
        }
        footer={
          <button type="button" onClick={() => setBillingOpen(false)} className="rounded-md bg-pink-700 px-4 py-2 text-sm font-extrabold text-white hover:brightness-105">{tc("actions.done")}</button>
        }
      >
        <dl className="flex flex-col gap-3">
          <div className="flex items-center justify-between rounded-lg border border-subtle bg-surface px-4 py-3">
            <dt className="text-sm font-extrabold text-ink">{t("invoicingTitle")}</dt>
            <dd className="text-sm font-bold text-muted">Managed outside therapist settings</dd>
          </div>
        </dl>
      </Modal>

      {/* Linked sign-in identities — same surface as mobile Settings */}
      <ConnectedAccountsPanel />
    </div>
  );
}
