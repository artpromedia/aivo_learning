import { Permission } from "@aivo/security";
import type { PlatformSource } from "@aivo/admin-contracts";
import type { NoticeSource } from "./scoped-notices.js";

export type NoticeActor = {
  sub: string;
  role: string;
  permissions: readonly string[] | null;
  has: (p: Permission) => boolean;
  tenantId?: string | null;
};

export function eligibleNotices(actor: NoticeActor) {
  const sources: NoticeSource[] = [];
  if (actor.tenantId || !actor.has(Permission.PlatformRead)) return sources;
  if (["PLATFORM_ADMIN", "SECURITY"].includes(actor.role) && actor.has(Permission.SecurityRead))
    sources.push("incidents");
  if (
    ["PLATFORM_ADMIN", "SECURITY", "ENGINEERING", "DEVOPS"].includes(actor.role) &&
    actor.has(Permission.AuditRead)
  )
    sources.push("audit");
  return sources;
}

// Per-instance burst bound. The map retains no event or notification data.
export function actorQuota(max: number) {
  const windowMs = 60000;
  const windows = new Map<string, { start: number; count: number }>();
  return (sub: string, now = Date.now()) => {
    const current = windows.get(sub);
    if (current && now - current.start < windowMs) {
      if (current.count >= max) return Math.ceil((windowMs - (now - current.start)) / 1000);
      current.count++;
      return 0;
    }
    for (const [id, v] of windows) if (now - v.start >= windowMs) windows.delete(id);
    windows.set(sub, { start: now, count: 1 });
    return 0;
  };
}

export async function beforeDeadline<T>(work: Promise<T>, until: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("deadline")), Math.max(0, until - Date.now()));
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function readNoticeSource<T>(
  source: string,
  read: () => Promise<T>,
  empty: (value: T) => boolean,
  until: number,
): Promise<PlatformSource<T>> {
  const base = { source, sourceAsOf: null, missingSources: [] };
  try {
    const data = await beforeDeadline(read(), until);
    return {
      ...base,
      state: empty(data) ? "empty" : "ok",
      data,
      readAt: new Date().toISOString(),
      reasonCode: null,
    };
  } catch {
    return {
      ...base,
      state: "unavailable",
      data: null,
      readAt: new Date().toISOString(),
      reasonCode: "source_read_failed",
    };
  }
}
