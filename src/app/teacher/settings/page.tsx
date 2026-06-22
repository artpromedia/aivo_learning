"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";

function Toggle({ on, onChange }: { on: boolean; onChange?: (next: boolean) => void }) {
  const [v, setV] = React.useState(on);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={v}
      onClick={() => setV((x) => { const next = !x; onChange?.(next); return next; })}
      className={cn("flex h-6 w-[42px] shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", v ? "justify-end bg-teal-600" : "justify-start bg-[#D6CFC2]")}
    >
      <span className="size-5 rounded-full bg-white shadow-sm" />
    </button>
  );
}

export default function TeacherSettingsPage() {
  const t = useTranslations("teacher.settings");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [editing, setEditing] = React.useState(false);

  const persistPref = async (fn: (enabled: boolean) => Promise<{ status: string }>, enabled: boolean) => {
    const r = await fn(enabled);
    if (r.status === "success") toast(t("savedToast"), { tone: "success" });
    else toast(tc("states.errorTitle"), { tone: "error" });
  };
  const fields = [
    { label: t("name"), value: t("nameValue") },
    { label: t("role"), value: t("roleValue") },
    { label: t("school"), value: t("schoolValue") },
    { label: t("room"), value: t("roomValue") },
  ];

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-4">
          <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">
            <div className="mb-[18px] flex items-start justify-between gap-3">
              <div>
                <div className="font-heading text-[17px] font-bold text-ink">{t("profileTitle")}</div>
                <div className="mt-0.5 text-[13px] text-muted">{t("profileSubtitle")}</div>
              </div>
              {editing ? (
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditing(false)} className="rounded-[11px] border border-subtle bg-card px-3.5 py-2 text-[13px] font-extrabold text-muted-strong hover:bg-surface">{t("cancel")}</button>
                  <button type="button" onClick={() => { setEditing(false); toast(t("savedToast"), { tone: "success" }); }} className="rounded-[11px] bg-teal-600 px-4 py-2 text-[13px] font-extrabold text-white">{t("save")}</button>
                </div>
              ) : (
                <button type="button" onClick={() => setEditing(true)} className="rounded-[11px] border border-subtle bg-card px-3.5 py-2 text-[13px] font-extrabold text-muted-strong hover:bg-surface">{t("edit")}</button>
              )}
            </div>
            <div className="flex items-start gap-5">
              <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-teal-600 font-heading text-[21px] font-bold text-white">MA</span>
              <div className="grid flex-1 gap-4 sm:grid-cols-2">
                {fields.map((f) => (
                  <div key={f.label}>
                    <div className="mb-1 text-xs font-bold text-muted-faint">{f.label}</div>
                    {editing ? (
                      <input defaultValue={f.value} className="h-11 w-full rounded-[11px] border border-subtle bg-card px-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
                    ) : (
                      <div className="text-[14.5px] font-bold text-ink">{f.value}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-[18px] border border-default bg-card p-[22px] shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("prefsTitle")}</div>
            <div className="flex items-center gap-3.5">
              <div className="flex-1">
                <div className="text-[13.5px] font-extrabold text-ink">{t("familyNotifTitle")}</div>
                <div className="text-xs text-muted-faint">{t("familyNotifBody")}</div>
              </div>
              <Toggle on onChange={(v) => persistPref(api.setScheduledExports, v)} />
            </div>
            <div className="h-px bg-subtle" />
            <div className="flex items-center gap-3.5">
              <div className="flex-1">
                <div className="text-[13.5px] font-extrabold text-ink">{t("iepReminderTitle")}</div>
                <div className="text-xs text-muted-faint">{t("iepReminderBody")}</div>
              </div>
              <Toggle on onChange={(v) => persistPref(api.setAuditLogging, v)} />
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-teal-200 bg-teal-50/60 p-5">
          <div className="mb-2 flex items-center gap-2 font-heading text-[15px] font-bold text-teal-700">
            <Lock className="size-[18px]" aria-hidden /> {t("billingTitle")}
          </div>
          <p className="text-[13px] leading-relaxed text-teal-800">{t("billingBody")}</p>
        </div>
      </div>
    </div>
  );
}
