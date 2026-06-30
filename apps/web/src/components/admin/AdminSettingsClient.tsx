"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Building2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { User } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";

type AdminUserProfile = Pick<User, "name" | "email" | "role" | "initials">;

function displayRole(role: User["role"]): string {
  return role
    .split("_")
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}

function initialsFor(name: string, fallback: string): string {
  const next = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return next || fallback || "?";
}

/**
 * Customer admin account page (`/admin/settings`).
 *
 * Scope: this app serves ONLY org administrators (district / school / SPED
 * lead) — platform operators live on the isolated control plane. So this page
 * shows the admin's own profile plus a pointer to their ORG-scoped settings; it
 * does NOT render platform-wide policy toggles (require-2FA, audit-logging),
 * which are platform control-plane concerns. Those previously called
 * `/api/admin-svc/settings/platform`, which 403s for every customer admin (the
 * platform namespace rejects non-platform roles) — so the card was always
 * broken here. District-scoped settings are managed at `/admin/district/settings`.
 */
export function AdminSettingsClient({ user }: { user: AdminUserProfile }) {
  const t = useTranslations("admin.settings");
  const [profile, setProfile] = React.useState({ name: user.name, email: user.email });
  const [editing, setEditing] = React.useState(false);

  const fields = [
    { label: t("name"), value: profile.name },
    { label: t("email"), value: profile.email || "Not set" },
    { label: t("role"), value: displayRole(user.role) },
  ];

  const isDistrictAdmin = user.role === "district_admin";

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("sub")}</p>

      <div className="grid max-w-[860px] gap-4 lg:grid-cols-2">
        <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">
          <div className="mb-[18px] flex items-start justify-between gap-3">
            <div>
              <div className="font-heading text-[17px] font-bold text-ink">{t("profileTitle")}</div>
              <div className="mt-0.5 text-[13px] text-muted">{t("profileSub")}</div>
            </div>
            <button type="button" onClick={() => setEditing(true)} className="rounded-[11px] border border-subtle bg-card px-3.5 py-2 text-[13px] font-extrabold text-muted-strong hover:bg-surface">{t("edit")}</button>
          </div>
          <div className="flex items-start gap-5">
            <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-primary font-heading text-[21px] font-bold text-white">
              {initialsFor(profile.name, user.initials)}
            </span>
            <div className="flex-1 space-y-3.5">
              {fields.map((f) => (
                <div key={f.label}>
                  <div className="text-xs font-bold text-muted-faint">{f.label}</div>
                  <div className="text-[14.5px] font-bold text-ink">{f.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-surface">
              <Building2 className="size-5 text-primary" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="font-heading text-[17px] font-bold text-ink">{t("orgTitle")}</div>
              <p className="mt-0.5 text-[13px] text-muted">
                {isDistrictAdmin ? t("orgSubDistrict") : t("orgManagedBySchool")}
              </p>
            </div>
          </div>
          {isDistrictAdmin && (
            <Link
              href="/admin/district/settings"
              className="mt-4 inline-flex items-center gap-1.5 rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-[13px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("orgLinkDistrict")}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
      </div>

      {editing && (
        <EditProfileModal
          initial={profile}
          onClose={() => setEditing(false)}
          onSaved={(next) => { setProfile(next); setEditing(false); }}
        />
      )}
    </div>
  );
}

function EditProfileModal({ initial, onClose, onSaved }: { initial: { name: string; email: string }; onClose: () => void; onSaved: (next: { name: string; email: string }) => void }) {
  const t = useTranslations("admin.settings");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [name, setName] = React.useState(initial.name);
  const [email, setEmail] = React.useState(initial.email);
  const [saving, setSaving] = React.useState(false);

  const submit = async () => {
    setSaving(true);
    const r = await api.updateProfile({ name: name.trim(), email: email.trim() });
    setSaving(false);
    if (r.status === "success") {
      toast(tc("states.savedToast"), { tone: "success" });
      onSaved({ name: name.trim(), email: email.trim() });
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("profileTitle")}
      description={t("editToast")}
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={submit} disabled={saving}>{tc("actions.save")}</Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>{tc("actions.cancel")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5 text-left">
        <div>
          <Label htmlFor="profile-name">{t("name")}</Label>
          <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="profile-email">{t("email")}</Label>
          <Input id="profile-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
