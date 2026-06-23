"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AdminSettings, Result, User } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { useResult } from "@/lib/api/useResult";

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

function SettingToggle({
  on,
  onToggle,
  label,
}: {
  on: boolean;
  onToggle: (next: boolean) => Promise<boolean>;
  label: string;
}) {
  const [value, setValue] = React.useState(on);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setValue(on);
  }, [on]);

  const toggle = async () => {
    const next = !value;
    setValue(next);
    setSaving(true);
    const ok = await onToggle(next);
    setSaving(false);
    if (!ok) setValue(value);
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      disabled={saving}
      onClick={toggle}
      className={cn(
        "flex h-6 w-[42px] shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60",
        value ? "justify-end bg-primary" : "justify-start bg-[#D6CFC2]",
      )}
    >
      <span className="size-5 rounded-full bg-white shadow-sm" />
    </button>
  );
}

export function AdminSettingsClient({ user }: { user: AdminUserProfile }) {
  const t = useTranslations("admin.settings");
  const tc = useTranslations("common");
  const { toast } = useToast();

  const settings = useResult(() => api.getAdminSettings(), []);
  const [profile, setProfile] = React.useState({ name: user.name, email: user.email });
  const [editing, setEditing] = React.useState(false);

  const fields = [
    { label: t("name"), value: profile.name },
    { label: t("email"), value: profile.email || "Not set" },
    { label: t("role"), value: displayRole(user.role) },
  ];

  const saveSetting = async (
    fn: () => Promise<Result<{ enabled: boolean }>>,
    ok: string,
  ): Promise<boolean> => {
    const r = await fn();
    if (r.status === "success") {
      toast(ok, { tone: "success" });
      settings.reload();
      return true;
    }
    toast(tc("states.errorTitle"), { tone: "error" });
    return false;
  };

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
          <div className="font-heading text-[17px] font-bold text-ink">{t("workspaceTitle")}</div>
          <p className="mb-4 mt-0.5 text-[13px] text-muted">{t("workspaceSub")}</p>
          {settings.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
          {settings.status === "error" && <ErrorState title={tc("states.errorTitle")} onRetry={settings.reload} retryLabel={tc("actions.tryAgain")} />}
          {settings.status === "success" && settings.data && (
            <WorkspaceSettings
              value={settings.data}
              saveSetting={saveSetting}
              savedText={tc("states.savedToast")}
            />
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

function WorkspaceSettings({
  value,
  saveSetting,
  savedText,
}: {
  value: AdminSettings;
  saveSetting: (fn: () => Promise<Result<{ enabled: boolean }>>, ok: string) => Promise<boolean>;
  savedText: string;
}) {
  const t = useTranslations("admin.settings");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3.5">
        <div className="flex-1"><div className="text-[13.5px] font-extrabold text-ink">{t("twoFa")}</div><div className="text-xs text-muted-faint">{t("twoFaSub")}</div></div>
        <SettingToggle on={value.adminMfaRequired} label={t("twoFa")} onToggle={(next) => saveSetting(() => api.setAdminMfaRequired(next), savedText)} />
      </div>
      <div className="h-px bg-subtle" />
      <div className="flex items-center gap-3.5">
        <div className="flex-1"><div className="text-[13.5px] font-extrabold text-ink">{t("audit")}</div><div className="text-xs text-muted-faint">{t("auditSub")}</div></div>
        <SettingToggle on={value.auditLogging} label={t("audit")} onToggle={(next) => saveSetting(() => api.setAuditLogging(next), savedText)} />
      </div>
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
