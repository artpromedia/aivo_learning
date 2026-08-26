"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import {
  createCoupon,
  bulkGenerateCoupons,
  deactivateCoupon,
  getCouponRedemptions,
  type CouponInput,
} from "@/lib/platform-api";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { CouponRow, CouponRedemptionRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

type CouponType = CouponRow["couponType"];

const TYPE_LABEL: Record<CouponType, string> = {
  PROVISIONING: "Pilot access",
  SUBSCRIPTION: "Subscription grant",
  DISCOUNT: "Discount",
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

const fmtDate = (iso: string | null) => (iso ? iso.slice(0, 10) : "—");

/** One error voice for the three coupon mutations. SESSION_EXPIRED and
 *  HTTP_401 both mean the operator's backend auth lapsed mid-session — say
 *  so and name the fix (re-login) instead of echoing an opaque code. */
function mutationErrorText(r: { status: string; error?: string }, verb: string): string {
  if (r.status !== "error") return `${verb} failed (unknown).`;
  if (r.error === "NETWORK") return "Network error — please retry.";
  if (r.error === "SESSION_EXPIRED" || r.error === "HTTP_401")
    return "Your session has expired — sign in again, then retry.";
  return `${verb} failed (${r.error}).`;
}

function grantSummary(c: CouponRow): string {
  if (c.couponType === "DISCOUNT") return `${c.discountPct}% off`;
  if (c.couponType === "SUBSCRIPTION") return `${c.grantsDurationDays ?? "—"} days`;
  const seats = c.grantsSeatLimit != null ? `, ${c.grantsSeatLimit} seats` : "";
  return `${c.grantsTier ?? "—"}${seats}, ${c.grantsDurationDays ?? "—"} days`;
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
  return {
    id: code,
    code,
    description: strOrNull(r?.description),
    couponType: t === "SUBSCRIPTION" || t === "PROVISIONING" ? t : "DISCOUNT",
    discountPct: Number(r?.discount_pct ?? 0),
    maxRedemptions: numOrNull(r?.max_redemptions),
    maxRedemptionsPerUser: numOrNull(r?.max_redemptions_per_user),
    redemptions: Number(r?.redemptions ?? 0),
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

// Tab KEYS must equal the old predicate-tab LABELS so existing ?tab= deep
// links keep resolving; the server filters by key.
const TABS = [
  { key: "Pilot access", label: "Pilot access" },
  { key: "Subscription grants", label: "Subscription grants" },
  { key: "Discounts", label: "Discounts" },
  { key: "Disabled", label: "Disabled" },
] as const;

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
  const digits = (v: string) => v.replace(/[^0-9]/g, "");
  return (
    <>
      <label className="mt-3 block text-xs font-bold text-slate-600">
        Coupon type
        <select
          value={f.couponType}
          onChange={(e) => set({ couponType: e.target.value as CouponType })}
          className={FIELD}
        >
          <option value="PROVISIONING">Pilot access — full tenant entitlement (tier + seats + duration)</option>
          <option value="SUBSCRIPTION">Subscription grant — direct subscription time</option>
          <option value="DISCOUNT">Discount — checkout percentage off</option>
        </select>
      </label>
      {f.couponType === "DISCOUNT" ? (
        <label className="mt-3 block text-xs font-bold text-slate-600">
          Discount (%)
          <input value={f.discountPct} onChange={(e) => set({ discountPct: digits(e.target.value) })} inputMode="numeric" placeholder="20" className={FIELD} />
        </label>
      ) : null}
      {f.couponType === "PROVISIONING" ? (
        <div className="mt-3 grid grid-cols-3 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            Tier
            <input value={f.grantsTier} onChange={(e) => set({ grantsTier: e.target.value })} placeholder="enterprise" className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Plan
            <input value={f.grantsPlan} onChange={(e) => set({ grantsPlan: e.target.value })} placeholder="enterprise" className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Seat limit
            <input value={f.grantsSeatLimit} onChange={(e) => set({ grantsSeatLimit: digits(e.target.value) })} inputMode="numeric" placeholder="250" className={FIELD} />
          </label>
        </div>
      ) : null}
      {f.couponType !== "DISCOUNT" ? (
        <label className="mt-3 block text-xs font-bold text-slate-600">
          Access duration (days)
          <input value={f.grantsDurationDays} onChange={(e) => set({ grantsDurationDays: digits(e.target.value) })} inputMode="numeric" placeholder="90" className={FIELD} />
        </label>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block text-xs font-bold text-slate-600">
          Max redemptions
          <input value={f.maxRedemptions} onChange={(e) => set({ maxRedemptions: digits(e.target.value) })} inputMode="numeric" placeholder="unlimited" className={FIELD} />
        </label>
        <label className="block text-xs font-bold text-slate-600">
          Max per user
          <input value={f.maxRedemptionsPerUser} onChange={(e) => set({ maxRedemptionsPerUser: digits(e.target.value) })} inputMode="numeric" placeholder="unlimited" className={FIELD} />
        </label>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block text-xs font-bold text-slate-600">
          Starts
          <input type="date" value={f.startsAt} onChange={(e) => set({ startsAt: e.target.value })} className={FIELD} />
        </label>
        <label className="block text-xs font-bold text-slate-600">
          Expires
          <input type="date" value={f.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} className={FIELD} />
        </label>
      </div>
      <label className="mt-3 block text-xs font-bold text-slate-600">
        Campaign (grouping for analytics)
        <input value={f.campaign} onChange={(e) => set({ campaign: e.target.value })} placeholder="district-pilots-2026" className={FIELD} />
      </label>
      <label className="mt-3 block text-xs font-bold text-slate-600">
        Description
        <input value={f.description} onChange={(e) => set({ description: e.target.value })} placeholder="Northgate USD pilot" className={FIELD} />
      </label>
    </>
  );
}

function NewCouponDialog({ onCancel, onCreated }: { onCancel: () => void; onCreated: () => void }) {
  const [code, setCode] = useState("");
  const [assignedEmail, setAssignedEmail] = useState("");
  const [f, setF] = useState<GrantFormState>(initialGrantForm);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (patch: Partial<GrantFormState>) => setF((prev) => ({ ...prev, ...patch }));

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="New coupon" className="max-h-[90vh] w-[min(520px,100%)] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">New coupon</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          One named code. Pilot-access codes grant a full tenant entitlement on redemption; discounts apply at checkout. Redemption is atomic — concurrent redeems can never exceed the cap.
        </p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          Code
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
            placeholder="PILOT-NORTHGATE"
            className={`${FIELD} font-mono`}
          />
        </label>
        <GrantFields f={f} set={set} />
        <label className="mt-3 block text-xs font-bold text-slate-600">
          Assigned email (optional — only this account can redeem)
          <input value={assignedEmail} onChange={(e) => setAssignedEmail(e.target.value)} placeholder="admin@district.org" className={FIELD} />
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!/^[A-Z0-9_-]{2,64}$/.test(code)) return setErr("Enter a code (2–64 chars: A–Z, 0–9, - or _).");
              if (assignedEmail && !/.+@.+\..+/.test(assignedEmail)) return setErr("Enter a valid assigned email (or leave it blank).");
              setBusy(true);
              setErr(null);
              const r = await createCoupon({
                ...buildCouponInput(f),
                code,
                assignedEmail: assignedEmail.trim() || undefined,
              });
              setBusy(false);
              if (r.status === "success") onCreated();
              else setErr(mutationErrorText(r, "Create"));
            }}
          >
            {busy ? "Creating…" : "Create coupon"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function BulkGenerateDialog({ onCancel, onCreated }: { onCancel: () => void; onCreated: () => void }) {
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
        <div role="dialog" aria-modal="true" aria-label="Generated codes" className="max-h-[90vh] w-[min(520px,100%)] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
        <DialogTrap onClose={() => setConfirmDismiss(true)} />
          <h2 className="font-heading text-lg font-semibold text-ink">{generated.length} codes generated</h2>
          <p className="mt-1.5 text-[13px] text-slate-500">
            Copy or download them now — this is the only time the batch is shown together. Individual codes stay visible on the codes list.
          </p>
          <pre className="mt-4 max-h-64 overflow-y-auto rounded-xl border border-plane-200 bg-plane-50 p-3 font-mono text-[12px] leading-relaxed text-ink">
            {generated.join("\n")}
          </pre>
          {/* Dismissing without saving loses the only combined view — warn first. */}
          {confirmDismiss ? (
            <div role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-bold text-amber-800">
              You haven&apos;t downloaded or copied this batch. Once closed, the codes are only visible one at a time on the list.
              <span className="mt-2 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setConfirmDismiss(false)}>Go back</Button>
                <Button onClick={onCreated}>Close anyway</Button>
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
            >
              Download CSV
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await navigator.clipboard.writeText(generated.join("\n"));
                setCopied(true);
                setSaved(true);
              }}
            >
              {copied ? "Copied ✓" : "Copy all"}
            </Button>
            <Button onClick={() => (saved ? onCreated() : setConfirmDismiss(true))}>Done</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Bulk generate coupons" className="max-h-[90vh] w-[min(520px,100%)] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-heading text-lg font-semibold text-ink">Bulk generate codes</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          Mints unique high-entropy codes (PREFIX-XXXXXXXXXX). Bulk codes default to single-use. Paste one email per line to assign each code to a specific account (CSV import).
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            How many (1–500)
            <input autoFocus value={count} onChange={(e) => setCount(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Prefix
            <input value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} className={`${FIELD} font-mono`} />
          </label>
        </div>
        <GrantFields f={f} set={set} />
        <label className="mt-3 block text-xs font-bold text-slate-600">
          Assign to emails (optional — one per line, must match the count)
          <textarea value={emails} onChange={(e) => setEmails(e.target.value)} rows={3} placeholder={"parent1@example.org\nparent2@example.org"} className={FIELD} />
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const n = Number(count);
              if (!Number.isInteger(n) || n < 1 || n > 500) return setErr("Enter a count between 1 and 500.");
              const emailList = emails
                .split(/[\n,;]+/)
                .map((e) => e.trim())
                .filter(Boolean);
              if (emailList.length > 0 && emailList.length !== n) {
                return setErr(`You pasted ${emailList.length} emails but asked for ${n} codes — they must match 1:1.`);
              }
              if (emailList.some((e) => !/.+@.+\..+/.test(e))) return setErr("One of the pasted emails is invalid.");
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
              else setErr(mutationErrorText(r, "Generation"));
            }}
          >
            {busy ? "Generating…" : "Generate"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function RedemptionsList({ code }: { code: string }) {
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

  if (state.phase === "loading") return <p className="mt-2 text-[13px] text-slate-400">Loading redemptions…</p>;
  if (state.phase === "error")
    return <p className="mt-2 text-[13px] font-semibold text-internal">Couldn&apos;t load the redemption ledger — reopen the drawer to retry.</p>;
  if (state.rows.length === 0)
    return <p className="mt-2 text-[13px] text-slate-400">No redemption attempts yet.</p>;
  return (
    <ul className="mt-2 space-y-1.5">
      {state.rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between rounded-xl border border-plane-100 bg-plane-50 px-3 py-2 text-[12.5px]">
          <span className="min-w-0 truncate text-slate-600">{r.email ?? r.userId ?? "—"}</span>
          <span className="ml-2 flex shrink-0 items-center gap-2">
            {r.status === "succeeded" ? (
              <Badge tone="ok">succeeded</Badge>
            ) : (
              <Badge tone="warn">{r.failureReason ?? "failed"}</Badge>
            )}
            <span className="text-slate-400">{r.redeemedAt ? r.redeemedAt.slice(0, 10) : ""}</span>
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
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const status = lifecycleOf(coupon);
  const Stat = ({ label, value }: { label: string; value: string | number }) => (
    <div className="rounded-xl border border-plane-100 bg-plane-50 px-3.5 py-2.5">
      <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{label}</div>
      <div className="mt-0.5 font-heading text-[15px] font-semibold text-ink">{value}</div>
    </div>
  );
  return (
    <div className="fixed inset-0 z-[100] flex justify-end bg-slate-900/40 backdrop-blur-sm" onClick={onClose}>
      <aside className="h-full w-[min(460px,100%)] overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <code className="font-mono text-[15px] font-bold text-ink">{coupon.code}</code>
            {coupon.campaign ? <div className="mt-0.5 text-[12px] text-slate-400">{coupon.campaign}</div> : null}
          </div>
          <Badge tone={statusTone(status)}>{status}</Badge>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Stat label="Type" value={TYPE_LABEL[coupon.couponType]} />
          <Stat label="Grants" value={grantSummary(coupon)} />
          <Stat label="Redemptions" value={`${coupon.redemptions}${coupon.maxRedemptions != null ? ` / ${coupon.maxRedemptions}` : ""}`} />
          <Stat label="Per-user cap" value={coupon.maxRedemptionsPerUser ?? "∞"} />
          <Stat label="Starts" value={fmtDate(coupon.startsAt)} />
          <Stat label="Expires" value={fmtDate(coupon.expiresAt)} />
        </div>
        {coupon.emailBound ? (
          <div className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-[12.5px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
            Email-bound: only {coupon.assignedEmail} can redeem this code.
          </div>
        ) : null}
        {coupon.description ? <p className="mt-3 text-[13px] text-slate-500">{coupon.description}</p> : null}
        <h3 className="mt-5 text-[12px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Redemption ledger</h3>
        <RedemptionsList code={coupon.code} />
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        {canManage && coupon.active ? (
          <div className="mt-5 flex gap-2.5">
            {confirming ? (
              <>
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setErr(null);
                    const r = await deactivateCoupon(coupon.code);
                    setBusy(false);
                    if (r.status === "success") onDisabled();
                    else setErr(mutationErrorText(r, "Disable"));
                  }}
                >
                  {busy ? "Disabling…" : "Confirm disable"}
                </Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>Keep active</Button>
              </>
            ) : (
              <Button variant="danger" onClick={() => setConfirming(true)}>Disable code…</Button>
            )}
          </div>
        ) : null}
      </aside>
    </div>
  );
}

export function CouponsClient({ canManage }: { canManage: boolean }) {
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

  const fetcher = useMemo(
    () => cursorFetcher("billing/api/billing/admin/coupons", adaptCouponRow),
    [],
  );

  const columns: GridColumn<CouponGridRow>[] = [
    {
      key: "code", label: "Code", sortable: true, cardRole: "title",
      cell: (r) => (
        <div>
          <code className="font-mono text-[12.5px] font-bold text-ink">{r.code}</code>
          {r.campaign ? <div className="text-[11.5px] text-slate-400">{r.campaign}</div> : null}
        </div>
      ),
    },
    { key: "type", label: "Type", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={TYPE_TONE[r.couponType]}>{TYPE_LABEL[r.couponType]}</Badge> },
    { key: "grants", label: "Grants", cell: (r) => <span className="text-slate-600">{grantSummary(r)}</span> },
    {
      key: "redemptions", label: "Redemptions", align: "right", sortable: true,
      cell: (r) => <span className="tabular-nums text-slate-600">{r.redemptions.toLocaleString()}<span className="text-slate-300"> / {r.maxRedemptions?.toLocaleString() ?? "∞"}</span></span>,
    },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(lifecycleOf(r))}>{lifecycleOf(r)}</Badge> },
    { key: "expires", label: "Expires", sortable: true, cell: (r) => <span className="text-slate-400">{fmtDate(r.expiresAt)}</span> },
  ];

  return (
    <>
      {canManage ? (
        <div className="mb-3 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={() => setBulk(true)}>Bulk generate…</Button>
          <Button onClick={() => setCreating(true)}>New coupon…</Button>
        </div>
      ) : null}
      <AdminDataGrid
        heading="Coupon codes"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.code}
        canManage={canManage}
        onRowClick={(r) => setOpen(r)}
        tabs={TABS}
        reloadKey={reload}
        emptyTitle="No coupon codes yet"
        emptyBody="Create a single code or bulk-generate a campaign; codes minted by the pilot wizard also appear here."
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
