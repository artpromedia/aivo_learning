/**
 * X27 (owner accepted the recommended default on 2026-11-15): a platform
 * admin or support read of ONE tenant's billing must carry the operator's
 * audited need-to-know reason in `x-support-reason`. The console never makes
 * one up: a read is first sent as it is today, without a reason; when the
 * service answers 403 `admin_requires_reason`, the caller asks the operator
 * and repeats the read with exactly what they typed (percent-encoded UTF-8,
 * `encodeSupportReason`). A service that does not require a reason answers
 * the first read as before, so nothing changes for it.
 */
import { SUPPORT_REASON_HEADER, encodeSupportReason } from "./learner-profile-revisions";

export type SupportReasonReadResult<T> =
  | { status: "success"; data: T }
  | { status: "reason_required" }
  | { status: "error"; error: string };

const fixturesEnabled = () =>
  process.env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true" && process.env.NODE_ENV !== "production";

/**
 * Browser → platform BFF GET that can carry the operator's reason.
 * `reason` is null on the first attempt; a non-null reason must be the
 * operator's own words (trimmed, non-empty), never a placeholder.
 */
export async function bffGetWithSupportReason<T>(
  path: string,
  reason: string | null,
  fixture: () => T | null,
  adapt: (wire: unknown) => T,
): Promise<SupportReasonReadResult<T>> {
  const trimmed = reason?.trim() ?? "";
  if (reason !== null && trimmed.length === 0) return { status: "reason_required" };
  const headers: Record<string, string> = { accept: "application/json" };
  if (trimmed) headers[SUPPORT_REASON_HEADER] = encodeSupportReason(trimmed);
  try {
    const res = await fetch(`/api/bff/${path}`, { headers, cache: "no-store" });
    if (res.status === 403) {
      const body = (await res.json().catch(() => null)) as { code?: unknown } | null;
      if (body?.code === "admin_requires_reason") return { status: "reason_required" };
      return { status: "error", error: "HTTP_403" };
    }
    if (res.status === 503 && fixturesEnabled()) {
      const data = fixture();
      return data === null ? { status: "error", error: "HTTP_503" } : { status: "success", data };
    }
    if (!res.ok) return { status: "error", error: `HTTP_${res.status}` };
    return { status: "success", data: adapt(await res.json()) };
  } catch {
    if (fixturesEnabled()) {
      const data = fixture();
      if (data !== null) return { status: "success", data };
    }
    return { status: "error", error: "NETWORK" };
  }
}
