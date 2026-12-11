"use client";

import { PilotEvidence } from "./PilotEvidence";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { EntityCell } from "@/components/ui/StatStrip";
import { ProgressBar } from "@/components/ui/charts";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { createPilot } from "@/lib/platform-api";
import { bffGetWithSupportReason } from "@/lib/platform-api/support-reason-read";
import { SUPPORT_REASON_MAX } from "@/lib/platform-api/learner-profile-revisions";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { getPilotFixture } from "@/lib/platform-api/pilot-fixtures";
import type { PilotStatusRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";
import { wireValueLabel } from "@/i18n/wire-value-label";

const statusTone = (s: PilotStatusRow["status"]): "ok" | "warn" | "danger" =>
  s === "active" ? "ok" : s === "expired" ? "warn" : "danger";

const mono = (name: string | null) =>
  (name ?? "Pilot").split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase() || "PL";
const color = (seed: string) => {
  const palette = ["#7C3AED", "#06B6D4", "#10B981", "#F59E0B", "#EC4899", "#6366F1", "#0EA5E9"];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
};
const fmtDate = (iso: string | null) => (iso ? iso.slice(0, 10) : "—");

// The grid keys rows on `id`; the pilot read model keys on tenantId.
type PilotRow = PilotStatusRow & { id: string };

const adaptPilot = (wire: unknown): PilotRow => {
  const r = wire as Record<string, unknown>;
  const tenantId = String(r?.tenantId ?? "");
  const status = String(r?.status ?? "");
  return {
    id: tenantId,
    tenantId,
    districtName: r?.districtName ? String(r.districtName) : null,
    plan: r?.plan ? String(r.plan) : null,
    tier: r?.tier ? String(r.tier) : null,
    seatLimit: r?.seatLimit == null ? null : Number(r.seatLimit),
    seatsUsed: Number(r?.seatsUsed ?? 0),
    seatsRemaining: r?.seatsRemaining == null ? null : Number(r.seatsRemaining),
    parentsOnboarded: Number(r?.parentsOnboarded ?? 0),
    therapistsOnboarded: Number(r?.therapistsOnboarded ?? 0),
    learnersCreated: Number(r?.learnersCreated ?? 0),
    couponCode: r?.couponCode ? String(r.couponCode) : null,
    redemptions: Number(r?.redemptions ?? 0),
    expiresAt: r?.expiresAt ? String(r.expiresAt) : null,
    status: (status === "expired" || status === "none" ? status : "active") as PilotStatusRow["status"],
  };
};

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

type OrgType = "district" | "nonprofit" | "foundation";

interface PilotInput {
  districtName: string;
  adminName: string;
  adminEmail: string;
  seatLimit?: number;
  durationDays?: number;
  orgType: OrgType;
}

function NewPilotDialog({
  onCancel,
  onProvision,
}: {
  onCancel: () => void;
  /**
   * Mutation callback the dialog drives. Receives an `attempt` closure that
   * (a) calls createPilot and (b) mutates dialog state for success / errors
   * before returning the Result, then runs it through the step-up wrapper so
   * the StepUpDialog can interpose if needed. The dialog stays open until the
   * attempt closure decides what to do — errors anchor to the offending
   * input, success closes the dialog via `onSuccess`.
   */
  onProvision: (input: PilotInput, hooks: {
    onSuccess: () => void;
    onFieldError: (field: "adminEmail", message: string) => void;
    onBannerError: (message: string) => void;
  }) => Promise<void>;
}) {
  const t = useTranslations("platformB.pilots");
  const [orgType, setOrgType] = useState<OrgType>("district");
  const [districtName, setDistrictName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [seatLimit, setSeatLimit] = useState("");
  const [durationDays, setDurationDays] = useState("180");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ adminEmail?: string }>({});
  const digits = (v: string) => v.replace(/[^0-9]/g, "");

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label={t("newPilot")} className="w-[min(480px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">{t("newOrganizationPilot")}</h2>
        <p className="mt-1.5 text-sm text-slate-500">
          {t("provisioningDescription")}</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          {t("organizationType")}<select value={orgType} onChange={(e) => setOrgType(e.target.value as OrgType)} className={FIELD}>
            <option value="district">{t("districtSchoolPilot")}</option>
            <option value="nonprofit">{t("nonprofit")}</option>
            <option value="foundation">{t("foundation")}</option>
          </select>
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          {t("districtOrganizationName")}<input autoFocus value={districtName} onChange={(e) => setDistrictName(e.target.value)} placeholder="Riverside USD" className={FIELD} />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          {t("firstAdminName")}<input value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Jane Okafor" className={FIELD} />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          {t("firstAdminEmail")}<input
            value={adminEmail}
            onChange={(e) => {
              setAdminEmail(e.target.value);
              if (fieldErr.adminEmail) setFieldErr((f) => ({ ...f, adminEmail: undefined }));
            }}
            placeholder="admin@district.org"
            aria-invalid={fieldErr.adminEmail ? true : undefined}
            aria-describedby={fieldErr.adminEmail ? "new-pilot-adminEmail-err" : undefined}
            className={`${FIELD} ${fieldErr.adminEmail ? "border-internal focus:border-internal focus:ring-internal/20" : ""}`}
          />
          {fieldErr.adminEmail ? (
            <p id="new-pilot-adminEmail-err" role="alert" className="mt-1.5 text-xs font-semibold text-internal">
              {fieldErr.adminEmail}
            </p>
          ) : null}
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            {t("seatLimit")}<input value={seatLimit} onChange={(e) => setSeatLimit(digits(e.target.value))} inputMode="numeric" placeholder="250" className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            {t("durationDays")}<input value={durationDays} onChange={(e) => setDurationDays(digits(e.target.value))} inputMode="numeric" placeholder="180" className={FIELD} />
          </label>
        </div>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (districtName.trim().length < 2) return setErr(t("enterADistrictOrganizationName"));
              if (adminName.trim().length < 2) return setErr(t("enterTheFirstAdminSName"));
              if (!/.+@.+\..+/.test(adminEmail)) {
                setFieldErr({ adminEmail: t("enterAValidAdminEmail") });
                return;
              }
              setBusy(true);
              setErr(null);
              setFieldErr({});
              try {
                await onProvision(
                  {
                    orgType,
                    districtName: districtName.trim(),
                    adminName: adminName.trim(),
                    adminEmail: adminEmail.trim(),
                    seatLimit: seatLimit ? Number(seatLimit) : undefined,
                    durationDays: durationDays ? Number(durationDays) : undefined,
                  },
                  {
                    onSuccess: () => { /* parent closes the dialog */ },
                    onFieldError: (field, message) => setFieldErr({ [field]: message }),
                    onBannerError: (message) => setErr(message),
                  },
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? t("provisioning") : t("create")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PilotDrawer({ pilot, onClose, evidence, reason }: { evidence: boolean; reason: string | null; pilot: PilotStatusRow; onClose: () => void }) {
  const t = useTranslations("platformB.pilots");
  const common = useTranslations("platformB.common");
  const Stat = ({ label, value }: { label: string; value: string | number }) => (
    <div className="rounded-xl border border-plane-100 bg-plane-50 px-3.5 py-2.5">
      <div className="text-xs font-extrabold text-slate-500">{label}</div>
      <div className="mt-0.5 font-heading text-lg font-semibold text-ink">{typeof value === "number" ? value.toLocaleString() : value}</div>
    </div>
  );
  return (
    <div className="fixed inset-0 z-[100] flex justify-end bg-slate-900/40 backdrop-blur-sm" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="pilot-drawer-title"
        className="h-full w-[min(440px,100%)] overflow-y-auto bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogTrap onClose={onClose} />
        <h2 id="pilot-drawer-title" className="sr-only">{pilot.districtName ?? t("pilot")}</h2>
        <div className="flex items-start justify-between">
          <EntityCell name={pilot.districtName ?? t("pilot")} mono={mono(pilot.districtName)} color={color(pilot.tenantId)} sub={<code className="text-xs">{pilot.tenantId}</code>} />
          <div className="flex items-center gap-2">
            <Badge tone={statusTone(pilot.status)}>{wireValueLabel(pilot.status, (key) => common(key as never))}</Badge>
            <button
              type="button"
              aria-label={t("closePilotDetails")}
              onClick={onClose}
              className="rounded-lg border border-plane-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-plane-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
            >
              {t("close")}</button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Stat label={t("plan")} value={pilot.plan ?? "—"} />
          <Stat label={t("tier")} value={pilot.tier ?? "—"} />
          <Stat label={t("learnersCreated")} value={pilot.learnersCreated} />
          <Stat label={t("seatsRemaining")} value={pilot.seatsRemaining ?? "∞"} />
          <Stat label={t("parentsOnboarded")} value={pilot.parentsOnboarded} />
          <Stat label={t("therapists")} value={pilot.therapistsOnboarded} />
        </div>
        <div className="mt-4">
          <ProgressBar
            value={pilot.seatsUsed}
            max={pilot.seatLimit ?? Math.max(pilot.seatsUsed, 1)}
            label={t("seatUtilization")}
            tone="#7C3AED"
            caption={t("seatUsage", { used: pilot.seatsUsed.toLocaleString(), capacity: pilot.seatLimit?.toLocaleString() ?? "∞" })}
          />
        </div>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">{t("coupon")}</dt><dd className="font-mono text-xs text-ink">{pilot.couponCode ?? "—"}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">{t("redemptions")}</dt><dd className="font-bold text-ink">{pilot.redemptions}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">{t("expires")}</dt><dd className="text-ink">{fmtDate(pilot.expiresAt)}</dd></div>
        </dl>
        {evidence && <PilotEvidence key={pilot.tenantId} tenantId={pilot.tenantId} reason={reason} />}
        <div className="mt-5 flex gap-2.5">
          <a href={`/platform/tenants?q=${encodeURIComponent(pilot.districtName ?? pilot.tenantId)}`} className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-4 text-sm font-bold text-ink">{t("openTenant")}</a>
          <a href="/platform/seats" className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-4 text-sm font-bold text-ink">{t("seatEnforcement")}</a>
        </div>
      </aside>
    </div>
  );
}

/**
 * X27: the operator's need-to-know reason for one tenant's billing read,
 * asked only after billing-svc answered 403 admin_requires_reason. Nothing
 * is pre-filled and nothing is sent until the operator types a reason.
 */
function SupportReasonDialog({ onSubmit, onCancel }: { onSubmit: (reason: string) => void; onCancel: () => void }) {
  const t = useTranslations("platformB.pilots");
  const [draft, setDraft] = useState("");
  const trimmed = draft.trim();
  return (
    <div className="fixed inset-0 z-[100] flex justify-end bg-slate-900/40 backdrop-blur-sm" onClick={onCancel}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="pilot-reason-title"
        className="h-full w-[min(440px,100%)] overflow-y-auto bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogTrap onClose={onCancel} />
        <h2 id="pilot-reason-title" className="font-heading text-lg font-semibold text-ink">{t("supportReasonTitle")}</h2>
        <form
          className="mt-3 flex flex-col gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (trimmed.length >= 3) onSubmit(trimmed);
          }}
        >
          <p id="pilot-reason-intro" className="text-xs leading-snug text-slate-500">{t("supportReasonIntro")}</p>
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">{t("supportReasonLabel")}</span>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={2}
              maxLength={SUPPORT_REASON_MAX}
              required
              aria-describedby="pilot-reason-intro"
              placeholder={t("supportReasonPlaceholder")}
              className={FIELD}
            />
          </label>
          <div className="flex gap-2.5">
            <Button type="submit" disabled={trimmed.length < 3}>{t("supportReasonSubmit")}</Button>
            <Button type="button" variant="secondary" onClick={onCancel}>{t("cancel")}</Button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function PilotsClient({ canManage, operator, evidence = false }: { evidence?: boolean; canManage: boolean; operator: Operator }) {
  const t = useTranslations("platformB.pilots");
  const common = useTranslations("platformB.common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [creating, setCreating] = useState(false);
  // The drawer holds the clicked row itself — the grid owns the page of rows.
  const [open, setOpen] = useState<PilotRow | null>(null);
  const openRef = useRef(open);
  const [pilotUnavailable, setPilotUnavailable] = useState(false);
  // X27: the pilot whose detail read billing-svc refused for want of a
  // reason, and the reason the operator then typed for it.
  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const [supportReason, setSupportReason] = useState<{ tenantId: string; reason: string } | null>(null);
  // Bumped after a successful provision so the grid re-fetches its page;
  // router.refresh() re-reads the server-rendered stat strip.
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);
  useEffect(() => { openRef.current = open; }, [open]);

  const fetcher = useMemo(() => cursorFetcher("billing/api/billing/admin/pilots", adaptPilot), []);
  const pilotParam = searchParams.get("pilot");
  const currentQuery = searchParams.toString();
  const updatePilotParam = useCallback((pilotId: string | null) => {
    const params = new URLSearchParams(currentQuery);
    if (pilotId) params.set("pilot", pilotId);
    else params.delete("pilot");
    const query = params.toString();
    router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
  }, [currentQuery, pathname, router]);

  useEffect(() => {
    if (!pilotParam) {
      setOpen(null);
      setReasonFor(null);
      return;
    }
    if (openRef.current?.tenantId === pilotParam) return;
    let cancelled = false;
    setOpen(null);
    const reason = supportReason?.tenantId === pilotParam ? supportReason.reason : null;
    void bffGetWithSupportReason<PilotRow | null>(
      `billing/api/billing/admin/pilots/${encodeURIComponent(pilotParam)}`,
      reason,
      () => {
        const fixture = getPilotFixture(pilotParam);
        return fixture ? adaptPilot(fixture) : null;
      },
      (json) => {
        const pilot = (json as { pilot?: unknown } | null)?.pilot;
        return pilot == null ? null : adaptPilot(pilot);
      },
    ).then((result) => {
      if (cancelled) return;
      if (result.status === "reason_required") {
        setReasonFor(pilotParam);
        return;
      }
      setReasonFor(null);
      const pilot = result.status === "success" ? result.data : null;
      if (pilot?.tenantId === pilotParam) {
        setOpen(pilot);
        setPilotUnavailable(false);
        return;
      }
      setOpen(null);
      setPilotUnavailable(true);
      updatePilotParam(null);
      });
    return () => { cancelled = true; };
  }, [pilotParam, supportReason, updatePilotParam]);

  const columns: GridColumn<PilotRow>[] = [
    { key: "name", label: t("pilot"), sortable: true, cardRole: "title", cell: (r) => <EntityCell name={r.districtName ?? t("pilot")} mono={mono(r.districtName)} color={color(r.tenantId)} sub={r.plan ?? undefined} /> },
    {
      key: "seats", label: t("seats"), align: "right", sortable: true,
      cell: (r) => <span className="tabular-nums text-slate-600">{r.seatsUsed.toLocaleString()}<span className="text-slate-500"> / {r.seatLimit?.toLocaleString() ?? "∞"}</span></span>,
    },
    { key: "learners", label: t("learners"), align: "right", sortable: true, cell: (r) => <span className="tabular-nums font-semibold text-ink">{r.learnersCreated.toLocaleString()}</span> },
    { key: "status", label: t("status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{wireValueLabel(r.status, (key) => common(key as never))}</Badge> },
    { key: "expires", label: t("expires"), sortable: true, cell: (r) => <span className="text-slate-500">{fmtDate(r.expiresAt)}</span> },
  ];

  return (
    <>
      {canManage ? (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setCreating(true)}>{t("newPilotAction")}</Button>
        </div>
      ) : null}
      {pilotUnavailable ? (
        <p role="status" className="mb-3 rounded-xl border border-plane-100 bg-plane-50 px-3 py-2 text-xs text-slate-600">
          {t("pilotUnavailable")}</p>
      ) : null}
      <AdminDataGrid
        sourceId={SOURCE_IDS.pilots}
        heading={t("pilots")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.districtName ?? t("pilot")}
        canManage={canManage}
        onRowClick={(r) => {
          setPilotUnavailable(false);
          updatePilotParam(r.tenantId);
        }}
        // Tab keys mirror the old tab labels so ?tab= deep links keep working.
        tabs={[
          { key: "Active", label: t("active") },
          { key: "Expired", label: t("expired") },
        ]}
        reloadKey={reload}
        emptyTitle={t("noPilotsYet")}
        emptyBody={t("emptyPilotsDescription")}
      />
      {open ? <PilotDrawer evidence={evidence} reason={supportReason?.tenantId === open.tenantId ? supportReason.reason : null} pilot={open} onClose={() => { setOpen(null); setSupportReason(null); updatePilotParam(null); }} /> : null}
      {!open && reasonFor && reasonFor === pilotParam ? (
        <SupportReasonDialog
          onSubmit={(reason) => setSupportReason({ tenantId: reasonFor, reason })}
          onCancel={() => { setReasonFor(null); setSupportReason(null); updatePilotParam(null); }}
        />
      ) : null}
      {creating ? (
        <NewPilotDialog
          onCancel={() => setCreating(false)}
          onProvision={async (input, hooks) => {
            // Keep the dialog open until we know the outcome — the attempt
            // closure (a) mutates dialog state for field-level / banner errors
            // and (b) closes the dialog on success. Wrapped in `run` so a
            // step-up requirement transparently opens the StepUpDialog and
            // retries when the operator elevates.
            const attempt = async (stepUpToken?: string) => {
              const r = await createPilot(input, stepUpToken);
              if (r.status === "success") {
                hooks.onSuccess();
                setCreating(false);
                setReload((n) => n + 1);
                router.refresh();
              } else if (r.status === "error" && r.error !== "step_up_required") {
                if (r.field === "adminEmail") hooks.onFieldError("adminEmail", r.error);
                else hooks.onBannerError(
                  r.error === "NETWORK" ? t("networkErrorPleaseRetry") : t("provisionFailure", { error: r.error }),
                );
              }
              return r;
            };
            await run("pilot.create", t("provisionAction", { name: input.districtName }), attempt);
          }}
        />
      ) : null}
      {node}
    </>
  );
}
