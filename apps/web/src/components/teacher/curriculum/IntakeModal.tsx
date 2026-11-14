"use client";

/**
 * Curriculum intake (teacher.curriculum.intake.*): file upload, pasted text,
 * or an authored-from-scratch outline. All three call the SAME real endpoint
 * (api.uploadCurriculumDocument) — the "author" path stores the typed outline
 * as a genuine text/plain document row, never a fake draft. After upload the
 * modal polls api.listCurriculumDocuments() (~3s, max ~60s) and narrates
 * parse progress in an aria-live=polite region; a failed parse offers a real
 * retry via api.retryCurriculumParse.
 *
 * The narration only ever states what the last successful status read said:
 * a status this client does not know is not "waiting to parse", a status read
 * that fails is said to have failed, and a file nothing could be read from
 * says so (CONTRACT.md §2) instead of a generic parse failure.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { FileText, Upload } from "lucide-react";
import * as api from "@/lib/api";
import type { CurriculumRequest, CurriculumTeacherDocument } from "@/lib/api";
import { parseExtraction } from "@/lib/api/teacher-curriculum";
import { Badge, Button, Input, Label, Modal, Tabs, useToast } from "@/components/primitives";
import { FieldError, Spinner } from "@/components/states";
import { intakeErrorKey } from "./intake-errors";
import { ExtractionFacts } from "./SourceReview";
import { humanSize, selectClass, subjectLabel, subjectOptionFor, SUBJECT_OPTIONS, textareaClass } from "./shared";

/** Client-side cap matching the server's 20 MB buffer limit. */
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const ACCEPT = ".pdf,.doc,.docx,.txt,.csv,.png,.jpg,.jpeg,.webp";
const POLL_MS = 3000;
const MAX_POLLS = 20; // ~60s

/** MIME fallback by extension for browsers that leave File.type empty. */
const EXT_MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  csv: "text/csv",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** UTF-8 → base64 (btoa alone mangles non-Latin-1 text). */
function textToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "curriculum"
  );
}

type Method = "upload" | "paste" | "author";
type Phase = "form" | "processing";

export interface IntakeModalProps {
  open: boolean;
  onClose: () => void;
  /** Pre-linked curriculum request (Start flow) — passes curriculumRequestId into the upload. */
  linkedRequest?: CurriculumRequest | null;
  /** Parse finished — versionId is the draft ready for review (null if unknown). */
  onParsed: (versionId: string | null) => void;
}

export function IntakeModal({ open, onClose, linkedRequest, onParsed }: IntakeModalProps) {
  const t = useTranslations("teacher.curriculum");
  const tsn = useTranslations("subjectNames");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();

  const [method, setMethod] = React.useState<Method>("upload");
  const [subject, setSubject] = React.useState<string>("other");
  const [title, setTitle] = React.useState("");
  const [gradeLevel, setGradeLevel] = React.useState("");
  const [academicYear, setAcademicYear] = React.useState("");
  const [termCount, setTermCount] = React.useState("1");
  const [file, setFile] = React.useState<File | null>(null);
  const [text, setText] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  // Parse-progress phase
  const [phase, setPhase] = React.useState<Phase>("form");
  const [docId, setDocId] = React.useState<string | null>(null);
  const [doc, setDoc] = React.useState<CurriculumTeacherDocument | null>(null);
  const [polling, setPolling] = React.useState(false);
  const [pollCount, setPollCount] = React.useState(0);
  const [retrying, setRetrying] = React.useState(false);
  // The last status read failed or did not include this document.
  const [statusUnavailable, setStatusUnavailable] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Reset per open; prefill from the linked request (subject/grade/year only —
  // the same minimal fields the inbox card shows).
  React.useEffect(() => {
    if (!open) return;
    setMethod("upload");
    setSubject(
      subjectOptionFor(linkedRequest?.subject),
    );
    setTitle(linkedRequest?.courseName ?? "");
    setGradeLevel(linkedRequest?.gradeLevel ?? linkedRequest?.learnerGrade ?? "");
    setAcademicYear(linkedRequest?.academicYear ?? "");
    setTermCount("1");
    setFile(null);
    setText("");
    setFormError(null);
    setBusy(false);
    setPhase("form");
    setDocId(null);
    setDoc(null);
    setPolling(false);
    setPollCount(0);
    setRetrying(false);
    setStatusUnavailable(false);
  }, [open, linkedRequest]);

  // Poll the real documents list until the uploaded row is parsed or failed.
  React.useEffect(() => {
    if (!open || phase !== "processing" || !polling || !docId) return;
    if (pollCount >= MAX_POLLS) {
      setPolling(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      const r = await api.listCurriculumDocuments();
      const row = r.status === "success" ? ((r.data ?? []).find((d) => d.id === docId) ?? null) : null;
      setStatusUnavailable(!row);
      if (r.status === "success") {
        if (row) {
          setDoc(row);
          if (row.parseStatus === "parsed") {
            setPolling(false);
            onParsed(row.parseJob?.resultVersionId ?? null);
            return;
          }
          if (row.parseStatus === "failed") {
            setPolling(false);
            return;
          }
        }
      }
      setPollCount((n) => n + 1);
    }, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [open, phase, polling, docId, pollCount, onParsed]);

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!picked) return;
    if (picked.size > MAX_UPLOAD_BYTES) {
      setFile(null);
      setFormError(t("intake.errors.too_large"));
      return;
    }
    setFormError(null);
    setFile(picked);
  };

  /** Read/encode the chosen source; null = validation error already shown. */
  const prepareBody = async (): Promise<
    { filename: string; contentBase64: string; contentType: string } | null
  > => {
    if (method === "upload") {
      if (!file) {
        setFormError(tc("validation.required"));
        return null;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setFormError(t("intake.errors.too_large"));
        return null;
      }
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      try {
        return {
          filename: file.name,
          contentBase64: await readFileBase64(file),
          contentType: file.type || EXT_MIME[ext] || "text/plain",
        };
      } catch {
        // FileReader failed — the file could not be read at all.
        setFormError(t("intake.errors.magic_mismatch"));
        return null;
      }
    }
    if (!text.trim()) {
      setFormError(tc("validation.required"));
      return null;
    }
    return {
      filename: `${slugify(title)}.txt`,
      contentBase64: textToBase64(text),
      contentType: "text/plain",
    };
  };

  const submit = async () => {
    setFormError(null);
    setBusy(true);
    const body = await prepareBody();
    if (!body) {
      setBusy(false);
      return;
    }

    const r = await api.uploadCurriculumDocument({
      ...body,
      subject,
      title: title.trim() || undefined,
      gradeLevel: gradeLevel.trim() || undefined,
      academicYear: academicYear.trim() || undefined,
      termCount: Math.min(4, Math.max(1, Number(termCount) || 1)),
      curriculumRequestId: linkedRequest?.id,
    });
    setBusy(false);
    if (r.status === "success" && r.data) {
      toast(t("intake.uploadedToast"), { tone: "success" });
      setDocId(r.data.document.id);
      setDoc(r.data.document);
      setPhase("processing");
      setPollCount(0);
      setPolling(true);
      return;
    }
    const key = intakeErrorKey(r.error?.details?.code);
    setFormError(key ? t(key) : errorText(r.error, tc("validation.saveFailed")));
  };

  const retryParse = async () => {
    if (!docId) return;
    setRetrying(true);
    const r = await api.retryCurriculumParse(docId);
    setRetrying(false);
    if (r.status === "success" && r.data?.queued) {
      // Persisted fact: the parse job is queued again.
      toast(t("documents.queued"));
      setDoc((d) => (d ? { ...d, parseStatus: "queued" } : d));
      setPollCount(0);
      setPolling(true);
    } else {
      toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    }
  };

  // Honest progress line for the aria-live region.
  const parseFailed = doc?.parseStatus === "failed";
  // CONTRACT.md §2: null when this backend does not report extraction.
  const extraction = parseExtraction((doc as { extraction?: unknown } | null)?.extraction);
  const unreadable = parseFailed && extraction?.status === "unreadable";
  const progressText = !doc
    ? t("intake.uploading")
    : unreadable
      ? t("source.status.unreadable")
      : parseFailed
        ? t("intake.errors.parse_failed")
        : statusUnavailable
          ? t("intake.statusUnavailable")
          : doc.parseStatus === "parsed"
            ? t("documents.parsed")
            : doc.parseStatus === "parsing"
              ? doc.extractionStatus === "extracted"
                ? t("intake.stageParse")
                : t("intake.stageExtract")
              : doc.parseStatus === "queued"
                ? t("documents.queued")
                : t("documents.statusUnknown");

  const methodItems = [
    { id: "upload", label: t("intake.upload") },
    { id: "paste", label: t("intake.paste") },
    { id: "author", label: t("intake.author") },
  ];

  return (
    <Modal open={open} onClose={onClose} title={t("intake.title")} size="lg">
      {phase === "form" && (
        <div className="flex flex-col gap-4">
          <Tabs
            items={methodItems}
            value={method}
            onValueChange={(id) => {
              setMethod(id as Method);
              setFormError(null);
            }}
            aria-label={t("intake.title")}
          />

          {method === "upload" && (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={onPickFile}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-lg border-2 border-dashed border-primary-light/50 bg-surface/60 p-6 text-center transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="mb-2 inline-flex size-11 items-center justify-center rounded-lg bg-primary/10">
                  {file ? (
                    <FileText className="size-5 text-primary" aria-hidden />
                  ) : (
                    <Upload className="size-5 text-primary" aria-hidden />
                  )}
                </span>
                <div className="text-sm font-extrabold text-ink">
                  {file ? `${file.name} · ${humanSize(file.size)}` : t("intake.upload")}
                </div>
                <p className="mt-1 text-xs text-muted">{t("intake.formats")}</p>
              </button>
            </div>
          )}

          {(method === "paste" || method === "author") && (
            <div>
              <Label htmlFor="intake-text">
                {method === "paste" ? t("intake.paste") : t("intake.author")}
              </Label>
              <textarea
                id="intake-text"
                rows={7}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className={textareaClass}
              />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="intake-subject">{t("intake.subjectLabel")}</Label>
              <select
                id="intake-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={selectClass}
              >
                {SUBJECT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {subjectLabel(s, t, tsn)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="intake-title">{t("intake.titleLabel")}</Label>
              <Input
                id="intake-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="intake-grade">{t("intake.gradeLabel")}</Label>
              <Input
                id="intake-grade"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="intake-year">{t("intake.yearLabel")}</Label>
                <Input
                  id="intake-year"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="intake-terms">{t("intake.termsLabel")}</Label>
                <Input
                  id="intake-terms"
                  type="number"
                  min={1}
                  max={4}
                  value={termCount}
                  onChange={(e) => setTermCount(e.target.value)}
                />
              </div>
            </div>
          </div>

          {formError && <FieldError>{formError}</FieldError>}

          <div className="flex gap-2.5">
            <Button shape="rounded" fullWidth loading={busy} onClick={submit}>
              {busy ? t("intake.uploading") : t("intake.title")}
            </Button>
            <Button variant="ghost" shape="rounded" fullWidth onClick={onClose} disabled={busy}>
              {tc("actions.cancel")}
            </Button>
          </div>
        </div>
      )}

      {phase === "processing" && (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          {!parseFailed && <Spinner />}
          {/* aria-live narration of the real pipeline state */}
          <p aria-live="polite" className="text-base font-bold text-ink">
            {progressText}
          </p>
          {doc && (
            <Badge tone={parseFailed ? "error" : "info"} dot>
              {doc.fileName}
            </Badge>
          )}
          {extraction && (parseFailed || extraction.status === "partial") && (
            <div className="w-full text-left">
              <ExtractionFacts extraction={extraction} />
            </div>
          )}
          {parseFailed && (
            <div className="flex gap-2.5">
              <Button size="sm" shape="rounded" loading={retrying} onClick={retryParse}>
                {t("documents.retryParse")}
              </Button>
              <Button size="sm" variant="ghost" shape="rounded" onClick={onClose}>
                {tc("actions.close")}
              </Button>
            </div>
          )}
          {!parseFailed && !polling && doc?.parseStatus !== "parsed" && (
            // Poll window elapsed without a terminal state — offer to keep
            // watching, or close (the Source documents panel keeps the status).
            <div className="flex gap-2.5">
              <Button
                size="sm"
                shape="rounded"
                variant="secondary"
                onClick={() => {
                  setPollCount(0);
                  setPolling(true);
                }}
              >
                {tc("actions.tryAgain")}
              </Button>
              <Button size="sm" variant="ghost" shape="rounded" onClick={onClose}>
                {tc("actions.close")}
              </Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
