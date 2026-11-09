import type {
  SupportCaseFilters,
  SupportCaseWriteBody,
} from "@/lib/contracts/support-cases";

export interface SupportCaseFilterInput {
  status: string;
  ownerMode: "all" | "mine" | "specific";
  ownerUserId: string;
  learnerId: string;
}

export function buildSupportCaseFilters(
  tenantId: string,
  actorId: string,
  input: SupportCaseFilterInput,
): SupportCaseFilters {
  return {
    tenantId,
    ...(input.status ? { status: input.status as SupportCaseFilters["status"] } : {}),
    ...(input.ownerMode === "mine"
      ? { ownerUserId: actorId }
      : input.ownerMode === "specific" && input.ownerUserId.trim()
        ? { ownerUserId: input.ownerUserId.trim() }
        : {}),
    ...(input.learnerId.trim() ? { learnerId: input.learnerId.trim() } : {}),
  };
}

export interface AvailabilityDraft {
  status: "available" | "on_leave";
  from: string;
  until: string;
  backupUserId: string;
}

export function validateAvailabilityDraft(
  draft: AvailabilityDraft,
  actorId: string,
): string | null {
  if (draft.backupUserId.trim() && draft.backupUserId.trim() === actorId) return "backupUserId";
  if (draft.from && Number.isNaN(Date.parse(draft.from))) return "from";
  if (draft.until && Number.isNaN(Date.parse(draft.until))) return "until";
  if (draft.from && draft.until && Date.parse(draft.until) <= Date.parse(draft.from)) return "dateRange";
  return null;
}

export function supportCaseErrorCode(error?: {
  code: string;
  details?: Record<string, unknown>;
}): string {
  const details = error?.details;
  const nested = details?.error;
  if (nested && typeof nested === "object" && "code" in nested && typeof nested.code === "string") {
    return nested.code;
  }
  if (error?.code === "SVC_403") return "FORBIDDEN";
  if (error?.code === "SVC_404") return "NOT_FOUND";
  if (error?.code === "SVC_401") return "UNAUTHENTICATED";
  return error?.code ?? "SERVICE_UNREACHABLE";
}

const optionalIsoDate = (value: string): string | undefined =>
  value ? new Date(value).toISOString() : undefined;

const evidenceIdList = (value: string): string[] =>
  value.split(",").map((id) => id.trim()).filter(Boolean);

export const supportCaseBodies = {
  assign(
    expectedVersion: number,
    ownerUserId: string,
    ownerRole: string,
  ): SupportCaseWriteBody {
    return { expectedVersion, ownerUserId: ownerUserId.trim(), ownerRole };
  },
  acknowledge(
    expectedVersion: number,
    nextAction: string,
    nextActionDueAt: string,
  ): SupportCaseWriteBody {
    return { expectedVersion, nextAction: nextAction.trim(), nextActionDueAt: optionalIsoDate(nextActionDueAt) };
  },
  recordAction(
    expectedVersion: number,
    kind: string,
    receipt: { recommendationId?: string; sessionRef?: string; requestId?: string },
    appliedAt: string,
    outcomeCheckDueAt: string,
  ): SupportCaseWriteBody {
    return {
      expectedVersion,
      kind,
      receipt: Object.fromEntries(
        Object.entries(receipt)
          .filter(([, value]) => value?.trim())
          .map(([key, value]) => [key, value?.trim()]),
      ),
      appliedAt: optionalIsoDate(appliedAt),
      outcomeCheckDueAt: optionalIsoDate(outcomeCheckDueAt),
    };
  },
  outcome(
    expectedVersion: number,
    observedAt: string,
    evidenceIds: string,
    verdict: string,
  ): SupportCaseWriteBody {
    return { expectedVersion, observedAt: optionalIsoDate(observedAt), evidenceIds: evidenceIdList(evidenceIds), verdict };
  },
  handoff(
    expectedVersion: number,
    toUserId: string,
    toRole: string,
    reason: string,
  ): SupportCaseWriteBody {
    return { expectedVersion, toUserId: toUserId.trim(), toRole, reason: reason.trim() };
  },
  terminal(
    expectedVersion: number,
    reason: string,
    evidenceIds = "",
    extras: { duplicateOf?: string; safeguardingRef?: string } = {},
  ): SupportCaseWriteBody {
    return {
      expectedVersion,
      reason: reason.trim(),
      evidenceIds: evidenceIdList(evidenceIds),
      ...Object.fromEntries(
        Object.entries(extras)
          .filter(([, value]) => value?.trim())
          .map(([key, value]) => [key, value?.trim()]),
      ),
    };
  },
  availability(draft: AvailabilityDraft): {
    status: AvailabilityDraft["status"];
    from?: string;
    until?: string;
    backupUserId?: string;
  } {
    return {
      status: draft.status,
      ...(optionalIsoDate(draft.from) ? { from: optionalIsoDate(draft.from) } : {}),
      ...(optionalIsoDate(draft.until) ? { until: optionalIsoDate(draft.until) } : {}),
      ...(draft.backupUserId.trim() ? { backupUserId: draft.backupUserId.trim() } : {}),
    };
  },
};
