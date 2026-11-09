"use client";

/**
 * Shared bits for the teacher GEN-ED curriculum workspace: subject options,
 * status-chip config (dot + text — never color-only), field styling, and the
 * chip-list editor used for topics / vocabulary / standards.
 */
import * as React from "react";
import { X } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/primitives";
import { cn } from "@/lib/cn";
import { SUBJECT_IDS, normalizeSubjectId, subjectDisplayName } from "@/lib/subjects/canonical";

// ---------- subjects ----------

export const SUBJECT_OPTIONS = [...SUBJECT_IDS, "other"] as const;
export type SubjectOption = (typeof SUBJECT_OPTIONS)[number];

/** Linked-request subjects arrive in any spelling (`ela`, `social_studies`); pick the canonical option. */
export function subjectOptionFor(raw: string | null | undefined): SubjectOption {
  return normalizeSubjectId(raw) ?? "other";
}

/** Subject label from the shared `subjectNames` catalog (`tsn`); unknown values humanize, never raw. */
export function subjectLabel(
  subject: string | null | undefined,
  t: (key: string) => string,
  tsn: (key: string) => string,
): string {
  if (!subject || subject === "other") return t("subjects.other");
  return subjectDisplayName(subject, tsn);
}

// ---------- field styling (native select / textarea to match <Input>) ----------

export const selectClass =
  "min-h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3.5 text-base text-ink " +
  "focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15";

export const textareaClass =
  "w-full rounded-input border-[1.5px] border-default bg-card px-3.5 py-3 text-base text-ink " +
  "placeholder:text-muted-faint focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15";

// ---------- version status chips ----------

/** Version lifecycle chip — dot + translated text (teacher.curriculum keys). */
export function versionStatusChip(
  status: string,
  t: (key: string) => string,
): { tone: BadgeTone; label: string } {
  switch (status) {
    case "PUBLISHED":
      return { tone: "success", label: t("versions.active") };
    case "ARCHIVED":
      return { tone: "neutral", label: t("versions.archived") };
    case "SUPERSEDED":
      return { tone: "warning", label: t("versions.superseded") };
    case "NEEDS_REVIEW":
      return { tone: "warning", label: t("tabs.needsReview") };
    case "PARSING":
      return { tone: "info", label: t("documents.parsing") };
    case "APPROVED":
      return { tone: "info", label: t("versions.approved") };
    case "DRAFT":
      return { tone: "neutral", label: t("versions.draft") };
    default:
      return { tone: "neutral", label: status };
  }
}

/** Statuses the review editor may edit (mirrors family-svc EDITABLE_STATUSES). */
export const EDITABLE_VERSION_STATUSES = ["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED"] as const;

export function isEditableVersionStatus(status: string): boolean {
  return (EDITABLE_VERSION_STATUSES as readonly string[]).includes(status);
}

// ---------- document parse-status chips ----------

export function documentStatusChip(
  doc: { malwareScanStatus?: string; parseStatus?: string },
  t: (key: string) => string,
): { tone: BadgeTone; label: string } {
  if (doc.malwareScanStatus === "infected") return { tone: "error", label: t("documents.infected") };
  switch (doc.parseStatus) {
    case "parsed":
      return { tone: "success", label: t("documents.parsed") };
    case "parsing":
      return { tone: "info", label: t("documents.parsing") };
    case "failed":
      return { tone: "error", label: t("documents.parseFailed") };
    case "queued":
    default:
      return { tone: "neutral", label: t("documents.queued") };
  }
}

export function humanSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------- chip-list editor (topics / vocabulary) ----------

export interface ChipListEditorProps {
  /** id base for the input, ties to an external <Label htmlFor> */
  id: string;
  values: string[];
  onChange: (next: string[]) => void;
  /** accessible name for the text input */
  inputLabel: string;
  /** accessible prefix for each chip's remove button, e.g. "Remove topic" */
  removeLabel: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Keyboard-operable chip input: Enter (or comma) adds the typed value, each
 * chip carries a labelled remove button.
 */
export function ChipListEditor({
  id,
  values,
  onChange,
  inputLabel,
  removeLabel,
  placeholder,
  disabled,
  className,
}: ChipListEditorProps) {
  const [draft, setDraft] = React.useState("");

  const add = () => {
    const v = draft.trim().replace(/,+$/, "");
    if (!v) return;
    if (!values.includes(v)) onChange([...values, v]);
    setDraft("");
  };

  return (
    <div
      className={cn(
        "flex min-h-[48px] flex-wrap items-center gap-1.5 rounded-input border-[1.5px] border-default bg-card px-2.5 py-2",
        "focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15",
        className,
      )}
    >
      {values.map((v) => (
        <Badge key={v} tone="primary" className="max-w-full">
          <span className="truncate">{v}</span>
          <button
            type="button"
            disabled={disabled}
            aria-label={`${removeLabel}: ${v}`}
            onClick={() => onChange(values.filter((x) => x !== v))}
            className="grid size-4 place-items-center rounded-full hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="size-3" aria-hidden />
          </button>
        </Badge>
      ))}
      <input
        id={id}
        type="text"
        value={draft}
        disabled={disabled}
        aria-label={inputLabel}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
        className="min-w-[80px] flex-1 border-none bg-transparent text-sm text-ink outline-none placeholder:text-muted-faint"
      />
    </div>
  );
}
