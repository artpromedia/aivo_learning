"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { CreditCard } from "lucide-react";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";

export default function TherapistSettingsPage() {
  const t = useTranslations("therapist.settings");
  const { toast } = useToast();
  const [editing, setEditing] = React.useState(false);
  const [managing, setManaging] = React.useState(false);
  const fields = [
    { label: t("name"), value: t("nameValue") },
    { label: t("credential"), value: t("credentialValue") },
    { label: t("specialty"), value: t("specialtyValue") },
    { label: t("license"), value: t("licenseValue") },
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
              <button type="button" onClick={() => setEditing(true)} className="rounded-[11px] border border-subtle bg-card px-3.5 py-2 text-[13px] font-extrabold text-muted-strong hover:bg-surface">{t("edit")}</button>
            </div>
            <div className="flex items-start gap-5">
              <span className="grid size-[60px] shrink-0 place-items-center rounded-full bg-pink-700 font-heading text-[21px] font-bold text-white">DR</span>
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

          <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("billingTitle")}</div>
            <p className="mb-4 mt-1 text-[13px] leading-relaxed text-muted">{t("billingBody", { count: 4 })}</p>
            <div className="flex flex-wrap items-center gap-4 rounded-[14px] border border-subtle bg-surface px-4 py-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-pink-50">
                <CreditCard className="size-5 text-pink-700" aria-hidden />
              </span>
              <div className="min-w-[180px] flex-1">
                <div className="text-[13.5px] font-extrabold text-ink">{t("invoicingTitle")}</div>
                <div className="text-xs text-muted">{t("invoicingBody", { count: 4, date: "May 30" })}</div>
              </div>
              <button type="button" onClick={() => setManaging(true)} className="rounded-[11px] bg-pink-700 px-4 py-2.5 text-[13px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("manage")}</button>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-pink-200 bg-pink-50/60 p-5">
          <div className="mb-2 font-heading text-[15px] font-bold text-pink-800">{t("twoWaysTitle")}</div>
          {[t("twoWaysDistrict"), t("twoWaysParent")].map((line) => {
            const idx = line.indexOf(":");
            const label = line.slice(0, idx);
            const rest = line.slice(idx + 1);
            return (
              <p key={label} className="mb-2.5 text-[12.5px] leading-relaxed text-pink-900/80 last:mb-0">
                <b>{label}:</b>{rest}
              </p>
            );
          })}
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
      <Modal open={managing} onClose={() => setManaging(false)} title={t("invoicingTitle")} description={t("invoicingBody", { count: 4, date: "May 30" })}
        footer={<button type="button" onClick={() => { toast(t("manage"), { tone: "success" }); setManaging(false); }} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple">{t("manage")}</button>} />
    </div>
  );
}
