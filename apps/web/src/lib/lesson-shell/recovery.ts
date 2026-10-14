export type LessonRecoveryKind = "transport" | "policy" | "qualification" | "profile" | "content" | "generation" | "dependency";
export interface LessonRecovery {
  kind: LessonRecoveryKind;
  code: string;
  retryable: boolean;
  action: "retry_resume" | "adult_review";
}

/** Classify codes, never HTTP prose or an invented successful lesson. */
export function lessonRecovery(error?: { code?: string; details?: unknown }): LessonRecovery {
  const details = error?.details as { code?: string; reasons?: string[]; reason?: string } | undefined;
  const code = typeof details?.code === "string" ? details.code : error?.code ?? "unknown";
  const reasons = [code, ...(Array.isArray(details?.reasons) ? details.reasons : []), details?.reason ?? ""].join(" ");
  let kind: LessonRecoveryKind = "dependency";
  let retryable = true;
  if (/qualification|unqualified|certification/.test(reasons)) { kind = "qualification"; retryable = false; }
  else if (/consent|policy|forbidden|FORBIDDEN|unauthorized|entitlement|SVC_403|SVC_401/.test(reasons)) { kind = "policy"; retryable = false; }
  else if (/profile|baseline|readiness/.test(reasons)) { kind = "profile"; retryable = /unavailable/.test(reasons); }
  else if (/NETWORK|NET_DOWN|SVC_502|SVC_504|SVC_NOT_CONFIGURED|SERVICE_UNREACHABLE|UPSTREAM_UNREACHABLE|transport|timeout/.test(reasons)) kind = "transport";
  else if (/generation|model_unavailable/.test(reasons)) kind = "generation";
  else if (/dependency/.test(reasons)) kind = "dependency";
  else if (/content|curriculum|variant|source|contract|prepare_request_settled|idempotency/.test(reasons)) {
    kind = "content"; retryable = /unavailable|verification/.test(reasons);
  }
  return { kind, code, retryable, action: retryable ? "retry_resume" : "adult_review" };
}
