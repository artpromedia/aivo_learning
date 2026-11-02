"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/primitives";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";

/**
 * Blast-radius-before-commitment confirm (design principle 8 + the confirm
 * overlay spec): what this does (red panel) / how to undo it (slate panel),
 * affected aggregate counts, a REQUIRED reason recorded in the audit log, and
 * a typed-confirmation keyword for the worst actions (`REVOKE …`, `PUBLISH
 * ON`, `ROLLBACK`, `KILL SWITCH`). The confirm button stays disabled until
 * reason ≥ 3 chars AND the typed keyword matches — role gating happened
 * before this dialog opened (GatedButton), and the server re-checks anyway.
 */
export interface IntelConfirmConfig {
  title: string;
  body?: string;
  tone: "danger" | "warn";
  /** "What this does" bullet impacts (red panel). */
  impact: string[];
  /** "How to undo it" bullets (slate panel). */
  recovery: string[];
  /** Aggregate blast-radius counts — never learner identities. */
  affected?: { label: string; value: string }[];
  /** Typed-confirmation keyword for the worst actions. */
  typedKeyword?: string;
  reasonPlaceholder?: string;
  /** Roles that may perform this (footer caption). */
  rolesCaption: string;
  confirmLabel: string;
  onConfirm: (reason: string) => void | Promise<void>;
}

export function IntelConfirmDialog({
  config,
  onClose,
}: {
  config: IntelConfirmConfig | null;
  onClose: () => void;
}) {
  const t = useTranslations("platformB.intel.confirmDialog");
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  if (!config) return null;

  const reasonOk = reason.trim().length >= 3;
  const typedOk = !config.typedKeyword || typed === config.typedKeyword;
  const danger = config.tone === "danger";

  async function confirm() {
    if (!reasonOk || !typedOk || busy) return;
    setBusy(true);
    try {
      await config!.onConfirm(reason.trim());
      onClose();
      setReason("");
      setTyped("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[calc(100vh-48px)] w-[min(680px,100%)] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-label={config.title}
      >
        <DialogTrap onClose={onClose} />
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
              danger ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-700",
            )}
          >
            {danger ? <ShieldAlert className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold text-ink">{config.title}</h2>
            {config.body ? (
              <p className="mt-1 text-sm leading-snug text-slate-500">{config.body}</p>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
            <div className="text-xs font-extrabold text-red-700">
              {t("whatThisDoes")}
            </div>
            <ul className="mt-2 space-y-1.5 text-xs font-semibold leading-snug text-red-800">
              {config.impact.map((line) => (
                <li key={line} className="flex gap-1.5">
                  <span aria-hidden>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-plane-200 bg-plane-50 p-4">
            <div className="text-xs font-extrabold text-slate-500">
              {t("howToUndo")}
            </div>
            <ul className="mt-2 space-y-1.5 text-xs font-semibold leading-snug text-slate-600">
              {config.recovery.map((line) => (
                <li key={line} className="flex gap-1.5">
                  <span aria-hidden>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {config.affected && config.affected.length > 0 ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {config.affected.map((a) => (
              <div key={a.label} className="rounded-xl border border-plane-100 bg-white px-3 py-2">
                <div className="text-xs font-extrabold text-slate-500">
                  {a.label}
                </div>
                <div className="font-heading text-lg font-semibold tabular-nums text-ink">{a.value}</div>
              </div>
            ))}
          </div>
        ) : null}

        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">
            {t("reasonLabel")}
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder={config.reasonPlaceholder ?? t("reasonPlaceholder")}
            className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>

        {config.typedKeyword ? (
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">
              {t.rich("typeToConfirm", {
                keyword: config.typedKeyword,
                code: (chunks) => <code className="font-mono font-extrabold text-red-700">{chunks}</code>,
              })}
            </span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-sm font-bold text-red-700 outline-none focus:border-red-300 focus:ring-[3px] focus:ring-red-200"
            />
          </label>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs font-semibold text-slate-500">
            {t("rolesCaption", { roles: config.rolesCaption })}
          </span>
          <div className="flex gap-2.5">
            <Button variant="ghost" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button
              variant={danger ? "danger" : "primary"}
              disabled={!reasonOk || !typedOk || busy}
              onClick={confirm}
            >
              {busy ? t("working") : config.confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
