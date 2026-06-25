"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, Download } from "lucide-react";
import * as api from "@/lib/api";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import { useToast } from "@/components/primitives/Toast";
import { downloadJson } from "@/lib/download";

export default function PrivacyExportPage() {
  const t = useTranslations("parent.privacy");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const { learners, activeLearner } = useParentLearners();
  const [busy, setBusy] = React.useState<string | null>(null);
  const list = learners.length > 0 ? learners : activeLearner ? [activeLearner] : [];

  const onExport = async (learnerId: string, name: string) => {
    if (busy) return;
    setBusy(learnerId);
    const r = await api.exportLearnerData(learnerId);
    setBusy(null);
    if (r.status === "success") {
      downloadJson(`${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-data-export.json`, r.data);
      toast(t("exportReady"), { tone: "success" });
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
        <span className="grid size-11 place-items-center rounded-[12px] bg-sky-50 text-sky-600"><Download className="size-5" aria-hidden /></span>
        <h1 className="font-heading text-[26px] font-bold text-ink">{t("cards.exportTitle")}</h1>
      </div>
      <p className="mt-2 max-w-[700px] text-[14px] leading-relaxed text-muted">{t("cards.exportBody")}</p>

      <ul className="mt-5 flex max-w-[700px] flex-col gap-3">
        {list.map((l) => (
          <li key={l.id} className="flex items-center gap-3 rounded-[16px] border border-default bg-card p-4">
            <div className="flex-1">
              <div className="text-[14px] font-bold text-ink">{l.firstName}{l.lastName ? ` ${l.lastName}` : ""}</div>
              <div className="text-[12.5px] text-muted">{l.gradeBand}</div>
            </div>
            <button type="button" disabled={busy === l.id} onClick={() => void onExport(l.id, l.firstName)} className="rounded-[10px] bg-primary px-3 py-1.5 text-[13px] font-extrabold text-white enabled:hover:bg-primary-dark disabled:opacity-50">
              {busy === l.id ? t("exporting") : t("exportNow")}
            </button>
          </li>
        ))}
        {list.length === 0 && (
          <li className="rounded-[16px] border border-subtle bg-card p-4 text-[13px] text-muted">{t("noLearners")}</li>
        )}
      </ul>
    </div>
  );
}
