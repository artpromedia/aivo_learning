"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";

function Toggle({ on }: { on: boolean }) {
  const [v, setV] = React.useState(on);
  return (
    <button type="button" role="switch" aria-checked={v} onClick={() => setV((x) => !x)} className={cn("flex h-6 w-[42px] shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", v ? "justify-end bg-primary" : "justify-start bg-[#D6CFC2]")}>
      <span className="size-5 rounded-full bg-white shadow-sm" />
    </button>
  );
}

export default function AdminSettingsPage() {
  const t = useTranslations("admin.settings");
  const { toast } = useToast();
  const [editing, setEditing] = React.useState(false);
  const fields = [
    { label: t("name"), value: "Alex Rivera" },
    { label: t("email"), value: "alex@aivolearning.com" },
    { label: t("role"), value: "Platform Super Admin" },
  ];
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
            <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-primary font-heading text-[21px] font-bold text-white">AR</span>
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
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex-1"><div className="text-[13.5px] font-extrabold text-ink">{t("twoFa")}</div><div className="text-xs text-muted-faint">{t("twoFaSub")}</div></div>
              <Toggle on />
            </div>
            <div className="h-px bg-subtle" />
            <div className="flex items-center gap-3.5">
              <div className="flex-1"><div className="text-[13.5px] font-extrabold text-ink">{t("audit")}</div><div className="text-xs text-muted-faint">{t("auditSub")}</div></div>
              <Toggle on />
            </div>
          </div>
        </div>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title={t("profileTitle")} description={t("profileSub")}
        footer={<button type="button" onClick={() => { toast(t("editToast"), { tone: "success" }); setEditing(false); }} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple">{t("edit")}</button>}>
        <div className="flex flex-col gap-3">
          {fields.map((f) => (
            <label key={f.label} className="block">
              <span className="mb-1 block text-xs font-bold text-muted-faint">{f.label}</span>
              <input defaultValue={f.value} className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
            </label>
          ))}
        </div>
      </Modal>
    </div>
  );
}
