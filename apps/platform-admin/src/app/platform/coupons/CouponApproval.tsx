"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DialogTrap } from "@aivo/overlay-kit";
import { Button } from "@/components/primitives";
import { StepUpDialog } from "@/components/auth/StepUpDialog";
import type { Operator } from "@/components/auth/useStepUp";
import type { PlatformRole } from "@/lib/rbac/roles";
import { bulkGenerateCoupons, createCoupon, type CouponInput, type Result } from "@/lib/platform-api";

export type CouponOperator = Operator & { role: PlatformRole; canReadAudit: boolean };
export type CouponAttempt = {
  key: string;
  input: CouponInput & ({ code: string } | { count: number; prefix?: string; assignedEmails?: string[] });
};
type Outcome = { ok?: boolean; count?: number; code?: string; codes?: string[]; replayed?: boolean; auditDelivered?: boolean };
export type Receipt = Outcome & { key: string; receivedAt: number };

export async function submitCoupon({ key, input }: CouponAttempt, proof: string): Promise<Result<Outcome>> {
  if (!proof.trim() || !key) return { status: "error", error: "step_up_required" };
  const result: Result<Outcome> = "count" in input
    ? await bulkGenerateCoupons(input, proof, key)
    : await createCoupon(input, proof, key);
  if (result.status !== "success") return result;
  const data = result.data;
  const matches = data?.ok === true && ("count" in input
    ? data.count === input.count && Array.isArray(data.codes) && data.codes.length === input.count
      && data.codes.every((code) => typeof code === "string" && code.length > 0)
      && new Set(data.codes).size === input.count
    : data.code === input.code);
  if (!matches) return { status: "error", error: "unconfirmed" };
  return {
    status: "success",
    data: {
      ok: true,
      ...("count" in input ? { codes: data.codes, count: data.count } : { code: data.code }),
      auditDelivered: typeof data.auditDelivered === "boolean" ? data.auditDelivered : undefined,
      replayed: data.replayed === true,
    },
  };
}

function OperatorLine({ operator }: { operator: CouponOperator }) {
  const roles = useTranslations("settings.profile.roles");
  return <p className="text-sm text-slate-600"><bdi>{operator.name}</bdi> · {roles(operator.role)}</p>;
}

// Billing reports whether appendAudit succeeded, but supplies no audit ID
// or issued-at timestamp. Identify the request and its local receipt instead.
export function CouponReceipt({ operator, receipt }: { operator: CouponOperator; receipt: Receipt }) {
  const t = useTranslations("paA.coupons");
  const locale = useLocale();
  const heading = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <section className="space-y-3 break-words text-sm">
      <h2 ref={heading} tabIndex={-1} className="font-heading text-lg font-semibold text-ink">
        {receipt.codes ? t("generatedCount", { count: receipt.codes.length }) : t("created", { code: receipt.code! })}
      </h2>
      <OperatorLine operator={operator} />
      {receipt.replayed && <p role="status">{t("replayed")}</p>}
      {receipt.auditDelivered === true ? (
        <p className="font-bold text-audit-confirmed" role="status">{t("auditWritten")}</p>
      ) : (
        <p className="font-bold text-audit-failed" role="alert">{t(receipt.auditDelivered === false ? "auditMissing" : "auditUnknown")}</p>
      )}
      <dl>
        <dt className="font-bold">{t("received")}</dt>
        <dd>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "long" }).format(receipt.receivedAt)}</dd>
        <dt className="mt-2 font-bold">{t("requestRef")}</dt>
        <dd><code dir="ltr">{receipt.key}</code></dd>
      </dl>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" className="min-h-12" onClick={async () => {
          try { await navigator.clipboard.writeText(receipt.key); setCopied(true); }
          catch { setCopied(false); }
        }}>{t(copied ? "copied" : "copy")}</Button>
        {operator.canReadAudit && <a href="/platform/audit" target="_blank" rel="noopener noreferrer" className="font-bold text-action underline">
          {t("auditLink")}
        </a>}
      </div>
    </section>
  );
}

export function CouponApproval({ attempt, operator, onEdit, onComplete, onCancel }: {
  attempt: CouponAttempt;
  operator: CouponOperator;
  onEdit: () => void;
  onCancel: () => void;
  onComplete: (receipt: Receipt) => void;
}) {
  const t = useTranslations("paA.coupons");
  const other = useTranslations();
  const [verifying, setVerifying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [resolution, setResolution] = useState<"review" | "retry" | "checkList">("review");
  const uncertain = resolution !== "review";
  const checkList = resolution === "checkList";
  const [challenge, setChallenge] = useState(0);
  const firstSend = useRef<number | null>(null);
  const activeChallenge = useRef(0);
  const confirm = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = attempt.input;
  const bulk = "count" in input;
  const action = bulk ? t("generate") : t("createCoupon");

  useEffect(() => {
    if (verifying || checkList) panel.current?.querySelector("button")?.focus();
    else if (!busy) (confirm.current ?? panel.current?.querySelector("h2"))?.focus();
  }, [verifying, busy, checkList]);

  function cancelChallenge() {
    activeChallenge.current = 0;
    setVerifying(false);
  }

  function returnToList() {
    setResolution("checkList");
    setError(t(bulk ? "bulkUnconfirmed" : "codeUnconfirmed"));
  }

  async function elevated(proof: string) {
    // Ignore a result from a cancelled challenge, and consume each handoff once.
    if (!challenge || activeChallenge.current !== challenge || !panel.current) return;
    activeChallenge.current = 0;
    setVerifying(false);
    // The billing replay record expires 24 hours after the first write.
    // Only a fixed, unique code can be retried within that window.
    const now = Date.now();
    firstSend.current ??= now;
    if (uncertain && now - firstSend.current >= 24 * 60 * 60 * 1000) {
      returnToList();
      return;
    }
    setBusy(true);
    const result = await submitCoupon(attempt, proof);
    if (result.status === "success") {
      onComplete({ ...result.data, key: attempt.key, receivedAt: Date.now() });
      return;
    }
    setBusy(false);
    // A named insert can commit before its replay record. A duplicate on
    // retry does not confirm which request won, so reconcile via the list.
    if (!bulk && uncertain && result.status === "error" && result.httpStatus === 409
      && (result.code === "duplicate_code" || result.error === "duplicate_code")) {
      returnToList();
    } else if (result.status === "error" && result.error === "step_up_required"
      && (result.httpStatus == null || result.httpStatus === 401 || result.httpStatus === 403)) {
      setError(other("operatorLifecycle.outcome.stepUpExpired"));
    } else if (result.status === "error" && result.httpStatus === 401) {
      setError(t("sessionExpired"));
    } else if (result.status === "error" && result.httpStatus && result.httpStatus < 500 && result.httpStatus !== 408) {
      setError(t("mutationFailed"));
    } else if (bulk) {
      returnToList();
    } else {
      setResolution("retry");
      setError(t("unconfirmed"));
    }
  }

  return (
    <div ref={panel} className="break-words">
      <DialogTrap onClose={() => {
        if (verifying) cancelChallenge();
        else if (!busy && uncertain) onCancel();
        else if (!busy) onEdit();
      }} />
      {verifying && <StepUpDialog operation="billing.mutate" actionLabel={action} operator={operator}
        onClose={cancelChallenge} onElevated={elevated} />}
      <div hidden={verifying}>
        <h2 tabIndex={-1} className="font-heading text-lg font-semibold text-ink">{t("review")} · {action}</h2>
        <OperatorLine operator={operator} />
        <dl className="my-4 grid gap-2 rounded-xl bg-plane-50 p-4 text-sm">
          <div><dt className="font-bold">{bulk ? t("prefix") : t("code")}</dt>
            <dd><bdi>{bulk ? input.prefix || "AIVO" : input.code}</bdi>{bulk && <> × {input.count}</>}</dd></div>
          <div><dt className="font-bold">{t("grants")}</dt>
            <dd>{input.couponType === "DISCOUNT" ? t("percentOff", { percent: input.discountPct ?? 0 }) :
              input.couponType === "SUBSCRIPTION" ? t("days", { days: input.grantsDurationDays ?? 0 }) :
              t("grantSummary", { tier: input.grantsTier ?? t("unavailable"), seats: input.grantsSeatLimit ?? "∞", days: input.grantsDurationDays ?? 0 })}</dd>
          </div>
          {input.grantsPlan && <div><dt className="font-bold">{t("plan")}</dt><dd>{input.grantsPlan}</dd></div>}
          <div><dt className="font-bold">{t("maxRedemptions")}</dt><dd>{input.maxRedemptions ?? (bulk ? 1 : t("unlimited"))}</dd></div>
          <div><dt className="font-bold">{t("maxPerUser")}</dt><dd>{input.maxRedemptionsPerUser ?? t("unlimited")}</dd></div>
          {input.startsAt && <div><dt className="font-bold">{t("starts")}</dt><dd>{input.startsAt.slice(0,10)}</dd></div>}
          {input.expiresAt && <div><dt className="font-bold">{t("expires")}</dt><dd>{input.expiresAt.slice(0,10)}</dd></div>}
          {input.campaign && <div><dt className="font-bold">{t("campaignGroupingForAnalytics")}</dt><dd>{input.campaign}</dd></div>}
          {input.description && <div><dt className="font-bold">{t("description")}</dt><dd>{input.description}</dd></div>}
          {input.assignedEmail && <div><dt className="font-bold">{t("assignedEmailOptionalOnlyThisAccountCan")}</dt><dd>{input.assignedEmail}</dd></div>}
          {bulk && input.assignedEmails && <div><dt className="font-bold">{t("assignToEmailsOptionalOnePerLine")}</dt>
            <dd className="max-h-32 overflow-auto whitespace-pre-line" tabIndex={0}>{input.assignedEmails.join("\n")}</dd></div>}
        </dl>
        {input.couponType === "DISCOUNT" && <p className="text-sm">{t("discountNotice")}</p>}
        {error && <p role="alert" className="mt-3 font-bold text-internal">{error}</p>}
        {busy && <p role="status">{t(bulk ? "generating" : "creating")}</p>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {checkList ? (
            <Button onClick={onCancel}>{t("checkCodes")}</Button>
          ) : (
            <>
              <Button variant="ghost" disabled={busy} onClick={uncertain ? onCancel : onEdit}>{t(uncertain ? "close" : "goBack")}</Button>
              <Button disabled={busy} onClick={(event) => {
                confirm.current = event.currentTarget;
                activeChallenge.current = challenge + 1;
                setChallenge(challenge + 1);
                setError(undefined);
                setVerifying(true);
              }}>{uncertain ? t("verifyAndRetry") : t("verifyCreate")}</Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
