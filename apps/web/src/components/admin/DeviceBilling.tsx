"use client";

/**
 * Device fleet + international billing (S6) — builds DeviceBilling.dc.html on the real backend.
 * Devices tab: KPIs, fleet table, staged OTA rings, remote lock/locate/wipe (wipe is confirm-gated +
 * audited), Jamf/AirWatch bridges. Billing tab: country→gateway checkout (Stripe/Razorpay/M-Pesa).
 * Admin-gated (device:manage / billing:manage). Strings i18n; reduced-motion safe.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, Lock, MapPin, Trash2, ShieldCheck, AlertTriangle } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { DeviceFleet, DeviceRowView, CheckoutOption } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const STATUS_CHIP: Record<DeviceRowView["statusKind"], string> = {
  compliant: "bg-emerald-50 text-emerald-700", offline: "bg-amber-50 text-amber-700",
  drift: "bg-orange-50 text-orange-700", locked: "bg-slate-100 text-slate-600", wiped: "bg-red-50 text-red-700",
};

export function DeviceBilling({ backHref = "/admin" }: { backHref?: string }) {
  const t = useTranslations("admin.deviceBilling");
  const [tab, setTab] = React.useState<"devices" | "billing">("devices");
  return (
    <div className="-mx-5 -my-7 min-h-screen bg-surface sm:-mx-6 sm:-my-8">
      <header className="border-b border-default bg-card">
        <div className="mx-auto max-w-[1300px] px-7 py-4">
          <Link href={backHref} className="mb-2.5 inline-flex items-center gap-1.5 rounded text-[13px] font-extrabold text-muted-faint hover:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><ChevronLeft className="size-4" aria-hidden /> {t("back")}</Link>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1><p className="mt-0.5 text-[13.5px] text-muted-faint">{t("subtitle")}</p></div>
            <div role="tablist" className="flex gap-1">
              {(["devices", "billing"] as const).map((m) => (
                <button key={m} role="tab" aria-selected={tab === m} type="button" onClick={() => setTab(m)}
                  className={cn("rounded-[10px] px-3.5 py-2 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", tab === m ? "bg-primary text-white" : "text-muted hover:bg-primary/5")}>{t(`tab.${m}` as "tab.devices")}</button>
              ))}
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1300px] px-7 pb-16 pt-6">
        {tab === "devices" ? <DevicesTab /> : <BillingTab />}
      </main>
    </div>
  );
}

function DevicesTab() {
  const t = useTranslations("admin.deviceBilling");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const r = useResult<DeviceFleet>(() => api.getDeviceFleet(), []);
  const [selected, setSelected] = React.useState<DeviceRowView | null>(null);
  const [confirmWipe, setConfirmWipe] = React.useState(false);

  async function act(action: "lock" | "locate" | "wipe") {
    if (!selected) return;
    const res = await api.deviceRemoteAction(selected.id, action);
    if (res.status === "success") { toast(t(`toast.${action}` as "toast.lock"), { tone: action === "wipe" ? "error" : "success" }); r.reload(); setSelected(null); setConfirmWipe(false); }
    else toast(tc("states.errorTitle"), { tone: "error" });
  }

  if (r.status === "loading") return <Loading label={tc("states.loading")} />;
  if (r.status === "error" || !r.data) return <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />;
  const f = r.data;

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {f.kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border border-default bg-card p-4">
            <div className="text-xs font-extrabold text-muted-faint">{k.label}</div>
            <div className="mt-0.5 font-heading text-2xl font-bold" style={{ color: k.color }}>{k.value}</div>
            <div className={cn("text-[11px] font-bold", k.noteUp ? "text-emerald-600" : "text-muted-faint")}>{k.note}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="overflow-hidden rounded-2xl border border-default bg-card px-5 shadow-sm">
          <div className="grid grid-cols-[1.4fr_1fr_1fr_0.9fr] gap-3 border-b border-default py-3 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            <span>{t("devices.colDevice")}</span><span>{t("devices.colAssigned")}</span><span>{t("devices.colStatus")}</span><span>{t("devices.colAction")}</span>
          </div>
          {f.devices.map((d) => (
            <div key={d.id} className={cn("grid grid-cols-[1.4fr_1fr_1fr_0.9fr] items-center gap-3 border-b border-default/60 py-3 text-[13px] last:border-0", selected?.id === d.id && "bg-primary/5")}>
              <span className="flex items-center gap-2.5"><span className="grid size-[30px] shrink-0 place-items-center rounded-lg bg-primary/10" aria-hidden>📱</span><span><span className="block font-bold text-ink">{d.name}</span><span className="block font-mono text-[10.5px] text-muted-faint">{d.serial}</span></span></span>
              <span className="text-muted">{d.assignedTo}</span>
              <span><span className={cn("rounded-pill px-2.5 py-0.5 text-[10.5px] font-extrabold", STATUS_CHIP[d.statusKind])}>{d.status}</span></span>
              <button type="button" onClick={() => { setSelected(d); setConfirmWipe(false); }} className="justify-self-start rounded-[9px] border border-default bg-surface px-3 py-1.5 text-xs font-extrabold text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("devices.manage")}</button>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-3.5">
          <div className="rounded-2xl border border-default bg-card p-[18px]">
            <div className="font-heading text-sm font-bold text-ink">{t("ota.title")}</div>
            <p className="mb-3 mt-0.5 text-xs text-muted-faint">{t("ota.rollbackNote")}</p>
            {f.rings.map((ring) => (
              <div key={ring.name} className="mb-2.5 flex items-center gap-2.5">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: ring.tint }} aria-hidden />
                <div className="flex-1">
                  <div className="text-[12.5px] font-extrabold text-ink">{ring.name}</div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-pill bg-surface"><div className="h-full rounded-pill" style={{ width: `${ring.pct}%`, background: ring.tint }} /></div>
                </div>
                <span className="text-[11px] font-bold text-muted">{ring.pct}%</span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-slate-900 p-[18px] text-white">
            <div className="font-heading text-sm font-bold">{t("remote.title")}</div>
            <p className="mb-3 mt-1 text-xs leading-relaxed text-white/60">{selected ? t("remote.selected", { name: selected.name }) : t("remote.selectFirst")}</p>
            {confirmWipe ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] font-bold text-red-300">{t("remote.wipeConfirm")}</span>
                <button type="button" onClick={() => act("wipe")} className="rounded-[10px] bg-red-500/90 px-3.5 py-2 text-[12.5px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900">{t("remote.wipeYes")}</button>
                <button type="button" onClick={() => setConfirmWipe(false)} className="px-2.5 py-2 text-[12.5px] font-extrabold text-white/70">{t("remote.cancel")}</button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!selected} onClick={() => act("lock")} className="inline-flex items-center gap-1.5 rounded-[10px] bg-white/12 px-3.5 py-2 text-[12.5px] font-extrabold text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"><Lock className="size-3.5" aria-hidden /> {t("remote.lock")}</button>
                <button type="button" disabled={!selected} onClick={() => act("locate")} className="inline-flex items-center gap-1.5 rounded-[10px] bg-white/12 px-3.5 py-2 text-[12.5px] font-extrabold text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"><MapPin className="size-3.5" aria-hidden /> {t("remote.locate")}</button>
                <button type="button" disabled={!selected} onClick={() => setConfirmWipe(true)} className="inline-flex items-center gap-1.5 rounded-[10px] border border-red-400/40 bg-red-500/20 px-3.5 py-2 text-[12.5px] font-extrabold text-red-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"><Trash2 className="size-3.5" aria-hidden /> {t("remote.wipe")}</button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-default bg-card p-4">
            <div className="mb-2 text-xs font-extrabold text-muted-faint">{t("bridges.title")}</div>
            <div className="flex flex-col gap-2">
              {f.bridges.map((b) => (
                <div key={b.name} className="flex items-center justify-between text-[13px]"><span className="font-bold text-ink">{b.name}</span><span className="rounded-pill bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-700">{b.status}</span></div>
              ))}
              {f.driftCount > 0 && <div className="mt-1 inline-flex items-center gap-1.5 text-[11.5px] font-bold text-amber-700"><AlertTriangle className="size-3" aria-hidden /> {t("bridges.drift", { count: f.driftCount })}</div>}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function BillingTab() {
  const t = useTranslations("admin.deviceBilling");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [country, setCountry] = React.useState("us");
  const r = useResult<CheckoutOption>(() => api.getCheckout(country), [country]);

  async function pay() {
    const res = await api.createCheckout(country);
    if (res.status === "success" && res.data) {
      if (res.data.redirectUrl) {
        window.location.assign(res.data.redirectUrl);
        return;
      }
      toast(t("toast.checkout", { gateway: res.data.gateway }), { tone: "success" });
    } else {
      toast(tc("states.errorTitle"), { tone: "error" });
    }
  }

  if (r.status === "loading" && !r.data) return <Loading label={tc("states.loading")} />;
  if ((r.status === "error" && !r.data) || !r.data) return <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />;
  const c = r.data;

  return (
    <div className="mx-auto max-w-[560px]">
      <div className="rounded-[20px] border border-default bg-card p-7 shadow-sm">
        <div className="font-heading text-lg font-bold text-ink">{t("billing.title")}</div>
        <p className="mb-4 mt-0.5 text-[13px] text-muted-faint">{t("billing.sub")}</p>
        <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("billing.country")}</div>
        <div className="mb-5 grid grid-cols-3 gap-2.5">
          {c.countries.map((cn2) => (
            <button key={cn2.code} type="button" aria-pressed={country === cn2.code} onClick={() => setCountry(cn2.code)}
              className={cn("flex flex-col items-center gap-1.5 rounded-[12px] border-[1.5px] p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", country === cn2.code ? "border-primary bg-primary/5" : "border-default bg-card")}>
              <span className="text-xl" aria-hidden>{cn2.flag}</span><span className="text-[13px] font-extrabold text-ink">{cn2.name}</span>
            </button>
          ))}
        </div>
        <div className="mb-4 rounded-[14px] border border-default bg-surface p-4">
          <div className="mb-2.5 flex items-center justify-between"><span className="text-sm font-extrabold text-ink">Family Plan</span><span className="font-heading text-xl font-bold text-primary">{c.price}</span></div>
          <div className="flex items-center gap-2.5 rounded-[11px] border border-default bg-card px-3 py-2.5">
            <span className="grid size-[34px] shrink-0 place-items-center rounded-lg text-[11px] font-extrabold text-white" style={{ background: c.gateway.bg }}>{c.gateway.mark}</span>
            <div className="flex-1"><div className="text-[13px] font-extrabold text-ink">{c.gateway.name}</div><div className="text-[11.5px] text-muted-faint">{c.gateway.detail}</div></div>
            <span className="rounded-pill bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-700">Secure</span>
          </div>
        </div>
        <button type="button" onClick={pay} className="w-full rounded-[14px] bg-gradient-primary py-3.5 font-heading text-base font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{c.payLabel}</button>
        <div className="mt-3.5 flex items-center justify-center gap-1.5 text-[11.5px] text-muted-faint"><ShieldCheck className="size-3.5" aria-hidden /> {c.trust}</div>
      </div>
    </div>
  );
}
