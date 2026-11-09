"use client";

import * as React from "react";
import { ConnectedAccountsPanel } from "@/components/account/ConnectedAccountsPanel";
import { useTranslations } from "next-intl";
import { Lock, UserRound } from "lucide-react";
import { initialsFrom } from "@aivo/identity-display";
import type { User } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { TeacherPageHeader, TEACHER_PRIMARY_BUTTON, TEACHER_SECONDARY_BUTTON } from "@/components/teacher/ui/TeacherPage";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";

function Toggle({ on, disabled, onChange, label }: { on: boolean; disabled?: boolean; onChange: (next: boolean) => void; label?: string }) {
  const [v, setV] = React.useState(on);
  React.useEffect(() => setV(on), [on]);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={v}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        const next = !v;
        setV(next);
        onChange(next);
      }}
      className={cn(
        "flex h-6 w-[42px] shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-not-allowed disabled:opacity-60",
        v ? "justify-end bg-action" : "justify-start bg-slate-300",
      )}
    >
      <span className="size-5 rounded-full bg-white shadow-sm" />
    </button>
  );
}

export function TeacherSettingsClient({ user }: { user: User }) {
  const t = useTranslations("teacher.settings");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const prefs = useResult(() => api.getNotificationPreferences(user.id), [user.id]);
  const [editing, setEditing] = React.useState(false);
  const [profile, setProfile] = React.useState({ name: user.name, email: user.email });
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
      toast(t("savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  const persistPref = async (patch: NonNullable<api.NotificationPreferences["push"]>) => {
    const next: api.NotificationPreferences = {
      ...(prefs.data ?? {}),
      push: { ...(prefs.data?.push ?? {}), ...patch },
    };
    const r = await api.updateNotificationPreferences(user.id, next);
    if (r.status === "success") {
      prefs.reload();
      toast(t("savedToast"), { tone: "success" });
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  const fields = [
    { key: "name", label: t("name"), value: profile.name },
    { key: "email", label: t("email"), value: profile.email || t("notConfigured") },
    { key: "role", label: t("role"), value: user.role },
    { key: "tenant", label: t("school"), value: user.tenantId || t("notAssigned") },
  ];
  const initials = initialsFrom(profile.name);
  const prefsLoading = prefs.status === "loading";
  const push = prefs.data?.push ?? {};

  return (
    <div>
      <TeacherPageHeader title={t("title")} description={t("subtitle")} />

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-4">
          <div className="rounded-lg border border-default bg-card p-4 sm:p-5">
            <div className="mb-[18px] flex items-start justify-between gap-3">
              <div>
                <div className="font-heading text-lg font-bold text-ink">{t("profileTitle")}</div>
                <div className="mt-0.5 text-sm text-muted">{t("profileSubtitle")}</div>
              </div>
              {editing ? (
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditing(false)} className={TEACHER_SECONDARY_BUTTON}>{t("cancel")}</button>
                  <button type="button" onClick={saveProfile} disabled={saving} className={TEACHER_PRIMARY_BUTTON}>{t("save")}</button>
                </div>
              ) : (
                <button type="button" onClick={openEdit} className="rounded-md border border-subtle bg-card px-3.5 py-2 text-sm font-extrabold text-muted-strong hover:bg-surface">{t("edit")}</button>
              )}
            </div>
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:gap-5">
                <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-action font-heading text-xl font-bold text-white">
                  {initials || <UserRound className="size-6" aria-hidden />}
                </span>
              <div className="grid min-w-0 w-full flex-1 gap-4 sm:grid-cols-2">
                {fields.map((f) => (
                  <div key={f.key}>
                    <label className="mb-1 block text-xs font-bold text-ink-2" htmlFor={editing && (f.key === "name" || f.key === "email") ? `teacher-profile-${f.key}` : undefined}>{f.label}</label>
                    {editing && (f.key === "name" || f.key === "email") ? (
                      <input
                        id={`teacher-profile-${f.key}`}
                        value={f.key === "name" ? draft.name : draft.email}
                        type={f.key === "email" ? "email" : "text"}
                        onChange={(event) => setDraft((p) => ({ ...p, [f.key]: event.target.value }))}
                        className="h-11 w-full rounded-md border border-subtle bg-card px-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-action"
                      />
                    ) : (
                      <div className="text-sm font-bold text-ink">{f.value}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-lg border border-default bg-card p-4 sm:p-5">
            <div className="font-heading text-base font-bold text-ink">{t("prefsTitle")}</div>
            <div className="flex items-center gap-3.5">
              <div className="flex-1">
                <div className="text-sm font-extrabold text-ink">{t("familyNotifTitle")}</div>
                <div className="text-xs text-muted-faint">{t("familyNotifBody")}</div>
              </div>
              <Toggle label={t("familyNotifTitle")} on={push.progressUpdates !== false} disabled={prefsLoading} onChange={(v) => void persistPref({ progressUpdates: v })} />
            </div>
            <div className="h-px bg-subtle" />
            <div className="flex items-center gap-3.5">
              <div className="flex-1">
                <div className="text-sm font-extrabold text-ink">{t("iepReminderTitle")}</div>
                <div className="text-xs text-muted-faint">{t("iepReminderBody")}</div>
              </div>
              <Toggle label={t("iepReminderTitle")} on={push.sessionReminders !== false} disabled={prefsLoading} onChange={(v) => void persistPref({ sessionReminders: v })} />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-5">
          <div className="mb-2 flex items-center gap-2 font-heading text-base font-bold text-teal-700">
            <Lock className="size-[18px]" aria-hidden /> {t("billingTitle")}
          </div>
          <p className="text-sm leading-relaxed text-teal-800">{t("billingBody")}</p>
        </div>
      </div>

      {/* Linked sign-in identities — same surface as mobile Settings */}
      <ConnectedAccountsPanel />
    </div>
  );
}
