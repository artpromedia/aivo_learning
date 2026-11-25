/**
 * Wire module for the platform configuration console.
 *
 *   GET  admin/api/admin-svc/platform-config                 registry + history (workforce read, audited)
 *   POST admin/api/admin-svc/platform-config/:domain/validate dry run, writes nothing (workforce, audited)
 *   POST /api/staff/v1/operations/config/changes             API064 (admin-svc): propose, then apply the
 *                                                             independently approved change with a
 *                                                             step-up handle bound to its action hash.
 *   GET  /api/staff/v1/approvals                              API021 (identity-svc): this maker's open proposals
 *
 * The retired legacy apply/rollback routes are never called. Rollback is an API064 change with
 * `operation: "rollback"` that writes a NEW version restoring a prior one.
 */
import {
  STAFF_CONFIG_CHANGE_PATH,
  parseStaffConfigChangeResponse,
  type StaffConfigChangeRequest,
  type StaffConfigChangeResponse,
} from "@aivo/admin-contracts/staff-config-change";
import { bffGet, bffMutate } from "@/lib/platform-api/client";
import { api, StaffError, verifyAction, type Me, type Row } from "@/components/workforce/api";

export interface ConfigDomain {
  key: string;
  label: string;
  version: number;
  values: Record<string, string>;
  maskedFields: string[];
  history: { version: number; appliedAt: string; rolledBackTo: number | null }[];
}

const CONFIG_PATH = "admin/api/admin-svc/platform-config";

export type RegistryRead = { status: "ready"; domains: ConfigDomain[] } | { status: "failed" };

export async function loadRegistry(): Promise<RegistryRead> {
  const res = await bffGet<ConfigDomain[]>(
    CONFIG_PATH,
    () => null,
    (wire) => {
      const list = (wire as { domains?: unknown })?.domains;
      if (!Array.isArray(list) || !list.every((d) => d && typeof d.key === "string" && typeof d.label === "string" &&
          Number.isInteger(d.version) && d.values && typeof d.values === "object" && !Array.isArray(d.values) &&
          Object.values(d.values).every((v) => typeof v === "string") && Array.isArray(d.history)))
        throw new Error("invalid_config_registry");
      return list.map((d) => ({ ...d, maskedFields: Array.isArray(d.maskedFields) ? d.maskedFields : [] })) as ConfigDomain[];
    },
  );
  if (res.status === "error") return { status: "failed" };
  return { status: "ready", domains: res.status === "success" ? res.data : [] };
}

export async function validateDraft(domain: string, values: Record<string, string>): Promise<{ ok: boolean; errors: string[] } | null> {
  const res = await bffMutate<{ ok?: boolean; errors?: string[] }>(
    "POST", `${CONFIG_PATH}/${encodeURIComponent(domain)}/validate`, { values },
  );
  if (res.status !== "success") return null;
  return { ok: res.data?.ok === true, errors: Array.isArray(res.data?.errors) ? res.data!.errors : [] };
}

/** null when no workforce session is present (a legacy console login cannot change configuration). */
export async function loadWorkforceMe(): Promise<Me | null> {
  try {
    return await api<Me>("me");
  } catch (e) {
    if (e instanceof StaffError && e.status === 401) return null;
    throw e;
  }
}

/** Global configuration authority: the sys role with `settings.edit` on the `platform` scope. */
export const mayChangeConfig = (me: Me) =>
  me.activeRole === "sys" && me.scopeKeys.includes("platform") && me.permissions.includes("settings.edit");

/** A typed refusal code from the owner (or the gateway); used to pick the page state. */
export class ConfigChangeRefused extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

async function send(body: StaffConfigChangeRequest, headers: Record<string, string>): Promise<StaffConfigChangeResponse> {
  let raw: unknown;
  try {
    raw = await api(STAFF_CONFIG_CHANGE_PATH, "POST", body, { "idempotency-key": crypto.randomUUID(), ...headers });
  } catch (e) {
    if (e instanceof StaffError) throw new ConfigChangeRefused(e.status, e.reason || "refused");
    throw e;
  }
  const parsed = parseStaffConfigChangeResponse(raw);
  if (!parsed) throw new ConfigChangeRefused(502, "unexpected_owner_response");
  return parsed;
}

/** Freeze the terms and open an independent `settings` approval. */
export const proposeConfigChange = (body: StaffConfigChangeRequest) => send(body, {});

/** Apply the approved terms: an action verification bound to `actionHash`, then API064 with the handle. */
export async function applyApprovedConfigChange(body: StaffConfigChangeRequest, approvalId: string, actionHash: string) {
  const handle = await verifyAction(actionHash);
  return send({ ...body, approvalId }, { "x-step-up-handle": handle });
}

/** Frozen terms as identity-svc lists them on the approval (`config_change`). */
export interface ConfigChangeTerms {
  domain: string;
  operation: "apply" | "rollback";
  baseVersion: number;
  values: Record<string, string | number | boolean> | null;
  toVersion: number | null;
  justification: string;
  changeRef: string;
  appliedVersion: number | null;
}

/** Rebuild the exact request from frozen terms. The owner refuses anything that does not hash identically. */
export function requestFromTerms(t: ConfigChangeTerms): StaffConfigChangeRequest {
  return t.operation === "apply"
    ? { operation: "apply", domain: t.domain, baseVersion: t.baseVersion, values: t.values ?? {}, justification: t.justification, changeRef: t.changeRef }
    : { operation: "rollback", domain: t.domain, baseVersion: t.baseVersion, toVersion: t.toVersion ?? 0, justification: t.justification, changeRef: t.changeRef };
}

export interface ConfigProposal {
  approvalId: string;
  actionHash: string;
  expiresAt: string;
  decision: "approve" | "deny" | null;
  consumed: boolean;
  terms: ConfigChangeTerms;
}

const isTerms = (v: unknown): v is ConfigChangeTerms => {
  const t = v as Row;
  return !!t && typeof t === "object" && typeof t.domain === "string" && (t.operation === "apply" || t.operation === "rollback") &&
    Number.isInteger(t.baseVersion) && typeof t.justification === "string" && typeof t.changeRef === "string";
};

/** This maker's configuration proposals in the approval queue, newest first. */
export async function loadMyProposals(me: Me): Promise<ConfigProposal[]> {
  const data = await api<{ items?: Row[] }>("approvals");
  return (Array.isArray(data.items) ? data.items : [])
    .filter((a) => a.kind === "settings" && a.maker_id === me.staffId && isTerms(a.config_change))
    .map((a) => ({
      approvalId: String(a.id), actionHash: String(a.payload_hash), expiresAt: String(a.expires_at),
      decision: a.decision === "approve" || a.decision === "deny" ? a.decision : null,
      consumed: !!a.consumed_at, terms: a.config_change as ConfigChangeTerms,
    }));
}

export type ProposalStatus = "applied" | "denied" | "expired" | "approved" | "pending";
export function proposalStatus(p: ConfigProposal, nowMs = Date.now()): ProposalStatus {
  if (p.consumed) return "applied";
  if (p.decision === "deny") return "denied";
  if (!(Date.parse(p.expiresAt) > nowMs)) return "expired";
  return p.decision === "approve" ? "approved" : "pending";
}
