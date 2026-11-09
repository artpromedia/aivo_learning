import type { AdminGridState } from "@/components/admin/ui/AdminDataGrid";

const FEATURE_OFF = new Set(["feature_disabled", "not_configured"]);

export function gridStateFrom<T, Row extends { id: string }>(
  res: {
    status: string;
    data?: T;
    error?: { code: string; message: string; ref?: string };
  },
  pick: (data: T) => { rows: readonly Row[]; total?: number | null; asOf?: string },
  opts?: { notConfigured?: { title?: string; body?: string } },
): AdminGridState<Row> {
  if (res.status === "loading") return { status: "loading" };

  if (res.status === "error") {
    if (res.error && FEATURE_OFF.has(res.error.code)) {
      return { status: "notConfigured", ...opts?.notConfigured };
    }
    return { status: "error", reference: res.error?.ref };
  }

  if (res.status === "success" && res.data !== undefined) {
    const selected = pick(res.data);
    return {
      status: "ready",
      rows: selected.rows,
      ...(selected.total !== undefined ? { total: selected.total } : {}),
      ...(selected.asOf ? { asOf: selected.asOf } : {}),
    };
  }

  return { status: "error" };
}

export function statValue(n: unknown, fmt: Intl.NumberFormat): string | null {
  return typeof n === "number" && Number.isFinite(n) ? fmt.format(n) : null;
}
