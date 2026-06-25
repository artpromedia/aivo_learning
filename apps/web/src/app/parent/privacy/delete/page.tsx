"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import { useToast } from "@/components/primitives/Toast";

export default function PrivacyDeletePage() {
  const t = useTranslations("parent.privacy");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const { learners, activeLearner, reload } = useParentLearners();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  const list = learners.length > 0 ? learners : activeLearner ? [activeLearner] : [];

  const onErase = async (learnerId: string) => {
    if (busy) return;
    setBusy(learnerId);
    const r = await api.eraseLearnerData(learnerId);
    setBusy(null);
    setConfirmId(null);
    if (r.status === "success") {
      toast(t("deleteRequested"), { tone: "success" });
      reload?.();
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  };

  return (
    <div>
      <Link href="/parent/privacy" className="inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> {t("title")}
      </Link>
      <div className="mt-3 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-[12px] bg-red-50 text-error"><Trash2 className="size-5" aria-hidden /></span>
        <h1 className="font-heading text-[26px] font-bold text-ink">{t("cards.deleteTitle")}</h1>
      </div>
      <p className="mt-2 max-w-[700px] text-[14px] leading-relaxed text-muted">{t("cards.deleteBody")}</p>

      <ul className="mt-5 flex max-w-[700px] flex-col gap-3">
        {list.map((l) => (
          <li key={l.id} className="rounded-[16px] border border-default bg-card p-4">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <div className="text-[14px] font-bold text-ink">{l.firstName}{l.lastName ? ` ${l.lastName}` : ""}</div>
                <div className="text-[12.5px] text-muted">{l.gradeBand}</div>
              </div>
              {confirmId === l.id ? (
                <>
                  <button type="button" onClick={() => setConfirmId(null)} className="rounded-[10px] border border-default bg-surface px-3 py-1.5 text-[13px] font-bold text-ink hover:bg-card">{t("cancel")}</button>
                  <button type="button" disabled={busy === l.id} onClick={() => void onErase(l.id)} className="rounded-[10px] bg-error px-3 py-1.5 text-[13px] font-extrabold text-white enabled:hover:brightness-110 disabled:opacity-50">
                    {busy === l.id ? t("deleting") : t("confirmDelete")}
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmId(l.id)} className="rounded-[10px] border border-error bg-card px-3 py-1.5 text-[13px] font-extrabold text-error hover:bg-red-50">{t("deleteData")}</button>
              )}
            </div>
            {confirmId === l.id && (
              <p className="mt-3 text-[12.5px] leading-relaxed text-error">{t("deleteWarning")}</p>
            )}
          </li>
        ))}
        {list.length === 0 && (
          <li className="rounded-[16px] border border-subtle bg-card p-4 text-[13px] text-muted">{t("noLearners")}</li>
        )}
      </ul>
    </div>
  );
}
