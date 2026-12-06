"use client";

import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, Download } from "lucide-react";
import * as api from "@/lib/api";
import { learnerGradeText } from "@/lib/family/learner-placement-text";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import { useToast } from "@/components/primitives/Toast";
import { downloadJson } from "@/lib/download";
import { SchoolRecordsRequestSection } from "@/components/parent/privacy/SchoolRecordsRequestSection";

export default function PrivacyExportPage() {
  const t = useTranslations("parent.privacy");
  const tc = useTranslations("common");
  const tMeta = useTranslations("mobile.components.learnerMeta");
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
    <ParentPageSurface><div>
      <Link href="/parent/privacy" className="inline-flex items-center gap-1.5 text-sm font-bold text-action hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> {t("title")}
      </Link>
      <div className="mt-3 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-lg bg-sky-50 text-sky-700"><Download className="size-5" aria-hidden /></span>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("cards.exportTitle")}</h1>
      </div>
      <p className="mt-2 max-w-[880px] text-sm leading-relaxed text-muted">{t("cards.exportBody")}</p>

      <ul className="mt-5 flex max-w-[880px] flex-col gap-3">
        {list.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-default bg-card p-4">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-ink">{l.firstName}{l.lastName ? ` ${l.lastName}` : ""}</div>
              {/* The band is worded through the grade vocabulary, never printed as "3-5". */}
              <div className="text-xs text-muted">{learnerGradeText(tMeta, l) ?? ""}</div>
            </div>
            <button type="button" data-testid={`privacy-export-${l.id}`} disabled={busy === l.id} onClick={() => void onExport(l.id, l.firstName)} className="rounded-md bg-action px-3 py-1.5 text-sm font-extrabold text-white enabled:hover:bg-action-hover disabled:opacity-50">
              {busy === l.id ? t("exporting") : t("exportNow")}
            </button>
          </li>
        ))}
        {list.length === 0 && (
          <li className="rounded-lg border border-subtle bg-card p-4 text-sm text-muted">{t("noLearners")}</li>
        )}
      </ul>

      <div className="max-w-[880px]">
        <SchoolRecordsRequestSection />
      </div>
    </div></ParentPageSurface>
  );
}
