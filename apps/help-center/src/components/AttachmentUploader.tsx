"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Paperclip, X, RefreshCw, CheckCircle2, AlertCircle, ShieldAlert } from "lucide-react";

/**
 * Upload-first attachment control (HC-ATT-01..06). Files upload on SELECTION
 * — not at submit — so the form only ever submits durable attachmentIds and
 * no path exists where a chosen file is silently discarded. Per-file chips
 * expose progress + cancel, failure + retry, remove; client-side validation
 * mirrors the server's exact copy so a rejected file never starts an upload.
 */

export type ChipState =
  | { phase: "uploading"; pct: number }
  | { phase: "attached"; attachmentId: string; scanStatus: string }
  | { phase: "failed"; reason: string };

export interface AttachmentChip {
  /** Local key (stable across retries). */
  key: string;
  file: File;
  state: ChipState;
}

export const MAX_FILES = 3;
export const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT_EXT = ["png", "jpg", "jpeg", "gif", "webp", "pdf", "txt"];
const EXECUTABLE_RE = /\.(exe|js|mjs|cjs|sh|bash|bat|cmd|com|scr|msi|dll|jar|app|php|py|pl|rb|ps1|vbs|wsf|apk|deb|rpm|bin|elf|so|dylib)$/i;

function humanSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function AttachmentUploader({
  onChange,
  disabledReason,
}: {
  /** Reports the current durable attachment ids + whether uploads are in flight. */
  onChange: (ids: string[], uploading: boolean) => void;
  /** Non-null renders the honest unavailable state (service down). */
  disabledReason?: string | null;
}) {
  const t = useTranslations("help.contact.attachments");
  const [chips, setChips] = React.useState<AttachmentChip[]>([]);
  const [dragOver, setDragOver] = React.useState(false);
  const [announce, setAnnounce] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const xhrs = React.useRef<Map<string, XMLHttpRequest>>(new Map());

  const report = React.useCallback(
    (next: AttachmentChip[]) => {
      onChange(
        next.flatMap((c) => (c.state.phase === "attached" ? [c.state.attachmentId] : [])),
        next.some((c) => c.state.phase === "uploading"),
      );
    },
    [onChange],
  );

  const update = React.useCallback(
    (fn: (prev: AttachmentChip[]) => AttachmentChip[]) => {
      setChips((prev) => {
        const next = fn(prev);
        report(next);
        return next;
      });
    },
    [report],
  );

  const clientReject = (file: File, currentCount: number): string | null => {
    if (currentCount >= MAX_FILES) return t("tooMany");
    if (file.size === 0) return t("emptyFile");
    if (file.size > MAX_BYTES) return t("tooLarge");
    if (EXECUTABLE_RE.test(file.name)) return t("notAllowed");
    const ext = (file.name.split(".").pop() ?? "").toLowerCase();
    if (!ACCEPT_EXT.includes(ext)) return t("wrongType");
    return null;
  };

  const startUpload = React.useCallback(
    (chipKey: string, file: File) => {
      const xhr = new XMLHttpRequest();
      xhrs.current.set(chipKey, xhr);
      const form = new FormData();
      form.append("file", file);
      xhr.upload.addEventListener("progress", (e) => {
        if (!e.lengthComputable) return;
        const pct = Math.min(99, Math.round((e.loaded / e.total) * 100));
        update((prev) => prev.map((c) => (c.key === chipKey && c.state.phase === "uploading" ? { ...c, state: { phase: "uploading", pct } } : c)));
      });
      xhr.addEventListener("load", () => {
        xhrs.current.delete(chipKey);
        let json: { ok?: boolean; attachmentId?: string; scanStatus?: string; errors?: { file?: string }; error?: string } = {};
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          /* non-JSON → generic failure below */
        }
        if (xhr.status === 200 && json.ok && json.attachmentId) {
          setAnnounce(t("attachedAnnounce", { name: file.name }));
          update((prev) =>
            prev.map((c) =>
              c.key === chipKey ? { ...c, state: { phase: "attached", attachmentId: json.attachmentId!, scanStatus: json.scanStatus ?? "pending_scan" } } : c,
            ),
          );
        } else {
          const reason =
            json.errors?.file ??
            (xhr.status === 429 ? t("rateLimited") : xhr.status === 503 ? t("unavailable") : t("failedGeneric"));
          setAnnounce(t("failedAnnounce", { name: file.name }));
          update((prev) => prev.map((c) => (c.key === chipKey ? { ...c, state: { phase: "failed", reason } } : c)));
        }
      });
      xhr.addEventListener("error", () => {
        xhrs.current.delete(chipKey);
        setAnnounce(t("failedAnnounce", { name: file.name }));
        update((prev) => prev.map((c) => (c.key === chipKey ? { ...c, state: { phase: "failed", reason: t("failedGeneric") } } : c)));
      });
      xhr.addEventListener("abort", () => {
        xhrs.current.delete(chipKey);
      });
      xhr.open("POST", "/api/support/attachments");
      xhr.send(form);
    },
    [t, update],
  );

  const addFiles = React.useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      update((prev) => {
        let count = prev.length;
        const additions: AttachmentChip[] = [];
        for (const file of list) {
          const reject = clientReject(file, count);
          const key = `${file.name}:${file.size}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
          if (reject) {
            additions.push({ key, file, state: { phase: "failed", reason: reject } });
          } else {
            additions.push({ key, file, state: { phase: "uploading", pct: 0 } });
            count++;
            // Upload starts on selection — HC-ATT-01.
            queueMicrotask(() => startUpload(key, file));
          }
        }
        return [...prev, ...additions];
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [startUpload, update],
  );

  const cancel = (chip: AttachmentChip) => {
    xhrs.current.get(chip.key)?.abort();
    xhrs.current.delete(chip.key);
    setAnnounce(t("canceledAnnounce", { name: chip.file.name }));
    update((prev) => prev.filter((c) => c.key !== chip.key));
  };

  const remove = (chip: AttachmentChip) => {
    if (chip.state.phase === "attached") {
      // Best-effort server delete frees the slot + the stored object.
      void fetch(`/api/support/attachments/${encodeURIComponent(chip.state.attachmentId)}`, { method: "DELETE" }).catch(() => {});
    }
    setAnnounce(t("removedAnnounce", { name: chip.file.name }));
    update((prev) => prev.filter((c) => c.key !== chip.key));
  };

  const retry = (chip: AttachmentChip) => {
    const attachedCount = chips.filter((c) => c.state.phase !== "failed").length;
    const reject = clientReject(chip.file, attachedCount - (chip.state.phase === "failed" ? 0 : 1));
    if (reject) {
      update((prev) => prev.map((c) => (c.key === chip.key ? { ...c, state: { phase: "failed", reason: reject } } : c)));
      return;
    }
    update((prev) => prev.map((c) => (c.key === chip.key ? { ...c, state: { phase: "uploading", pct: 0 } } : c)));
    startUpload(chip.key, chip.file);
  };

  if (disabledReason) {
    return (
      <div>
        <span className="mb-1.5 block text-sm font-semibold text-ink">{t("label")} <span className="font-normal text-muted">{t("optional")}</span></span>
        <div className="flex items-center gap-2 rounded-md border border-dashed border-default bg-surface px-3.5 py-3 text-sm text-muted">
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          {disabledReason}
        </div>
      </div>
    );
  }

  return (
    <div>
      <span id="attachments-label" className="mb-1.5 block text-sm font-semibold text-ink">
        {t("label")} <span className="font-normal text-muted">{t("optional")}</span>
      </span>
      <span aria-live="polite" className="sr-only">{announce}</span>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
        }}
        aria-describedby="attachments-hint"
        className={`flex min-h-[64px] w-full items-center justify-center gap-2 rounded-md border border-dashed px-3.5 py-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
          dragOver ? "border-primary bg-surface text-primary" : "border-default bg-surface text-muted hover:border-primary/60"
        }`}
      >
        <Paperclip className="size-4" aria-hidden />
        {t("addFiles")}
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.txt"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          if (e.target.files?.length) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <p id="attachments-hint" className="mt-1 text-sm text-muted">{t("hint")}</p>

      {chips.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1.5" aria-label={t("listLabel")}>
          {chips.map((chip) => (
            <li key={chip.key} className="rounded-md border border-default bg-canvas px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                  {chip.file.name} <span className="font-normal text-muted">· {humanSize(chip.file.size)}</span>
                </span>
                {chip.state.phase === "uploading" ? (
                  <>
                    <span className="text-xs font-bold text-primary">{t("uploadingPct", { pct: chip.state.pct })}</span>
                    <button type="button" onClick={() => cancel(chip)} className="flex size-10 items-center justify-center rounded-sm text-ink-2 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={t("cancelAria", { name: chip.file.name })}>
                      <X className="size-4" aria-hidden />
                    </button>
                  </>
                ) : chip.state.phase === "attached" ? (
                  <>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--status-ok-fg)]">
                      <CheckCircle2 className="size-3.5" aria-hidden /> {t("attached")}
                    </span>
                    {/* pending_scan = quarantined until a clean verdict ("unscanned" = legacy server copy) */}
                    {chip.state.scanStatus === "pending_scan" || chip.state.scanStatus === "unscanned" ? (
                      <span className="inline-flex items-center gap-1 rounded-pill bg-[var(--status-warn-bg)] px-2 py-0.5 text-xs font-bold text-[var(--status-warn-fg)]" title={t("unscannedTitle")}>
                        <ShieldAlert className="size-3" aria-hidden /> {t("unscanned")}
                      </span>
                    ) : null}
                    <button type="button" onClick={() => remove(chip)} className="flex size-10 items-center justify-center rounded-sm text-ink-2 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={t("removeAria", { name: chip.file.name })}>
                      <X className="size-4" aria-hidden />
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => retry(chip)} className="inline-flex min-h-[40px] items-center gap-1 rounded-sm px-2 text-xs font-semibold text-primary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={t("retryAria", { name: chip.file.name })}>
                      <RefreshCw className="size-3.5" aria-hidden /> {t("retry")}
                    </button>
                    <button type="button" onClick={() => remove(chip)} className="flex size-10 items-center justify-center rounded-sm text-ink-2 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={t("removeAria", { name: chip.file.name })}>
                      <X className="size-4" aria-hidden />
                    </button>
                  </>
                )}
              </div>
              {chip.state.phase === "uploading" ? (
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={chip.state.pct}
                  aria-label={t("progressAria", { name: chip.file.name })}
                  className="mt-1.5 h-1.5 overflow-hidden rounded-pill bg-surface-hover"
                >
                  <div className="h-full rounded-pill bg-primary transition-[width]" style={{ width: `${chip.state.pct}%` }} />
                </div>
              ) : null}
              {chip.state.phase === "failed" ? (
                <p role="alert" className="mt-1 flex items-center gap-1 text-xs font-semibold text-error">
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden /> {chip.state.reason}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
