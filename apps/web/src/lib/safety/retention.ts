import {
  SAFETY_RECORD_RETENTION_RULES,
  resolveSafetyRetention,
  safetyRetentionRuleFindings,
  type LegalCitation,
  type SafetyRecordCategory,
  type SafetyRecordCustodian,
  type SafetyRetentionDecision,
  type SafetyRetentionRule,
  type SafetyServiceContext,
} from "@aivo/aivo-intelligence-contracts";
import type { Result, SafetyReviewRetentionWire } from "@/lib/contracts/types";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";

export const SAFEGUARDING_POSITIONS = [
  "designated_reporter",
  "counselor",
  "school_nurse",
  "records_officer",
] as const;
export type SafeguardingPosition = (typeof SAFEGUARDING_POSITIONS)[number];

export interface SafeguardingAccessListEntry {
  name: string;
  position: SafeguardingPosition | string;
}

export interface SchoolSafeguardingAccessList {
  schoolId: string;
  contacts: SafeguardingAccessListEntry[];
}

export type ParentRecordsRequestAction = "view" | "destroy";

export interface ParentRecordsRequestReceipt {
  status: "queued";
  custodian: "school";
}

export interface SafetyRetentionDisplay {
  ruled: boolean;
  ruleIds: string[];
  citations: LegalCitation[];
  retainUntil: string | null;
  deleteDueAt: string | null;
  custodian: SafetyRecordCustodian | null;
  custodianDecides: boolean;
  automaticDestruction: boolean;
  parentNoticeByCustodian: boolean;
  publishAccessList: boolean;
  unruledReason?: SafetyRetentionDecision["unruledReason"];
}

/**
 * Resolves the display metadata for an adult safeguarding screen from a
 * record's D14 retention wire fields and the checked contract rule table.
 *
 * Fails closed: when no checked rule applies for the place (or the rule table
 * has no checked rule yet), `ruled` is `false` so the screen renders
 * "Kept: no rule for this place yet" and never invents a retention date.
 */
export function describeSafetyRecordRetention(
  input: SafetyReviewRetentionWire | null | undefined,
  table: readonly SafetyRetentionRule[] = SAFETY_RECORD_RETENTION_RULES,
): SafetyRetentionDisplay {
  const decision = resolveSafetyRetention(
    {
      jurisdiction: input?.jurisdiction ?? null,
      serviceContext: (input?.serviceContext ?? null) as SafetyServiceContext | null,
      servedUnderIdea: input?.servedUnderIdea ?? null,
      learnerAge: typeof input?.learnerAge === "number" ? input.learnerAge : null,
      safetyCategory: (input?.safetyCategory ?? null) as SafetyRecordCategory | null,
    },
    table,
  );

  if (decision.status === "ruled") {
    return {
      ruled: true,
      ruleIds: decision.ruleIds,
      citations: decision.citations,
      retainUntil: input?.retainUntil ?? null,
      deleteDueAt: input?.deleteDueAt ?? null,
      custodian: decision.custodian,
      custodianDecides: decision.custodianDecides,
      automaticDestruction: decision.automaticDestruction,
      parentNoticeByCustodian: decision.parentNoticeByCustodian,
      publishAccessList: decision.publishAccessList,
    };
  }

  // If the server explicitly stamped a retentionRuleId that is checked and
  // well-formed in the contract table, surface its rule ID and citations.
  const explicitRule = input?.retentionRuleId
    ? table.find(
        (r) =>
          r.id === input.retentionRuleId &&
          r.check !== null &&
          safetyRetentionRuleFindings(r).length === 0,
      )
    : undefined;

  if (explicitRule) {
    const abuse = input?.safetyCategory === "abuse_disclosure";
    return {
      ruled: true,
      ruleIds: [explicitRule.id],
      citations: [...explicitRule.citations],
      retainUntil: input?.retainUntil ?? null,
      deleteDueAt: input?.deleteDueAt ?? null,
      custodian: explicitRule.serviceContext === "school" ? "records_officer" : "safety_moderator",
      custodianDecides: explicitRule.custodianDecides || abuse,
      automaticDestruction: !abuse && explicitRule.automaticDestruction,
      parentNoticeByCustodian: explicitRule.parentNoticeByCustodian,
      publishAccessList: explicitRule.publishAccessList,
    };
  }

  return {
    ruled: false,
    ruleIds: [],
    citations: [],
    retainUntil: input?.retainUntil ?? null,
    deleteDueAt: input?.deleteDueAt ?? null,
    custodian: decision.custodian,
    custodianDecides: true,
    automaticDestruction: false,
    parentNoticeByCustodian: false,
    publishAccessList: false,
    unruledReason: decision.unruledReason,
  };
}

/**
 * 34 CFR 300.623(d): Read the current list of names and positions of school
 * staff authorized to access personally identifiable safeguarding records.
 */
export async function getSchoolSafeguardingAccessList(
  schoolId?: string | null,
): Promise<Result<SchoolSafeguardingAccessList>> {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : "";
  try {
    const res = await fetch(
      apiUrl(`/api/bff/identity/api/school/safeguarding-contacts/access-list${qs}`),
      {
        method: "GET",
        headers: { accept: "application/json", ...authHeaders() },
        cache: "no-store",
      },
    );
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      return {
        status: "error",
        error: {
          code: typeof body?.code === "string" ? body.code : `HTTP_${res.status}`,
          message: typeof body?.error === "string" ? body.error : "Unable to load access list",
          retryable: res.status >= 500,
        },
      };
    }
    const contacts = Array.isArray(body?.contacts)
      ? (body.contacts as Array<{ name?: unknown; position?: unknown }>)
          .filter((c) => typeof c?.name === "string" && typeof c?.position === "string")
          .map((c) => ({ name: String(c.name), position: String(c.position) }))
      : [];
    return {
      status: "success",
      data: {
        schoolId: typeof body?.schoolId === "string" ? body.schoolId : (schoolId ?? ""),
        contacts,
      },
    };
  } catch {
    return {
      status: "error",
      error: { code: "NETWORK_ERROR", message: "Network error", retryable: true },
    };
  }
}

/**
 * D14 / DV19: Route a parent's request to view or destroy school-held records
 * to the school's named records officers via comms-svc.
 *
 * Never confirms whether a safety record exists and never fetches disclosures.
 */
export async function submitParentSchoolRecordsRequest(
  learnerId: string,
  action: ParentRecordsRequestAction,
): Promise<Result<ParentRecordsRequestReceipt>> {
  try {
    const res = await fetch(
      apiUrl("/api/bff/comms/api/comms/safety-record-requests"),
      {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          ...authHeaders(),
        },
        body: JSON.stringify({ learnerId, action }),
        cache: "no-store",
      },
    );
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      if (res.status === 429) {
        const retryAfterRaw = res.headers?.get?.("retry-after");
        const retryAfterSeconds = retryAfterRaw ? Number.parseInt(retryAfterRaw, 10) : Number.NaN;
        return {
          status: "error",
          error: {
            code: "rate_limited",
            message: typeof body?.error === "string" ? body.error : "Too many requests",
            retryable: true,
            ...(Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
              ? { details: { retryAfterSeconds } }
              : {}),
          },
        };
      }
      return {
        status: "error",
        error: {
          code: typeof body?.code === "string" ? body.code : `HTTP_${res.status}`,
          message: typeof body?.error === "string" ? body.error : "Unable to send request",
          retryable: res.status >= 500,
        },
      };
    }
    return {
      status: "success",
      data: {
        status: "queued",
        custodian: "school",
      },
    };
  } catch {
    return {
      status: "error",
      error: { code: "NETWORK_ERROR", message: "Network error", retryable: true },
    };
  }
}

export type CustodianDestructionOutcome =
  | { status: "destroyed"; destructionId: string }
  | { status: "retained" }
  | { status: "notice_required" }
  | { status: "not_found" }
  | { status: "forbidden" }
  | { status: "error" };

/**
 * D14 / DV19 / 0500: Instruct destruction of a school-held safety record via
 * POST /api/comms/safety-records/:alertId/destroy.
 *
 * Only an active, unrevoked records officer of the creating school can
 * succeed. Never sends notice or returns a child's words.
 */
export async function destroySchoolSafetyRecord(
  alertId: string,
  options: { parentNoticeConfirmed: boolean },
): Promise<CustodianDestructionOutcome> {
  const trimmed = alertId.trim();
  if (!trimmed) return { status: "not_found" };
  try {
    const res = await fetch(
      apiUrl(`/api/bff/comms/api/comms/safety-records/${encodeURIComponent(trimmed)}/destroy`),
      {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          ...authHeaders(),
        },
        body: JSON.stringify({ parentNoticeConfirmed: options.parentNoticeConfirmed === true }),
        cache: "no-store",
      },
    );
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok && body?.status === "destroyed" && typeof body.destructionId === "string") {
      return { status: "destroyed", destructionId: body.destructionId };
    }
    if (res.status === 409) {
      if (body?.error === "notice_required") return { status: "notice_required" };
      if (body?.error === "retained") return { status: "retained" };
    }
    if (res.status === 404) return { status: "not_found" };
    if (res.status === 403) return { status: "forbidden" };
    return { status: "error" };
  } catch {
    return { status: "error" };
  }
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * Formats the 34 CFR 300.623(d) public-inspection access list as CSV with
 * spreadsheet-formula neutralization.
 */
export function formatSafeguardingAccessListCsv(
  contacts: readonly SafeguardingAccessListEntry[],
  headers: { name: string; position: string },
  formatPosition: (position: string) => string,
): string {
  const rows = [
    [escapeCsvCell(headers.name), escapeCsvCell(headers.position)].join(","),
    ...contacts.map((c) => [escapeCsvCell(c.name), escapeCsvCell(formatPosition(c.position))].join(",")),
  ];
  return rows.join("\r\n") + "\r\n";
}
