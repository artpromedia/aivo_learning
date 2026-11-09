"use client";

import { useTranslations } from "next-intl";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import {
  createCoupon,
  bulkGenerateCoupons,
  deactivateCoupon,
  getCouponRedemptions,
  type CouponInput,
} from "@/lib/platform-api";
import type { CouponRow, CouponRedemptionRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

type CouponType = CouponRow["couponType"];

const TYPE_LABEL: Record<CouponType, string> = {
  PROVISIONING: "pilotAccess",
  SUBSCRIPTION: "subscriptionGrant",
  DISCOUNT: "discountType",
};
const TYPE_TONE: Record<CouponType, "info" | "ok" | "neutral"> = {
  PROVISIONING: "info",
  SUBSCRIPTION: "ok",
  DISCOUNT: "neutral",
};

type LifecycleStatus = "active" | "scheduled" | "expired" | "exhausted" | "disabled";

function lifecycleOf(c: CouponRow): LifecycleStatus {
  if (!c.active) return "disabled";
  if (c.expiresAt && new Date(c.expiresAt) < new Date()) return "expired";
  if (c.startsAt && new Date(c.startsAt) > new Date()) return "scheduled";
  if (c.maxRedemptions != null && c.redemptions >= c.maxRedemptions) return "exhausted";
  return "active";
}
const statusTone = (s: LifecycleStatus): "ok" | "warn" | "danger" | "neutral" | "info" =>
  s === "active" ? "ok" : s === "scheduled" ? "info" : s === "disabled" ? "danger" : "warn";

const fmtDate = (iso: string | null, unavailable: string) => (iso ? iso.slice(0, 10) : unavailable);

/** One error voice for the three coupon mutations. SESSION_EXPIRED and
 *  HTTP_401 both mean the operator's backend auth lapsed mid-session — say
 *  so and name the fix (re-login) instead of echoing an opaque code. */
type Translate = (key: string, values?: Record<string, string | number>) => string;
function mutationErrorText(r: { status: string; error?: string }, t: Translate): string {
  if (r.error === "NETWORK") return t("networkError");
  if (r.error === "SESSION_EXPIRED" || r.error === "HTTP_401") return t("sessionExpired");
  return t("mutationFailed");
}
function grantSummary(c: CouponRow, t: Translate): string {
  if (c.couponType === "DISCOUNT") return t("percentOff", { percent: c.discountPct });
  if (c.couponType === "SUBSCRIPTION") return t("days", { days: c.grantsDurationDays ?? t("unavailable") });
  return t("grantSummary", { tier: c.grantsTier ?? t("unavailable"), seats: c.grantsSeatLimit ?? "∞", days: c.grantsDurationDays ?? t("unavailable") });
}

/** The grid requires an `id`; a coupon's identity is its code. */
type CouponGridRow = CouponRow & { id: string };

// Client-safe port of server.ts#adaptCoupon (billing-svc wire → CouponRow):
// the grid fetches through the BFF in the browser, so this file must not
// import from server.ts.
const adaptCouponRow = (wire: unknown): CouponGridRow => {
  const r = wire as Record<string, unknown>;
  const strOrNull = (v: unknown): string | null => (v == null || v === "" || v === false ? null : String(v));
  const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));
  const code = String(r?.code ?? "");
  const t = String(r?.coupon_type ?? "");
  if (!code || !["PROVISIONING", "SUBSCRIPTION", "DISCOUNT"].includes(t) || !Number.isFinite(r?.redemptions) || (t === "DISCOUNT" && !Number.isFinite(r?.discount_pct))) throw new Error("INVALID_COUPON_ROW");
  return {
    id: code,
    code,
    description: strOrNull(r?.description),
    couponType: t === "SUBSCRIPTION" || t === "PROVISIONING" ? t : "DISCOUNT",
    discountPct: Number(r?.discount_pct ?? 0),
    maxRedemptions: numOrNull(r?.max_redemptions),
    maxRedemptionsPerUser: numOrNull(r?.max_redemptions_per_user),
    redemptions: Number(r.redemptions),
    active: Boolean(r?.active),
    emailBound: Boolean(r?.assigned_email),
    assignedEmail: strOrNull(r?.assigned_email),
    campaign: strOrNull(r?.campaign),
    grantsTier: strOrNull(r?.grants_tier),
    grantsPlan: strOrNull(r?.grants_plan),
    grantsSeatLimit: numOrNull(r?.grants_seat_limit),
    grantsDurationDays: numOrNull(r?.grants_duration_days),
    createdAt: strOrNull(r?.created_at),
    startsAt: strOrNull(r?.starts_at),
    expiresAt: strOrNull(r?.expires_at),
  };
};

/** Shared form state for the single + bulk dialogs. */
interface GrantFormState {
  couponType: CouponType;
  description: string;
  campaign: string;
  discountPct: string;
  grantsTier: string;
  grantsPlan: string;
  grantsSeatLimit: string;
  grantsDurationDays: string;
  maxRedemptions: string;
  maxRedemptionsPerUser: string;
  startsAt: string;
  expiresAt: string;
}

const initialGrantForm: GrantFormState = {
  couponType: "PROVISIONING",
  description: "",
  campaign: "",
  discountPct: "20",
  grantsTier: "enterprise",
  grantsPlan: "enterprise",
  grantsSeatLimit: "",
  grantsDurationDays: "90",
  maxRedemptions: "",
  maxRedemptionsPerUser: "",
  startsAt: "",
  expiresAt: "",
};

function buildCouponInput(f: GrantFormState): CouponInput {
  const num = (v: string) => (v.trim() ? Number(v) : undefined);
  const dateIso = (v: string) => (v.trim() ? new Date(v).toISOString() : undefined);
  return {
    couponType: f.couponType,
    description: f.description.trim() || undefined,
    campaign: f.campaign.trim() || undefined,
    discountPct: f.couponType === "DISCOUNT" ? num(f.discountPct) : undefined,
    grantsTier: f.couponType === "PROVISIONING" ? f.grantsTier.trim() || undefined : undefined,
    grantsPlan: f.couponType === "PROVISIONING" ? f.grantsPlan.trim() || undefined : undefined,
    grantsSeatLimit: f.couponType === "PROVISIONING" ? num(f.grantsSeatLimit) : undefined,
    grantsDurationDays: f.couponType !== "DISCOUNT" ? num(f.grantsDurationDays) : undefined,
    maxRedemptions: num(f.maxRedemptions),
    maxRedemptionsPerUser: num(f.maxRedemptionsPerUser),
    startsAt: dateIso(f.startsAt),
    expiresAt: dateIso(f.expiresAt),
  };
}

/** The type/grant/limit/window fields shared by the single + bulk dialogs. */
function GrantFields({ f, set }: { f: GrantFormState; set: (patch: Partial<GrantFormState>) => void }) {
  const t = useTranslations("paA.coupons");
  const digits = (v: string) => v.replace(/[^0-9]/g, "");
  return (
    <>
      <label className="mt-3 block text-xs font-bold text-slate-600">{t("couponType")}<select
          value={f.couponType}
          onChange={(e) => set({ couponType: e.target.value as CouponType })}
          className={FIELD}
        >
          <option value="PROVISIONING">{t("pilotAccessFullTenantEntitlementTierSeats")}</option>
          <option value="SUBSCRIPTION">{t("subscriptionGrantDirectSubscriptionTime")}</option>
          <option value="DISCOUNT">{t("discountCheckoutPercentageOff")}</option>
        </select>
      </label>
      {f.couponType === "DISCOUNT" ? (
        <label className="mt-3 block text-xs font-bold text-slate-600">{t("discount")}<input value={f.discountPct} onChange={(e) => set({ discountPct: digits(e.target.value) })} inputMode="numeric" placeholder="20" className={FIELD} />
        </label>
      ) : null}
      {f.couponType === "PROVISIONING" ? (
        <div className="mt-3 grid grid-cols-3 gap-3">
          <label className="block text-xs font-bold text-slate-600">{t("tier")}<input value={f.grantsTier} onChange={(e) => set({ grantsTier: e.target.value })}  className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">{t("plan")}<input value={f.grantsPlan} onChange={(e) => set({ grantsPlan: e.target.value })} placeholder={t("enterprise")} className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">{t("seatLimit")}<input value={f.grantsSeatLimit} onChange={(e) => set({ grantsSeatLimit: digits(e.target.value) })} inputMode="numeric" placeholder="250" className={FIELD} />
          </label>
        </div>
      ) : null}
      {f.couponType !== "DISCOUNT" ? (
        <label className="mt-3 block text-xs font-bold text-slate-600">{t("accessDurationDays")}<input value={f.grantsDurationDays} onChange={(e) => set({ grantsDurationDays: digits(e.target.value) })} inputMode="numeric" placeholder="90" className={FIELD} />
        </label>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block text-xs font-bold text-slate-600">{t("maxRedemptions")}<input value={f.maxRedemptions} onChange={(e) => set({ maxRedemptions: digits(e.target.value) })} inputMode="numeric" placeholder={t("unlimited")} className={FIELD} />
        </label>
        <label className="block text-xs font-bold text-slate-600">{t("maxPerUser")}<input value={f.maxRedemptionsPerUser} onChange={(e) => set({ maxRedemptionsPerUser: digits(e.target.value) })} inputMode="numeric" placeholder={t("unlimited")} className={FIELD} />
        </label>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block text-xs font-bold text-slate-600">{t("starts")}<input type="date" value={f.startsAt} onChange={(e) => set({ startsAt: e.target.value })} className={FIELD} />
        </label>
        <label className="block text-xs font-bold text-slate-600">{t("expires")}<input type="date" value={f.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} className={FIELD} />
        </label>
      </div>
      <label className="mt-3 block text-xs font-bold text-slate-600">{t("campaignGroupingForAnalytics")}<input value={f.campaign} onChange={(e) => set({ campaign: e.target.value })}  className={FIELD} />
      </label>
      <label className="mt-3 block text-xs font-bold text-slate-600">{t("description")}<input value={f.description} onChange={(e) => set({ description: e.target.value })}  className={FIELD} />
      </label>
    </>
  );
}

function NewCouponDialog({ onCancel, onCreated }: { onCancel: () => void; onCreated: () => void }) {
  const t = useTranslations("paA.coupons");
  const [code, setCode] = useState("");
  const [assignedEmail, setAssignedEmail] = useState("");
  const [f, setF] = useState<GrantFormState>(initialGrantForm);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (patch: Partial<GrantFormState>) => setF((prev) => ({ ...prev, ...patch }));

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label={t("newCoupon")} className="max-h-[90vh] w-[min(520px,100%)] overflow-y-auto rounded-xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">{t("newCoupon")}</h2>
        <p className="mt-1.5 text-sm text-slate-500">{t("oneNamedCodePilotAccessCodesGrant")}</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">{t("code")}<input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}

            className={`${FIELD} font-mono`}
          />
        </label>
        <GrantFields f={f} set={set} />
        <label className="mt-3 block text-xs font-bold text-slate-600">{t("assignedEmailOptionalOnlyThisAccountCan")}<input value={assignedEmail} onChange={(e) => setAssignedEmail(e.target.value)}  className={FIELD} />
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!/^[A-Z0-9_-]{2,64}$/.test(code)) return setErr(t("invalidCode"));
              if (assignedEmail && !/.+@.+\..+/.test(assignedEmail)) return setErr(t("invalidEmail"));
              setBusy(true);
              setErr(null);
              const r = await createCoupon({
                ...buildCouponInput(f),
                code,
                assignedEmail: assignedEmail.trim() || undefined,
              });
              setBusy(false);
              if (r.status === "success") onCreated();
              else setErr(mutationErrorText(r, t));
            }}
          >
            {busy ? t("creating") : t("createCoupon")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function BulkGenerateDialog({ onCancel, onCreated }: { onCancel: () => void; onCreated: () => void }) {
  const t = useTranslations("paA.coupons");
  const [count, setCount] = useState("25");
  const [prefix, setPrefix] = useState("PILOT");
  const [emails, setEmails] = useState("");
  const [f, setF] = useState<GrantFormState>({ ...initialGrantForm, maxRedemptions: "1" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [generated, setGenerated] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const set = (patch: Partial<GrantFormState>) => setF((prev) => ({ ...prev, ...patch }));

  // Result view: the ONE time the generated codes are shown.
  if (generated) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm">
        <div role="dialog" aria-modal="true" aria-label={t("generatedCodes")} className="max-h-[90vh] w-[min(520px,100%)] overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
        <DialogTrap onClose={() => setConfirmDismiss(true)} />
          <h2 className="font-heading text-lg font-semibold text-ink">{t("generatedCount", { count: generated.length })}</h2>
          <p className="mt-1.5 text-sm text-slate-500">{t("copyOrDownloadThemNowThisIs")}</p>
          <pre className="mt-4 max-h-64 overflow-y-auto rounded-xl border border-plane-200 bg-plane-50 p-3 font-mono text-xs leading-relaxed text-ink">
            {generated.join("\n")}
          </pre>
          {/* Dismissing without saving loses the only combined view — warn first. */}
          {confirmDismiss ? (
            <div role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">{t("youHavenTDownloadedOrCopiedThis")}<span className="mt-2 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setConfirmDismiss(false)}>{t("goBack")}</Button>
                <Button onClick={onCreated}>{t("closeAnyway")}</Button>
              </span>
            </div>
          ) : null}
          <div className="mt-5 flex justify-end gap-2.5">
            <Button
              variant="ghost"
              onClick={() => {
                const blob = new Blob([generated.join("\n") + "\n"], { type: "text/csv" });
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = `aivo-coupons-${prefix.toLowerCase()}.csv`;
                a.click();
                URL.revokeObjectURL(a.href);
                setSaved(true);
              }}
            >{t("downloadCsv")}</Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await navigator.clipboard.writeText(generated.join("\n"));
                setCopied(true);
                setSaved(true);
              }}
            >
              {copied ? t("copied") : t("copyAll")}
            </Button>
            <Button onClick={() => (saved ? onCreated() : setConfirmDismiss(true))}>{t("done")}</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label={t("bulkGenerateCoupons")} className="max-h-[90vh] w-[min(520px,100%)] overflow-y-auto rounded-xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-heading text-lg font-semibold text-ink">{t("bulkGenerateCodes")}</h2>
        <p className="mt-1.5 text-sm text-slate-500">{t("mintsUniqueHighEntropyCodesPrefixXxxxxxxxxx")}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">{t("howMany1500")}<input autoFocus value={count} onChange={(e) => setCount(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">{t("prefix")}<input value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} className={`${FIELD} font-mono`} />
          </label>
        </div>
        <GrantFields f={f} set={set} />
        <label className="mt-3 block text-xs font-bold text-slate-600">{t("assignToEmailsOptionalOnePerLine")}<textarea value={emails} onChange={(e) => setEmails(e.target.value)} rows={3}  className={FIELD} />
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const n = Number(count);
              if (!Number.isInteger(n) || n < 1 || n > 500) return setErr(t("invalidCount"));
              const emailList = emails
                .split(/[\n,;]+/)
                .map((e) => e.trim())
                .filter(Boolean);
              if (emailList.length > 0 && emailList.length !== n) {
                return setErr(t("emailCount", { emails: emailList.length, count: n }));
              }
              if (emailList.some((e) => !/.+@.+\..+/.test(e))) return setErr(t("invalidEmail"));
              setBusy(true);
              setErr(null);
              const r = await bulkGenerateCoupons({
                ...buildCouponInput(f),
                count: n,
                prefix: prefix || undefined,
                assignedEmails: emailList.length ? emailList : undefined,
              });
              setBusy(false);
              if (r.status === "success" && Array.isArray(r.data.codes)) setGenerated(r.data.codes);
              else setErr(mutationErrorText(r, t));
            }}
          >
            {busy ? t("generating") : t("generate")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function RedemptionsList({ code }: { code: string }) {
  const t = useTranslations("paA.coupons");
  const [state, setState] = useState<
    | { phase: "loading" }
    | { phase: "error" }
    | { phase: "ready"; rows: CouponRedemptionRow[] }
  >({ phase: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ phase: "loading" });
    getCouponRedemptions(code).then((r) => {
      if (cancelled) return;
      if (r.status === "success" || r.status === "empty") {
        const raw = r.status === "success" ? (r.data.redemptions ?? []) : [];
        setState({
          phase: "ready",
          rows: (raw as any[]).map((x) => ({
            id: String(x.id ?? ""),
            code: String(x.code ?? code),
            campaign: x.campaign ? String(x.campaign) : null,
            couponType: String(x.coupon_type ?? ""),
            userId: x.user_id ? String(x.user_id) : null,
            email: x.email ? String(x.email) : null,
            tenantId: x.tenant_id ? String(x.tenant_id) : null,
            status: x.status === "failed" ? "failed" : "succeeded",
            failureReason: x.failure_reason ? String(x.failure_reason) : null,
            redeemedAt: x.redeemed_at ? String(x.redeemed_at) : null,
          })),
        });
      } else setState({ phase: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (state.phase === "loading") return <p className="mt-2 text-sm text-slate-500">{t("loadingRedemptions")}</p>;
  if (state.phase === "error")
    return <p className="mt-2 text-sm font-semibold text-internal">{t("couldnTLoadTheRedemptionLedgerReopen")}</p>;
  if (state.rows.length === 0)
    return <p className="mt-2 text-sm text-slate-500">{t("noRedemptionAttemptsYet")}</p>;
  return (
    <ul className="mt-2 space-y-1.5">
      {state.rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between rounded-xl border border-plane-100 bg-plane-50 px-3 py-2 text-xs">
          <span className="min-w-0 truncate text-slate-600">{r.email ?? r.userId ?? t("unavailable")}</span>
          <span className="ml-2 flex shrink-0 items-center gap-2">
            {r.status === "succeeded" ? (
              <Badge tone="ok">{t("succeeded")}</Badge>
            ) : (
              <Badge tone="warn">{r.failureReason ?? t("failed")}</Badge>
            )}
            <span className="text-slate-500">{r.redeemedAt ? r.redeemedAt.slice(0, 10) : ""}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function CouponDrawer({
  coupon,
  canManage,
  onClose,
  onDisabled,
}: {
  coupon: CouponRow;
  canManage: boolean;
  onClose: () => void;
  onDisabled: () => void;
}) {
  const t = useTranslations("paA.coupons");
  const tc = useTranslations("confirmDialog");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const status = lifecycleOf(coupon);
  const Stat = ({ label, value }: { label: string; value: string | number }) => (
    <div className="rounded-xl border border-plane-100 bg-plane-50 px-3.5 py-2.5">
      <div className="text-xs font-extrabold text-slate-500">{label}</div>
      <div className="mt-0.5 font-heading text-base font-semibold text-ink">{value}</div>
    </div>
  );
  return (
    <>
    <div className="fixed inset-0 z-[100] flex justify-end bg-slate-900/40 backdrop-blur-sm" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={coupon.code} className="h-full w-[min(460px,100%)] overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {!confirm && <DialogTrap onClose={onClose} />}
        <button type="button" className="mb-3 text-sm font-bold text-aivo-primary" onClick={onClose}>{t("close")}</button>
        <div className="flex items-start justify-between">
          <div>
            <code className="font-mono text-base font-bold text-ink">{coupon.code}</code>
            {coupon.campaign ? <div className="mt-0.5 text-xs text-slate-500">{coupon.campaign}</div> : null}
          </div>
          <Badge tone={statusTone(status)}>{t("statuses." + status)}</Badge>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Stat label={t("type")} value={t(TYPE_LABEL[coupon.couponType])} />
          <Stat label={t("grants")} value={grantSummary(coupon, t)} />
          <Stat label={t("redemptions")} value={`${coupon.redemptions}${coupon.maxRedemptions != null ? ` / ${coupon.maxRedemptions}` : ""}`} />
          <Stat label={t("perUserCap")} value={coupon.maxRedemptionsPerUser ?? "∞"} />
          <Stat label={t("starts")} value={fmtDate(coupon.startsAt, t("unavailable"))} />
          <Stat label={t("expires")} value={fmtDate(coupon.expiresAt, t("unavailable"))} />
        </div>
        {coupon.emailBound ? (
          <div className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
            {t("emailBound", { email: coupon.assignedEmail ?? t("unavailable") })}
          </div>
        ) : null}
        {coupon.description ? <p className="mt-3 text-sm text-slate-500">{coupon.description}</p> : null}
        <h3 className="mt-5 text-xs font-extrabold text-slate-500">{t("redemptionLedger")}</h3>
        <RedemptionsList code={coupon.code} />
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <p className="mt-3 text-xs text-slate-600">{t("receiptGap")}</p>
        {canManage && coupon.active && <div className="mt-5"><Button variant="danger" disabled={busy} onClick={() => setConfirm({
          operationKey: "coupon.disable:" + coupon.code, title: t("disableTitle", { code: coupon.code }), confirmLabel: t("disable"),
          tone: "danger", body: t("disableScope", { code: coupon.code, type: t(TYPE_LABEL[coupon.couponType]), used: coupon.redemptions, cap: coupon.maxRedemptions ?? "∞", expires: fmtDate(coupon.expiresAt, t("unavailable")) }),
          onConfirm: async () => {
            setBusy(true); setErr(null);
            const result = await deactivateCoupon(coupon.code);
            setBusy(false);
            if (result.status === "success") onDisabled();
            else setErr(mutationErrorText(result, t));
            return outcomeFromResult(result, tc("failedFallback"), (requestId) => tc("supportReference", { requestId }));
          },
        })}>{t("disable")}</Button></div>}

      </aside>
    </div>
    <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

export function CouponsClient({ canManage }: { canManage: boolean }) {
  const t = useTranslations("paA.coupons");
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [bulk, setBulk] = useState(false);
  const [open, setOpen] = useState<CouponRow | null>(null);
  // Successful mutations bump reloadKey (the grid re-fetches its current page)
  // AND router.refresh() (the server-rendered stat strip re-reads).
  const [reload, setReload] = useState(0);
  const mutated = () => {
    setReload((n) => n + 1);
    router.refresh();
  };

  const fetcher = useMemo(() => async () => {
    const response = await fetch("/api/bff/billing/api/billing/admin/coupons", { cache: "no-store", headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("coupon_read_unavailable");
    const wire: unknown = await response.json();
    const list = (wire as { coupons?: unknown[] })?.coupons;
    if (!Array.isArray(list) || !list.every((row) => row && typeof row === "object" && typeof (row as { code?: unknown }).code === "string")) throw new Error("invalid_coupon_list");
    const rows = list.map(adaptCouponRow);
    return { rows, total: rows.length, offset: 1, nextCursor: null, prevCursor: null, hiddenColumns: [], missingSources: [], asOf: new Date().toISOString() };
  }, []);

  const columns: GridColumn<CouponGridRow>[] = [
    {
      key: "code", label: t("code"), cardRole: "title",
      cell: (r) => (
        <div>
          <code className="font-mono text-xs font-bold text-ink">{r.code}</code>
          {r.campaign ? <div className="text-xs text-slate-500">{r.campaign}</div> : null}
        </div>
      ),
    },
    { key: "type", label: t("type"), cardRole: "badge", cell: (r) => <Badge tone={TYPE_TONE[r.couponType]}>{t(TYPE_LABEL[r.couponType])}</Badge> },
    { key: "grants", label: t("grants"), cell: (r) => <span className="text-slate-600">{grantSummary(r, t)}</span> },
    {
      key: "redemptions", label: t("redemptions"), align: "right",
      cell: (r) => <span className="tabular-nums text-slate-600">{r.redemptions.toLocaleString()}<span className="text-slate-600"> / {r.maxRedemptions?.toLocaleString() ?? "∞"}</span></span>,
    },
    { key: "status", label: t("status"), cardRole: "badge", cell: (r) => <Badge tone={statusTone(lifecycleOf(r))}>{t("statuses." + lifecycleOf(r))}</Badge> },
    { key: "expires", label: t("expires"), cell: (r) => <span className="text-slate-500">{fmtDate(r.expiresAt, t("unavailable"))}</span> },
  ];

  return (
    <>
      {canManage ? (
        <div className="mb-3 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={() => setBulk(true)}>{t("bulkGenerate")}</Button>
          <Button onClick={() => setCreating(true)}>{t("newCouponExtra")}</Button>
        </div>
      ) : null}
      <AdminDataGrid
        sourceId={SOURCE_IDS.coupons}
        heading={t("couponCodes")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.code}
        canManage={canManage}
        onRowClick={(r) => setOpen(r)}
        queryControls={false}
        reloadKey={reload}
        emptyTitle={t("noCouponCodesYet")}
        emptyBody={t("createASingleCodeOrBulkGenerate")}
      />
      {open ? (
        <CouponDrawer
          coupon={open}
          canManage={canManage}
          onClose={() => setOpen(null)}
          onDisabled={() => {
            setOpen(null);
            mutated();
          }}
        />
      ) : null}
      {creating ? (
        <NewCouponDialog
          onCancel={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            mutated();
          }}
        />
      ) : null}
      {bulk ? (
        <BulkGenerateDialog
          onCancel={() => setBulk(false)}
          onCreated={() => {
            setBulk(false);
            mutated();
          }}
        />
      ) : null}
    </>
  );
}
