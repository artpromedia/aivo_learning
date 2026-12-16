"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Result } from "@/lib/contracts/types";
import { StaffNotice, STAFF_SECONDARY_BUTTON } from "../ui/StaffPage";

type SectionRow = { id: string; versionId: string; updatedAt?: string | null };
type Problem = "stale" | "loading" | "failed";

function hasVersion(row: SectionRow): row is SectionRow & { updatedAt: string } {
  return typeof row.updatedAt === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(row.updatedAt) &&
    Number.isFinite(Date.parse(row.updatedAt));
}

/** A conflict never installs the token from a 409. Only a fresh read can replace a row. */
export function useDraftVersion<Row extends SectionRow>(
  enabled: boolean,
  versionId: string,
  read: (versionId: string) => Promise<Result<Row[]>>,
) {
  const t = useTranslations("staffIep.author.edit.versionCheck");
  const [issues, setIssues] = useState<Record<string, Problem | undefined>>({});
  const mark = (id: string, problem?: Problem) => setIssues((state) => ({ ...state, [id]: problem }));
  const blocked = (row: Row) => enabled && (!hasVersion(row) || !!issues[row.id]);

  async function patch(row: Row, write: (...match: [] | [string]) => Promise<Result<Row>>): Promise<Result<Row>> {
    if (!enabled) return write();
    if (!hasVersion(row) || issues[row.id]) {
      return { status: "error", error: { code: "SECTION_VERSION_REQUIRED", message: t("missing") } };
    }
    const result = await write(row.updatedAt);
    if (result.error?.code === "STALE_VERSION") mark(row.id, "stale");
    return result;
  }

  function notice(row: Row, replace: (fresh: Row) => void) {
    if (!blocked(row)) return null;
    const issue = issues[row.id];
    const reload = async () => {
      mark(row.id, "loading");
      const result = await read(versionId);
      const latest = result.status === "success" && Array.isArray(result.data)
        ? result.data.find((item) => item.id === row.id && item.versionId === versionId)
        : undefined;
      if (!latest || !hasVersion(latest) || latest.updatedAt === row.updatedAt) {
        mark(row.id, "failed");
        return;
      }
      replace(latest);
      mark(row.id);
    };
    return (
      <StaffNotice role="alert" tone="warning" className="my-3">
        <span className="block">{t(issue === "failed" ? "failed" : hasVersion(row) ? "stale" : "missing")}</span>
        <button
          type="button"
          className={`${STAFF_SECONDARY_BUTTON} mt-2`}
          disabled={issue === "loading"}
          onClick={() => void reload()}
        >
          {t("reload")}
        </button>
      </StaffNotice>
    );
  }

  return { blocked, patch, notice };
}
