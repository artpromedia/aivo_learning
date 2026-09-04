"use client";

/**
 * ReceiptChip — the success receipt after every legal or accountable action
 * (design handoff 2026-09, Deliverable 6 "new components"): actor /
 * authority basis / timestamp / receipt id, rendered ONLY from a server
 * response. Never synthesized client-side.
 */
import * as React from "react";
import { useTranslations } from "next-intl";

export function ReceiptChip({
  id,
  at,
  authorityBasis,
  label,
  className,
}: {
  id: string;
  at: string | null | undefined;
  authorityBasis?: string | null;
  /** Leading label, e.g. "Received" — already translated by the caller. */
  label: string;
  className?: string;
}) {
  const t = useTranslations("iep.canonical.receipt");
  const date = at ? new Date(at) : null;
  return (
    <span
      role="status"
      className={`inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-pill border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11.5px] font-extrabold text-emerald-800 ${className ?? ""}`}
    >
      <span>
        {label}
        {date ? ` ${date.toLocaleDateString()}` : ""}
      </span>
      <span aria-hidden>·</span>
      <span>
        {t("id")} <span className="font-mono font-bold">{id.slice(0, 8)}</span>
      </span>
      {authorityBasis ? (
        <>
          <span aria-hidden>·</span>
          <span className="font-semibold text-emerald-700">{t("authority", { basis: authorityBasis.replace(/[_:]/g, " ") })}</span>
        </>
      ) : null}
    </span>
  );
}
