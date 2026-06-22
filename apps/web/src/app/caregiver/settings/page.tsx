"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";

const LEARNER_NAME = "Liam";

export default function CaregiverSettingsPage() {
  const t = useTranslations("caregiver.settings");
  const { toast } = useToast();
  const [editing, setEditing] = React.useState(false);
  const fields = [
    { label: t("name"), value: t("nameValue") },
    { label: t("relationship"), value: t("relationshipValue") },
    { label: t("invitedBy"), value: "Sarah Hill" },
    { label: t("caringFor"), value: LEARNER_NAME },
  ];
  // Permission rows — billing & privacy are parent-only (the caregiver boundary).
  const perms: { key: string; allowed: boolean }[] = [
    { key: "progress", allowed: true },
    { key: "messages", allowed: true },
    { key: "calendar", allowed: true },
    { key: "billing", allowed: false },
    { key: "privacy", allowed: false },
  ];

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">
          <div className="mb-[18px] flex items-start justify-between gap-3">
            <div>
              <div className="font-heading text-[17px] font-bold text-ink">{t("profileTitle")}</div>
              <div className="mt-0.5 text-[13px] text-muted">{t("profileSubtitle")}</div>
            </div>
            <button type="button" onClick={() => setEditing(true)} className="rounded-[11px] border border-subtle bg-card px-3.5 py-2 text-[13px] font-extrabold text-muted-strong hover:bg-surface">{t("edit")}</button>
          </div>
          <div className="flex items-start gap-5">
            <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-amber-500 font-heading text-[21px] font-bold text-white">GL</span>
            <div className="grid flex-1 gap-4 sm:grid-cols-2">
              {fields.map((f) => (
                <div key={f.label}>
                  <div className="mb-1 text-xs font-bold text-muted-faint">{f.label}</div>
                  <div className="text-[14.5px] font-bold text-ink">{f.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="font-heading text-base font-bold text-ink">{t("accessHeading")}</div>
          <p className="mb-3.5 mt-0.5 text-[12.5px] text-muted">{t("accessSub", { inviter: "Sarah" })}</p>
          <div className="flex flex-col gap-2.5">
            {perms.map((p) => (
              <div key={p.key} className="flex items-center gap-2.5">
                <span className={cn("grid size-[22px] shrink-0 place-items-center rounded-full", p.allowed ? "bg-emerald-50" : "bg-slate-100")}>
                  {p.allowed
                    ? <Check className="size-3.5 text-emerald-600" strokeWidth={2.6} aria-hidden />
                    : <X className="size-3.5 text-muted-faint" strokeWidth={2.4} aria-hidden />}
                </span>
                <span className={cn("text-[13px] font-bold", p.allowed ? "text-ink" : "text-muted-faint")}>
                  {t(`perms.${p.key}`)}
                  {!p.allowed && <span className="ml-1.5 text-[11.5px] font-bold text-muted-faint">{t("parentOnly")}</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title={t("profileTitle")} description={t("profileSubtitle")}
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
