"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Upload, FileText, Info } from "lucide-react";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";

type UploadedFile = { name: string; meta: string; status: "aligned" | "processing" };

/** Read a File into base64 (no data: prefix) for the family-svc syllabus upload. */
function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function TeacherSyllabusPage() {
  const t = useTranslations("teacher.syllabus");
  const tc = useTranslations("common");
  const { toast } = useToast();
  // Uploaded this session. There is no family-svc GET-syllabus list endpoint yet, so the
  // list reflects real uploads made here (replacing the previous hardcoded sample list).
  const [files, setFiles] = React.useState<UploadedFile[]>([]);
  const [busy, setBusy] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const onPick = () => inputRef.current?.click();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    setBusy(true);
    try {
      const base64 = await readFileBase64(file);
      const r = await api.uploadSyllabus(file.name, base64, file.type || "application/octet-stream");
      if (r.status === "success") {
        setFiles((prev) => [{ name: file.name, meta: humanSize(file.size), status: "processing" }, ...prev]);
        toast(t("uploadedToast"), { tone: "success" });
      } else {
        toast(tc("validation.saveFailed"), { tone: "error" });
      }
    } catch {
      toast(tc("validation.saveFailed"), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt,.csv,application/pdf,text/plain"
        className="hidden"
        onChange={onFile}
      />

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <button
            type="button"
            onClick={onPick}
            disabled={busy}
            className="mb-4 w-full rounded-[18px] border-2 border-dashed border-primary-light/50 bg-surface/60 p-10 text-center transition-colors hover:border-primary/50 hover:bg-primary/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="mb-3 inline-flex size-14 items-center justify-center rounded-[15px] bg-primary/10">
              <Upload className="size-7 text-primary" aria-hidden />
            </span>
            <div className="font-heading text-lg font-bold text-ink">{t("drop")}</div>
            <p className="mb-4 mt-1 text-[13.5px] text-muted">{t("formats")}</p>
            <span className="inline-block rounded-xl bg-gradient-primary px-6 py-3 text-sm font-extrabold text-white shadow-purple">
              {busy ? tc("states.loading") : t("choose")}
            </span>
          </button>

          <div className="mb-3 font-heading text-base font-bold text-ink">{t("uploadedTitle")}</div>
          {files.length === 0 ? (
            // English source-of-truth copy; lift to a next-intl key alongside teacher.syllabus.
            <p className="rounded-[14px] border border-dashed border-default bg-surface/40 px-4 py-6 text-center text-[13.5px] text-muted">
              No syllabi uploaded yet — choose a file above and AIVO will align it to your tutors.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {files.map((f, i) => (
                <div key={`${f.name}-${i}`} className="flex items-center gap-3.5 rounded-[14px] border border-default bg-card px-4 py-3.5">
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
          )}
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
