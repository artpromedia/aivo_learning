"use client";

/**
 * Homework mode intake (design handoff specs/02 §Homework).
 *
 * Homework is NOT a 15th tutor: this screen detects the subject (chip pick
 * or free-text, server-side detection) and opens the SUBJECT tutor's shell
 * in homework mode — guardrails on, curriculum-matched. The legacy
 * assignment-based helper remains reachable per assignment at
 * /learner/homework/[assignmentId].
 *
 * Photo / document lane: a worksheet photo, gallery picture or PDF goes
 * through the tutor-svc OCR/adapt pipeline (api.uploadHomework) and lands on
 * the assignment working surface. The design-handoff intake shipped without
 * it, which orphaned the whole upload pipeline on web while mobile kept it
 * (parity audit §6) — a kid's primary input is a photo of the page.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, Camera, ImageIcon, RotateCcw } from "lucide-react";
import { lessonShellHomeworkIntake, type HomeworkIntakeResult } from "@/lib/api/lesson-shell";
import type { HomeworkAssignment } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { Loading } from "@/components/states/Loading";

const SUBJECT_CHIPS = [
  { key: "math", emoji: "🔢", labelKey: "subjectMath" },
  { key: "reading", emoji: "📚", labelKey: "subjectReading" },
  { key: "science", emoji: "🔬", labelKey: "subjectScience" },
  { key: "other", emoji: "✨", labelKey: "subjectOther" },
] as const;

/** The OCR pipeline accepts images and PDFs; anything else is refused client-side. */
const UPLOAD_ACCEPT = "image/*,application/pdf";
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

function readAsBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("read error"));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve({ base64: comma === -1 ? result : result.slice(comma + 1), mimeType: file.type || "image/jpeg" });
    };
    reader.readAsDataURL(file);
  });
}

export function HomeworkIntakeClient({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.lesson.homework");
  const router = useRouter();
  // Translator-owned keys for the upload lane may not be in messages/*.json
  // yet — render the English source honestly instead of a raw key path.
  const msg = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);
  const [text, setText] = React.useState("");
  const [detecting, setDetecting] = React.useState(false);
  const [detected, setDetected] = React.useState<HomeworkIntakeResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const cameraRef = React.useRef<HTMLInputElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = React.useState(false);

  // Photo / picture / PDF → tutor-svc OCR → the assignment working surface.
  const sendFile = async (file: File) => {
    if (uploading) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(msg("uploadTooBig", "That file is too big — try a photo of one page at a time."));
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const { base64, mimeType } = await readAsBase64(file);
      const res = await api.uploadHomework(learnerId, { imageBase64: base64, mimeType });
      setUploading(false);
      if (res.status === "success") {
        const assignment: HomeworkAssignment | undefined = res.data;
        if (!assignment?.id || assignment.status === "FAILED") {
          setError(msg("uploadNoProblems", "I couldn't find any problems in that one. Try a clearer photo, or tell me about it below."));
          return;
        }
        router.push(`/learner/homework/${encodeURIComponent(assignment.id)}`);
        return;
      }
      if (res.error?.code === "SUBSCRIPTION_REQUIRED" || res.error?.details?.locked === true) {
        setError(msg("uploadLocked", "This subject needs a grown-up to unlock its tutor first — ask them to check the family plan."));
        return;
      }
      setError(msg("uploadError", "That upload didn't go through. Try again, or tell me about it below."));
    } catch {
      setUploading(false);
      setError(msg("uploadError", "That upload didn't go through. Try again, or tell me about it below."));
    }
  };

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void sendFile(file);
  };

  const detect = async (subject?: string) => {
    if (detecting) return;
    setDetecting(true);
    setError(null);
    const result = await lessonShellHomeworkIntake({
      learnerId,
      ...(subject ? { subject } : {}),
      ...(text.trim() ? { text: text.trim() } : {}),
    });
    setDetecting(false);
    if (result.status === "success" && result.data) {
      setDetected(result.data);
    } else {
      setError(result.error?.message ?? "Try again in a moment.");
    }
  };

  const startShell = () => {
    if (!detected) return;
    router.push(`/learner/stage/${encodeURIComponent(detected.tutorSlug)}?mode=homework`);
  };

  return (
    <div className="mx-auto max-w-[640px] px-6 pb-16 pt-4">
      <div className="rounded-[24px] border-2 border-[#99F6E4] bg-white p-6 shadow-card">
        <div className="flex items-center gap-4">
          <span aria-hidden className="grid size-[52px] place-items-center rounded-[14px] bg-[#F0FDFA] text-2xl">
            🎒
          </span>
          <div>
            <h1 className="font-heading text-[22px] font-bold text-ink">{t("title")}</h1>
            <p className="text-[13.5px] font-semibold text-[#0F766E]">{t("promise")}</p>
          </div>
        </div>

        <p className="mt-5 text-[15px] font-semibold text-muted">{t("intakePrompt")}</p>

        {/* Photo / document lane — the primary input for real worksheets. */}
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPickFile} />
        <input ref={fileRef} type="file" accept={UPLOAD_ACCEPT} className="hidden" onChange={onPickFile} />
        <div className="mt-4 grid grid-cols-2 gap-3" role="group" aria-label={msg("uploadGroup", "Show me your homework")}>
          <button
            type="button"
            disabled={uploading || detecting}
            onClick={() => cameraRef.current?.click()}
            className="flex min-h-[64px] items-center justify-center gap-2.5 rounded-[18px] border-2 border-teal-300 bg-teal-50/50 px-3 py-3 text-[14px] font-extrabold text-teal-900 transition hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-teal-500 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            <Camera className="size-5" aria-hidden /> {msg("takePhoto", "Take a photo")}
          </button>
          <button
            type="button"
            disabled={uploading || detecting}
            onClick={() => fileRef.current?.click()}
            className="flex min-h-[64px] items-center justify-center gap-2.5 rounded-[18px] border-2 border-subtle bg-white px-3 py-3 text-[14px] font-extrabold text-ink transition hover:border-teal-300 hover:bg-teal-50/40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-teal-500 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            <ImageIcon className="size-5" aria-hidden /> {msg("uploadPicture", "Picture or PDF")}
          </button>
        </div>
        {uploading && (
          <div className="mt-4">
            <Loading label={msg("uploading", "Reading your homework…")} />
          </div>
        )}

        <p className="mt-5 text-[13.5px] font-semibold text-muted">{msg("orPickSubject", "Or pick the subject and we'll start from there:")}</p>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label={t("intakePrompt")}>
          {SUBJECT_CHIPS.map((chip) => (
            <button
              key={chip.key}
              type="button"
              disabled={detecting || uploading}
              onClick={() => void detect(chip.key)}
              className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[18px] border-2 border-subtle bg-white px-3 py-3 text-[14px] font-extrabold text-ink transition hover:border-teal-300 hover:bg-teal-50/40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-teal-500 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <span aria-hidden className="text-xl">{chip.emoji}</span>
              {t(chip.labelKey)}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <label htmlFor="hw-text" className="sr-only">
            {t("describePlaceholder")}
          </label>
          <div className="flex items-center gap-2 rounded-pill border border-subtle bg-white py-1.5 pl-4 pr-1.5">
            <input
              id="hw-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && text.trim()) {
                  e.preventDefault();
                  void detect();
                }
              }}
              placeholder={t("describePlaceholder")}
              className="h-[40px] flex-1 border-none bg-transparent text-[15px] text-ink outline-none placeholder:text-muted-faint"
            />
            <button
              type="button"
              onClick={() => void detect()}
              disabled={detecting || !text.trim()}
              aria-label={t("looksRight")}
              className="grid size-10 place-items-center rounded-full bg-teal-600 text-white disabled:opacity-50"
            >
              <ArrowRight className="size-[18px]" aria-hidden />
            </button>
          </div>
        </div>

        {detecting && (
          <div className="mt-5">
            <Loading label={t("detecting")} />
          </div>
        )}

        {error && (
          <p role="status" className="mt-4 rounded-[14px] bg-amber-50 px-4 py-3 text-[13.5px] font-bold text-amber-800">
            {error}
          </p>
        )}

        {detected && !detecting && (
          <div role="status" className="mt-5 rounded-[18px] border border-teal-200 bg-teal-50 px-5 py-4">
            <p className="text-[14.5px] font-extrabold text-teal-900">{t("detected", { banner: detected.banner })}</p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={startShell}
                className="rounded-pill bg-teal-600 px-5 py-2.5 text-[14px] font-extrabold text-white shadow-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-teal-500 focus-visible:ring-offset-2"
              >
                {t("looksRight")}
              </button>
              <button
                type="button"
                onClick={() => setDetected(null)}
                className="inline-flex items-center gap-1.5 rounded-pill border border-teal-300 bg-white px-4 py-2.5 text-[13.5px] font-extrabold text-teal-800"
              >
                <RotateCcw className="size-3.5" aria-hidden /> {t("startOver")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
