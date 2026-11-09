/**
 * School SPED workspace tab vocabulary — a plain (server-safe) module shared
 * by the server page (`app/admin/school/[schoolId]/sped/page.tsx`, which
 * normalizes `?tab=`) and the client workspace component. It must NOT carry
 * "use client": a function exported from a client-component module becomes
 * a client reference, and calling it during server rendering throws.
 */
export const WORKSPACE_TABS = ["overview", "deadlines", "caseload"] as const;
export type WorkspaceTab = (typeof WORKSPACE_TABS)[number];

export const TAB_ANCHOR: Record<WorkspaceTab, string> = {
  overview: "queues-heading",
  deadlines: "queue-detail",
  caseload: "caseload-heading",
};

export function normalizeWorkspaceTab(raw: string | string[] | null | undefined): WorkspaceTab {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (WORKSPACE_TABS as readonly string[]).includes(v ?? "") ? (v as WorkspaceTab) : "overview";
}
