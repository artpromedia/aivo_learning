"use client";

import * as React from "react";
import { GitMerge } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";

/**
 * 412 yours/theirs resolver (design board 1c/1d, AC-10). Renders the changed
 * fields of a version conflict — YOUR EDIT vs NOW ON SERVER — plus the two
 * honest ways out:
 *
 *   • Take theirs — the caller reseeds its form from `theirs` (dirty resets).
 *   • Apply my edit anyway — the caller re-sends ONCE with the fresh version
 *     token; a second 412 re-renders this panel with the new server data.
 *     Never an automatic retry.
 *
 * Only fields named in `fields` AND differing between the two records are
 * shown; formatting is delegated so dates/nulls render human-readable.
 */
export interface ConflictField {
  key: string;
  label: string;
  /** Render a record value for display; defaults to String(value ?? "—"). */
  format?: (value: unknown) => string;
}

export interface ConflictResolverProps {
  fields: ConflictField[];
  yours: Record<string, unknown>;
  theirs: Record<string, unknown>;
  serverUpdatedAt?: string | null;
  serverUpdatedBy?: string | null;
  onTakeTheirs: () => void;
  onApplyAnyway: () => void;
  pending?: boolean;
  className?: string;
}

function fmt(field: ConflictField, value: unknown): string {
  if (field.format) return field.format(value);
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function changedFields(
  fields: ConflictField[],
  yours: Record<string, unknown>,
  theirs: Record<string, unknown>,
): ConflictField[] {
  return fields.filter((f) => {
    if (!(f.key in yours)) return false; // only fields the user actually edited
    return fmt(f, yours[f.key]) !== fmt(f, theirs[f.key]);
  });
}

export function ConflictResolver({
  fields,
  yours,
  theirs,
  serverUpdatedAt,
  serverUpdatedBy,
  onTakeTheirs,
  onApplyAnyway,
  pending,
  className,
}: ConflictResolverProps) {
  const t = useTranslations("common");
  const diff = changedFields(fields, yours, theirs);
  const when = serverUpdatedAt
    ? new Date(serverUpdatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : null;
  return (
    <div
      role="alert"
      data-testid="conflict-resolver"
      className={cn("rounded-[14px] border border-amber-200 bg-amber-50 p-4", className)}
    >
      <div className="flex items-center gap-2 text-[13.5px] font-extrabold text-amber-800">
        <GitMerge className="size-4 shrink-0" aria-hidden />
        {t("conflict.title")}
      </div>
      {(when || serverUpdatedBy) && (
        <p className="mt-1 text-[12.5px] text-amber-700">
          {serverUpdatedBy
            ? t("conflict.updatedByLine", { name: serverUpdatedBy, when: when ?? "" })
            : t("conflict.updatedLine", { when: when ?? "" })}
        </p>
      )}
      {diff.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-[11px] font-extrabold uppercase tracking-wide text-amber-700">
                <th className="py-1 pr-3" />
                <th className="py-1 pr-3">{t("conflict.yours")}</th>
                <th className="py-1">{t("conflict.theirs")}</th>
              </tr>
            </thead>
            <tbody>
              {diff.map((f) => (
                <tr key={f.key} className="border-t border-amber-200/60">
                  <th scope="row" className="py-1.5 pr-3 text-left font-extrabold text-amber-900">{f.label}</th>
                  <td className="py-1.5 pr-3 text-amber-900">{fmt(f, yours[f.key])}</td>
                  <td className="py-1.5 font-bold text-amber-900">{fmt(f, theirs[f.key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[12px] text-amber-700">{t("conflict.applyOnceNote")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="dark" size="sm" shape="rounded" onClick={onTakeTheirs} disabled={pending}>
          {t("conflict.takeTheirs")}
        </Button>
        <Button variant="ghost" size="sm" shape="rounded" onClick={onApplyAnyway} loading={pending}>
          {t("conflict.applyAnyway")}
        </Button>
      </div>
    </div>
  );
}
