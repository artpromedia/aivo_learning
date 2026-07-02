"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Upload, FileText, Info } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";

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

/** Client-side cap matching the advertised "up to 20 MB" (family-svc allows 30 MB of JSON). */
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export default function TeacherSyllabusPage() {
  const t = useTranslations("teacher.syllabus");
  const tc = useTranslations("common");
  const { toast } = useToast();
  // Real uploads from family-svc (GET /api/family/teacher/syllabus). Each row carries the
  // subject alignment computed at upload time and an HONEST status — "aligned" (matched
  // tutor subjects) or "stored" (no match). No fake forever-"processing" state.
  const uploads = useResult(() => api.listSyllabusUploads(), []);
  const [busy, setBusy] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const onPick = () => inputRef.current?.click();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      // English source-of-truth copy; pending key teacher.syllabus.tooLarge.
      toast("That file is over 20 MB — please upload a smaller one.", { tone: "error" });
      return;
    }
    setBusy(true);
    try {
      const base64 = await readFileBase64(file);
      const r = await api.uploadSyllabus(file.name, base64, file.type || "application/octet-stream");
      if (r.status === "success") {
        const matched = r.data?.alignment ?? [];
        // Truthful result toasts — say exactly what the alignment pass found. English
        // source-of-truth copy; pending keys teacher.syllabus.uploadMatchedToast /
        // teacher.syllabus.uploadNoMatchToast.
        toast(
          matched.length > 0
            ? `Syllabus uploaded — matched to ${matched.map((a) => `${a.subject} · ${a.tutorName}`).join(", ")}`
            : "Syllabus uploaded — stored, no tutor subjects matched yet",
          { tone: "success" },
        );
        uploads.reload();
      } else {
        toast(tc("validation.saveFailed"), { tone: "error" });
      }
    } catch {
      toast(tc("validation.saveFailed"), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const rows = uploads.status === "success" ? (uploads.data?.uploads ?? []) : [];

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      {/* Truthful promise — the pipeline matches syllabus text to tutor subjects (it does
          not rewrite lessons). English source of truth; pending key teacher.syllabus.subtitleMatch. */}
      <p className="mt-1 text-[15px] text-muted">
        Upload your class syllabus — AIVO matches it to the tutor subjects it covers.
      </p>

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt,.csv,.png,.jpg,.jpeg,application/pdf,text/plain,image/*"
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
          {uploads.status === "loading" && (
            <div className="flex flex-col gap-2.5">
              {[0, 1].map((i) => (
                <div key={i} className="h-[68px] rounded-[14px] border border-default bg-card" />
              ))}
            </div>
          )}
          {uploads.status === "error" && (
            <div className="flex items-center justify-between gap-3 rounded-[14px] border border-default bg-card px-4 py-3.5">
              <span className="text-[13px] font-bold text-muted">{tc("validation.saveFailed")}</span>
              <button
                type="button"
                onClick={uploads.reload}
                className="rounded-[10px] border border-subtle bg-surface px-3 py-1.5 text-[12.5px] font-extrabold text-primary hover:bg-card"
              >
                {tc("actions.tryAgain")}
              </button>
            </div>
          )}
          {uploads.status === "success" && rows.length === 0 && (
            // English source-of-truth copy; pending key teacher.syllabus.emptyState.
            <p className="rounded-[14px] border border-dashed border-default bg-surface/40 px-4 py-6 text-center text-[13.5px] text-muted">
              No syllabi uploaded yet — choose a file above and AIVO will match it to tutor subjects.
            </p>
          )}
          {uploads.status === "success" && rows.length > 0 && (
            <div className="flex flex-col gap-2.5">
              {rows.map((f) => (
                <div key={f.id} className="flex items-start gap-3.5 rounded-[14px] border border-default bg-card px-4 py-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-red-50">
                    <FileText className="size-5 text-error" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-extrabold text-ink">{f.filename}</div>
                    <div className="text-xs text-muted">
                      {humanSize(f.bytes)} · {f.uploadedAt.slice(0, 10)}
                    </div>
                    {f.alignment.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {f.alignment.map((a) => (
                          <span
                            key={a.tutorId}
                            title={`${Math.round(a.confidence * 100)}% · ${a.matchedTerms.join(", ")}`}
                            className="rounded-pill bg-primary/10 px-2 py-0.5 text-[11px] font-extrabold text-primary"
                          >
                            {a.subject} · {a.tutorName}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold",
                      f.status === "aligned" ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-600",
                    )}
                  >
                    {/* "stored" is the honest no-match state (EN source of truth; pending
                        key teacher.syllabus.noMatch). */}
                    {f.status === "aligned" ? t("aligned") : "No subject match"}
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
          {/* Truthful description of the pipeline (keyword scan → tutor-subject match).
              English source of truth; pending key teacher.syllabus.howBody1Match. */}
          <p className="mb-2.5 text-[12.5px] leading-relaxed text-teal-800">
            AIVO scans your syllabus text for subject keywords and matches it to the tutor team —
            for example Mathematics · Nova or Science · Spark. Matches appear next to each upload
            and on your teacher home.
          </p>
          <p className="text-[12.5px] leading-relaxed text-teal-800">{t("howBody2")}</p>
        </div>
      </div>
    </div>
  );
}
