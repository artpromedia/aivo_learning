"use client";

/**
 * UploadPrivacy — photo/file intake that is privacy-safe by default.
 *
 * Design: AIVO Design Program Spec 3 §1, pattern 8 (upload + privacy):
 * - LOCAL PREVIEW FIRST: picking a file shows the caller-built local preview
 *   with "Only you can see this right now" — nothing leaves the device.
 * - Sharing is an explicit TWO-STEP flow: "Share with my grown-ups" opens a
 *   worded confirm step; `onShare` fires ONLY after the explicit confirm.
 *   (EXIF stripping is the CALLER's duty on its side of onShare — documented
 *   here, enforced there.)
 * - "Uploaded" renders only when the caller says the upload actually
 *   happened (`uploadStatus="uploaded"`), never because a button was pressed.
 * - upload-unavailable KEEPS THE WORK: the preview stays on screen and the
 *   truthful UnavailableCard offers "keep making — save it on this device".
 * - States: empty → previewing → consented → uploaded / upload-unavailable.
 */
import * as React from "react";
import { AnnounceOnce } from "./AnnounceOnce.js";
import { UnavailableCard } from "./UnavailableCard.js";
import { useReducedMotion } from "./useReducedMotion.js";
import { useScanTarget, type RegisterScanTarget } from "./scanTarget.js";
import { useAnnouncer } from "./internal/useAnnouncer.js";
import {
  BG_SOFT,
  BORDER,
  FG1,
  FG2,
  bodyText,
  hintText,
  quietButton,
  solidButton,
  surfaceCard,
  useLearnerUiBaseStyle,
} from "./internal/styles.js";

/** The caller-built LOCAL preview (object URL / data URI — never a remote URL). */
export interface UploadPreviewData {
  name: string;
  /** Local image URL for an <img> preview; omit for a named file card. */
  url?: string;
  /** Alt text for the image preview. */
  description?: string;
}

export type UploadPrivacyState =
  | "empty"
  | "previewing"
  | "consented"
  | "uploaded"
  | "upload-unavailable";

export type UploadStatus = "idle" | "sharing" | "uploaded" | "unavailable";

export interface UploadPrivacyLabels {
  surface: string;
  pick: string;
  pickHint: string;
  localOnlyNote: string;
  share: string;
  confirmTitle: string;
  confirmYes: string;
  confirmNo: string;
  sharingNote: string;
  uploadedNote: string;
  discard: string;
  saveLocally: string;
  unavailableToolName: string;
  unavailableBody: string;
  unavailableAnnounce: string;
  retryShare: string;
  announcePreview: string;
  announceShared: string;
  announceUploaded: string;
}

const DEFAULT_LABELS: UploadPrivacyLabels = {
  surface: "Share your work",
  pick: "Add a photo or file",
  pickHint: "It stays on this device until YOU say share.",
  localOnlyNote: "Only you can see this right now.",
  share: "Share with my grown-ups",
  confirmTitle: "Ready to send this to your grown-ups?",
  confirmYes: "Yes, share it",
  confirmNo: "Not yet",
  sharingNote: "Sending to your grown-ups…",
  uploadedNote: "Shared with your grown-ups.",
  discard: "Start over",
  saveLocally: "Keep making — save it on this device",
  unavailableToolName: "Sharing isn't working right now",
  unavailableBody: "Your work is safe here. We can send it later.",
  unavailableAnnounce: "Sharing isn't working right now. Your work is safe on this device.",
  retryShare: "Try sharing again",
  announcePreview: "Your file is here. Only you can see it right now.",
  announceShared: "Okay — sending it to your grown-ups.",
  announceUploaded: "Shared with your grown-ups.",
};

export interface UploadPrivacyProps {
  /**
   * The LOCAL preview, built by the caller from the picked file (and where
   * the caller strips EXIF/location data before any share — that duty sits
   * with the code that owns the bytes, on the far side of `onShare`).
   */
  preview: UploadPreviewData | null;
  /** A file was picked in the built-in input. Build `preview` from it. */
  onFileSelected: (file: File) => void;
  /**
   * Fires ONLY after the explicit two-step confirm. Never called by pick,
   * preview, or the first share button alone.
   */
  onShare: () => void;
  /** Caller-truth upload lifecycle; "uploaded" is the only success signal. */
  uploadStatus?: UploadStatus;
  /** Clears the current work (caller clears `preview`). */
  onDiscard?: () => void;
  /** The keep-the-work alternate when uploads are unavailable. */
  onSaveLocally?: () => void;
  /** Honest retry probe for the unavailable card (see UnavailableCard). */
  onRetryShare?: () => Promise<{ available: boolean }>;
  accept?: string;
  labels?: Partial<UploadPrivacyLabels>;
  registerScanTarget?: RegisterScanTarget;
  reducedMotion?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function UploadPrivacy({
  preview,
  onFileSelected,
  onShare,
  uploadStatus = "idle",
  onDiscard,
  onSaveLocally,
  onRetryShare,
  accept,
  labels: labelOverrides,
  registerScanTarget,
  reducedMotion: reducedMotionFlag,
  className,
  style,
}: UploadPrivacyProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides };
  const reducedMotion = useReducedMotion(reducedMotionFlag);
  const focusRing = useLearnerUiBaseStyle();
  const { announcement, announce } = useAnnouncer();

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [confirmed, setConfirmed] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // A fresh piece of work resets the consent flow — consent is per-work.
  const prevPreviewName = React.useRef<string | null>(preview?.name ?? null);
  React.useEffect(() => {
    const name = preview?.name ?? null;
    if (name !== prevPreviewName.current) {
      prevPreviewName.current = name;
      setConfirmOpen(false);
      setConfirmed(false);
      if (name) announce(labels.announcePreview);
    }
  }, [preview?.name, announce, labels.announcePreview]);

  const uploadedAnnounced = React.useRef(false);
  React.useEffect(() => {
    if (uploadStatus === "uploaded" && !uploadedAnnounced.current) {
      uploadedAnnounced.current = true;
      announce(labels.announceUploaded);
    }
    if (uploadStatus !== "uploaded") uploadedAnnounced.current = false;
  }, [uploadStatus, announce, labels.announceUploaded]);

  const pick = () => fileInputRef.current?.click();
  const openConfirm = () => setConfirmOpen(true);
  const confirmShare = () => {
    setConfirmOpen(false);
    setConfirmed(true);
    announce(labels.announceShared);
    onShare();
  };
  const cancelConfirm = () => setConfirmOpen(false);

  const scanPick = useScanTarget(
    registerScanTarget,
    { id: "upload:pick", label: labels.pick, activate: pick },
    preview == null,
  );
  const scanShare = useScanTarget(
    registerScanTarget,
    { id: "upload:share", label: labels.share, activate: openConfirm },
    preview != null && !confirmOpen && !confirmed && uploadStatus === "idle",
  );
  const scanConfirmYes = useScanTarget(
    registerScanTarget,
    { id: "upload:confirm-yes", label: labels.confirmYes, activate: confirmShare },
    confirmOpen,
  );
  const scanConfirmNo = useScanTarget(
    registerScanTarget,
    { id: "upload:confirm-no", label: labels.confirmNo, activate: cancelConfirm },
    confirmOpen,
  );
  const scanDiscard = useScanTarget(
    registerScanTarget,
    { id: "upload:discard", label: labels.discard, activate: () => onDiscard?.() },
    preview != null && Boolean(onDiscard) && uploadStatus !== "uploaded",
  );

  const state: UploadPrivacyState =
    preview == null
      ? "empty"
      : uploadStatus === "unavailable"
        ? "upload-unavailable"
        : uploadStatus === "uploaded"
          ? "uploaded"
          : confirmed
            ? "consented"
            : "previewing";

  const previewBlock = preview && (
    <div
      data-preview
      style={{
        border: `2px solid ${BORDER}`,
        borderRadius: 14,
        padding: "10px 12px",
        background: BG_SOFT,
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      {preview.url ? (
        <img
          src={preview.url}
          alt={preview.description ?? preview.name}
          style={{ maxWidth: "100%", borderRadius: 10 }}
        />
      ) : (
        <p style={{ ...bodyText }}>
          <span aria-hidden>📄</span> {preview.name}
        </p>
      )}
      {state === "previewing" && (
        <p data-local-only style={{ ...hintText, color: FG2, fontWeight: 700 }}>
          <span aria-hidden>🔒</span> {labels.localOnlyNote}
        </p>
      )}
    </div>
  );

  return (
    <div
      role="group"
      aria-label={labels.surface}
      data-state={state}
      data-reduced-motion={reducedMotion || undefined}
      className={className}
      style={{ ...surfaceCard, ...style }}
    >
      {announcement && <AnnounceOnce message={announcement.text} announceKey={announcement.key} />}

      {/* Hidden real file input; the visible control is a big honest button. */}
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        aria-hidden
        tabIndex={-1}
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFileSelected(f);
          e.target.value = "";
        }}
      />

      {state === "empty" && (
        <>
          <button
            ref={scanPick as (n: HTMLButtonElement | null) => void}
            type="button"
            className={focusRing}
            onClick={pick}
            style={solidButton()}
          >
            <span aria-hidden>📷</span> {labels.pick}
          </button>
          <p style={hintText}>{labels.pickHint}</p>
        </>
      )}

      {/* PREVIEW FIRST — always rendered once work exists, in every state. */}
      {previewBlock}

      {state === "previewing" && !confirmOpen && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button
            ref={scanShare as (n: HTMLButtonElement | null) => void}
            type="button"
            className={focusRing}
            onClick={openConfirm}
            style={solidButton()}
          >
            {labels.share}
          </button>
          {onDiscard && (
            <button
              ref={scanDiscard as (n: HTMLButtonElement | null) => void}
              type="button"
              className={focusRing}
              onClick={onDiscard}
              style={quietButton()}
            >
              {labels.discard}
            </button>
          )}
        </div>
      )}

      {confirmOpen && (
        <div
          data-share-confirm
          role="group"
          aria-label={labels.confirmTitle}
          style={{
            border: `2px solid ${BORDER}`,
            borderRadius: 14,
            padding: "12px 14px",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <p style={{ ...bodyText, color: FG1 }}>
            <span aria-hidden>👨‍👩‍👧</span> {labels.confirmTitle}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              ref={scanConfirmYes as (n: HTMLButtonElement | null) => void}
              type="button"
              className={focusRing}
              onClick={confirmShare}
              style={solidButton()}
            >
              {labels.confirmYes}
            </button>
            <button
              ref={scanConfirmNo as (n: HTMLButtonElement | null) => void}
              type="button"
              className={focusRing}
              onClick={cancelConfirm}
              style={quietButton()}
            >
              {labels.confirmNo}
            </button>
          </div>
        </div>
      )}

      {state === "consented" && (
        <p data-sharing-note style={{ ...hintText, color: FG2 }}>
          <span aria-hidden>📤</span> {labels.sharingNote}
        </p>
      )}

      {state === "uploaded" && (
        <p data-uploaded-note style={{ ...bodyText, color: FG2 }}>
          <span aria-hidden>✓</span> {labels.uploadedNote}
        </p>
      )}

      {state === "upload-unavailable" && (
        // KEEP THE WORK: the preview stays above; the card offers local save.
        <UnavailableCard
          toolName={labels.unavailableToolName}
          body={labels.unavailableBody}
          alternateLabel={labels.saveLocally}
          onAlternate={() => onSaveLocally?.()}
          retryLabel={onRetryShare ? labels.retryShare : undefined}
          onRetry={onRetryShare}
          icon="📤"
          announce={labels.unavailableAnnounce}
          compact
        />
      )}
    </div>
  );
}
