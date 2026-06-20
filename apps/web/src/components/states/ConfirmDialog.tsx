"use client";

import * as React from "react";
import { Trash2, AlertTriangle } from "lucide-react";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  loading?: boolean;
  icon?: React.ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel = "Remove",
  cancelLabel = "Cancel",
  tone = "danger",
  loading,
  icon,
}: ConfirmDialogProps) {
  const iconNode = icon ?? (
    <div
      className={
        tone === "danger"
          ? "grid size-[52px] place-items-center rounded-[14px] bg-red-50"
          : "grid size-[52px] place-items-center rounded-[14px] bg-primary/10"
      }
    >
      {tone === "danger" ? (
        <Trash2 className="size-[26px] text-error" aria-hidden />
      ) : (
        <AlertTriangle className="size-[26px] text-primary" aria-hidden />
      )}
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={iconNode}
      title={title}
      description={body}
      hideClose
      footer={
        <>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            shape="rounded"
            fullWidth
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
        </>
      }
    />
  );
}
