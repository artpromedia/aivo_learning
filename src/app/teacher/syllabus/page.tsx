"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Upload, FileText, Info } from "lucide-react";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";

const TEACHER_ID = "ms-johnson";

export default function TeacherSyllabusPage() {
  const t = useTranslations("teacher.syllabus");
  const { toast } = useToast();
  const files = t.raw("files") as { name: string; meta: string; status: "aligned" | "processing" }[];

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <div className="mb-4 rounded-[18px] border-2 border-dashed border-primary-light/50 bg-surface/60 p-10 text-center">
            <span className="mb-3 inline-flex size-14 items-center justify-center rounded-[15px] bg-primary/10">
              <Upload className="size-7 text-primary" aria-hidden />
            </span>
            <div className="font-heading text-lg font-bold text-ink">{t("drop")}</div>
            <p className="mb-4 mt-1 text-[13.5px] text-muted">{t("formats")}</p>
            <button
              type="button"
              onClick={() => api.uploadSyllabus(TEACHER_ID, "syllabus.pdf").then(() => toast(t("uploadedToast"), { tone: "success" }))}
              className="rounded-xl bg-gradient-primary px-6 py-3 text-sm font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("choose")}
            </button>
          </div>

          <div className="mb-3 font-heading text-base font-bold text-ink">{t("uploadedTitle")}</div>
          <div className="flex flex-col gap-2.5">
            {files.map((f) => (
              <div key={f.name} className="flex items-center gap-3.5 rounded-[14px] border border-default bg-card px-4 py-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-red-50">
                  <FileText className="size-5 text-error" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-extrabold text-ink">{f.name}</div>
                  <div className="text-xs text-muted">{f.meta}</div>
                </div>
                <span className={cn("shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold", f.status === "aligned" ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-700")}>
                  {f.status === "aligned" ? t("aligned") : t("processing")}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[16px] border border-teal-200 bg-teal-50/60 p-[18px]">
          <div className="mb-1.5 flex items-center gap-2 text-[13.5px] font-extrabold text-teal-700">
            <Info className="size-4" aria-hidden /> {t("howTitle")}
          </div>
          <p className="mb-2.5 text-[12.5px] leading-relaxed text-teal-800">{t("howBody1")}</p>
          <p className="text-[12.5px] leading-relaxed text-teal-800">{t("howBody2")}</p>
        </div>
      </div>
    </div>
  );
}
