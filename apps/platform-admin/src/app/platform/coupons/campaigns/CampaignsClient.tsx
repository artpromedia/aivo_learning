"use client";

import { useCallback, useEffect, useState } from "react";
import { createTranslator, useLocale, useTranslations } from "next-intl";
import english from "../../../../../messages/en.json";
import { SnapshotGrid } from "@/components/platform-admin-a/SnapshotGrid";
import { useSectionSource } from "@/components/ui/SectionState";
import { BILLING_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { parseMutationReceipt } from "@/lib/platform-api/mutation-receipt";
import type { Result } from "@/lib/platform-api/types";
import { Badge, Button, Card } from "@/components/primitives";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig, type ConfirmOutcome } from "@/components/ui/ConfirmDialog";
import { MutationReceiptPanel } from "@/components/ui/OperationReceipt";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import {
  CAMPAIGN_CHANNELS,
  createCampaignDraft,
  isRouteUnavailable,
  listCampaigns,
  listCampaignTemplates,
  publishCampaign,
  retryCampaignSync,
  revokeCampaign,
  type Campaign,
  type CampaignChannel,
  type CampaignDraftInput,
  type CampaignStatus,
  type CampaignTemplate,
} from "@/lib/platform-api/commercial/campaigns";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

const STATUS_TONE: Record<CampaignStatus, "ok" | "info" | "neutral" | "warn" | "danger"> = {
  draft: "neutral",
  scheduled: "info",
  active: "ok",
  ended: "warn",
  revoked: "danger",
};
type Translate = (key: string, values?: Record<string, string | number>) => string;
const fallback = createTranslator({ locale: "en", messages: english.paA.campaigns });
const defaultT: Translate = (key, values) => fallback(key as never, values);
const CAMPAIGN_SOURCE = BILLING_SOURCE_IDS.campaigns;
function errorText(result: Result<unknown>, t: Translate) {
  const code = result.status === "error" ? result.code ?? result.error : "";
  const keys: Record<string, string> = {
    NETWORK: "networkError",
    SESSION_EXPIRED: "sessionExpired",
    HTTP_401: "sessionExpired",
    HTTP_403: "forbidden",
    VERSION_CONFLICT: "versionConflict",
    HTTP_409: "versionConflict",
    APPROVAL_REQUIRED: "approvalRequired",
    step_up_required: "stepUpRequired",
  };
  return t(keys[code] ?? "mutationFailed");
}

export function formatMinor(minor: number, currency: string, locale?: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}

export function offerSummary(c: Pick<Campaign, "offer" | "duration">, t: Translate = defaultT, locale?: string): string {
  const off = c.offer.kind === "percent_off" ? t("percentOffer", { amount: c.offer.percentOff }) : t("amountOff", { amount: formatMinor(c.offer.amountOffMinor, c.offer.currency, locale) });
  const duration = c.duration.kind === "once" ? t("firstChargeOffer") : c.duration.kind === "forever" ? t("everyRenewalOffer") : t("monthsCount", { months: c.duration.months ?? "?" });
  return off + " · " + duration;
}

type Load =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "ready"; campaigns: Campaign[] };

export function CampaignsClient({
  canManage,
  canDraft,
  canPublish,
  operator,
}: {
  canManage?: boolean;
  canDraft?: boolean;
  canPublish?: boolean;
  operator?: Operator;
}) {
  const tc = useTranslations("confirmDialog");
  const t = useTranslations("paA.campaigns");
  const locale = useLocale();
  const effectiveDraft = canDraft ?? Boolean(canManage);
  const effectivePublish = canPublish ?? Boolean(canManage);
  const stepUp = useStepUp(operator ?? { name: "Operator", email: "operator@aivo.local", initials: "OP" });
  const [selected, setSelected] = useState<string | null>(null);
  const [readAt, setReadAt] = useState("");
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [templates, setTemplates] = useState<CampaignTemplate[]>([]);
  const [creating, setCreating] = useState<CampaignTemplate | "blank" | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [mutationReceipt, setMutationReceipt] = useState<{ value: ReturnType<typeof parseMutationReceipt> } | null>(null);

  const refresh = useCallback(async () => {
    const r = await listCampaigns();
    setReadAt(new Date().toISOString());
    if (r.status === "success") setLoad({ kind: "ready", campaigns: r.data });
    else if (r.status === "empty") setLoad({ kind: "ready", campaigns: [] });
    else if (isRouteUnavailable(r)) setLoad({ kind: "unavailable" });
    else setLoad({ kind: "error", message: errorText(r, t) });
  }, [t]);

  useEffect(() => {
    void refresh();
    void listCampaignTemplates().then((r) => setTemplates(r.status === "success" ? r.data : []));
  }, [refresh]);

  function captureReceipt(payload: unknown) {
    const raw = payload && typeof payload === "object" ? (payload as Record<string, unknown>).receipt : null;
    if (raw) {
      setMutationReceipt({ value: parseMutationReceipt(raw) });
    }
  }

  async function act(c: Campaign, verb: "Publish" | "Revoke" | "Retry sync", reason?: string): Promise<ConfirmOutcome> {
    const idempotencyKey = crypto.randomUUID();
    if (verb === "Retry sync") {
      const r = await retryCampaignSync(c.id, idempotencyKey);
      if (r.status === "success") captureReceipt(r.data);
      setNotice(
        r.status !== "success"
          ? { tone: "danger", text: errorText(r, t) }
          : { tone: "ok", text: t("actionRequested", { action: t("retryProviderSync"), name: c.name }) },
      );
      await refresh();
      return outcomeFromResult(r, tc("failedFallback"), (requestId) => tc("supportReference", { requestId }));
    }

    const operation = verb === "Publish" ? "price_campaigns.publish" : "price_campaigns.revoke";
    const actionLabel = verb === "Publish" ? t("publishTitle", { name: c.name }) : t("revokeTitle", { name: c.name });
    let lastResult: Result<unknown> | null = null;

    const outcome = await stepUp.run(operation, actionLabel, async (stepUpToken) => {
      const r =
        verb === "Publish"
          ? await publishCampaign(c.id, c.version, stepUpToken, idempotencyKey)
          : await revokeCampaign(c.id, c.version, stepUpToken, idempotencyKey, reason);
      lastResult = r;
      if (r.status === "success") {
        captureReceipt(r.data);
      }
      return r;
    });

    if (outcome.status === "succeeded") {
      setNotice({
        tone: "ok",
        text: t("actionRequested", { action: t(verb === "Publish" ? "publish" : "revoke"), name: c.name }),
      });
      await refresh();
    } else if (outcome.status === "failed") {
      setNotice({
        tone: "danger",
        text: lastResult ? errorText(lastResult, t) : outcome.message,
      });
      await refresh();
    }

    return outcome;
  }

  useSectionSource(CAMPAIGN_SOURCE, { kind: "list", status: load.kind === "loading" ? "loading" : load.kind === "ready" ? "ready" : "failed", freshness: load.kind === "ready" ? "live" : "unavailable" }, refresh);

  if (load.kind === "loading") {
    return <p role="status" className="text-sm text-slate-500">{t("loadingCampaigns")}</p>;
  }
  if (load.kind === "unavailable") {
    return (
      <Card className="border-sky-200 bg-sky-50 p-6">
        <div data-testid="campaigns-unavailable" data-state-id="data.unavailable" role="status">
        <h2 className="text-base font-semibold text-ink">{t("priceCampaignsArenTAvailableYet")}</h2>
        <p className="mt-1 text-sm text-slate-600">{t("billingHasnTEnabledTheCampaignService")}</p>
        <Button variant="secondary" className="mt-3" onClick={() => void refresh()}>{t("retry")}</Button>
        </div>
      </Card>
    );
  }
  if (load.kind === "error") {
    return (
      <Card className="p-6">
        <p role="alert" className="text-sm text-red-700">{load.message}</p>
        <Button variant="secondary" className="mt-3" onClick={() => void refresh()}>{t("retry")}</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {notice ? (
        <p role={notice.tone === "danger" ? "alert" : "status"} className={notice.tone === "danger" ? "text-sm text-red-700" : "text-sm text-emerald-700"}>
          {notice.text}
        </p>
      ) : null}

      {mutationReceipt ? <MutationReceiptPanel receipt={mutationReceipt.value} /> : null}

      {effectiveDraft && !effectivePublish ? (
        <div
          data-testid="campaigns-finance-handoff"
          className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-semibold text-sky-900"
        >
          {t.has("financeHandoffNote")
            ? t("financeHandoffNote")
            : "Draft authority only: saved campaigns remain in draft until a Finance Operations or Platform Super Admin operator reviews and publishes them with step-up verification."}
        </div>
      ) : null}

      {effectiveDraft ? (
        <section aria-labelledby="campaign-templates" className="space-y-2">
          <h2 id="campaign-templates" className="text-sm font-semibold text-ink">{t("startADraft")}</h2>
          <div className="flex flex-wrap gap-2">
            {templates.map((template) => (
              <Button key={template.key} variant="secondary" onClick={() => setCreating(template)} aria-label={t("startTemplate", { name: template.name })}>
                {template.name}
              </Button>
            ))}
            <Button variant="ghost" onClick={() => setCreating("blank")}>{t("blankCampaign")}</Button>
          </div>
          <p className="text-xs text-slate-500">{t("templatesPrefillANameOnlyYouChoose")}</p>
        </section>
      ) : null}

      {creating ? (
        <CampaignDraftForm
          template={creating === "blank" ? null : creating}
          onCancel={() => setCreating(null)}
          onSaved={async (msg, receiptPayload) => {
            setCreating(null);
            setNotice({ tone: "ok", text: msg });
            if (receiptPayload) captureReceipt(receiptPayload);
            await refresh();
          }}
        />
      ) : null}

      <SnapshotGrid sourceId={CAMPAIGN_SOURCE} heading={t("priceCampaigns")} rows={load.campaigns} asOf={readAt} emptyTitle={t("noPriceCampaignsYet")} emptyBody={t("templatesPrefillANameOnlyYouChoose")} onRowClick={(row) => setSelected(row.id)} columns={[
        { key: "name", label: t("name"), cardRole: "title", cell: (c) => <div><strong>{c.name}</strong><p className="text-xs text-slate-600">{offerSummary(c, t, locale)}</p></div> },
        { key: "status", label: t("status"), cardRole: "badge", cell: (c) => <Badge tone={STATUS_TONE[c.status]}>{t("statuses." + c.status)}</Badge> },
        { key: "window", label: t("window"), cell: (c) => <span>{c.window.startsAt.slice(0, 10)} → {c.window.endsAt.slice(0, 10)} · {c.window.timezone}</span> },
        { key: "channels", label: t("checkoutChannels"), cell: (c) => c.eligibility.channels.map((channel) => t("channels." + channel)).join(", ") || t("none") },
        { key: "reserved", label: t("reservedAtCheckout"), align: "right", cell: (c) => c.usage.reserved },
        { key: "confirmed", label: t("confirmedPaid"), align: "right", cell: (c) => c.usage.confirmed },
      ]} />
      <p className="text-xs text-slate-600">{t("selectCampaign")}</p>
        <ul className="space-y-3" aria-label={t("priceCampaigns")}>
          {load.campaigns.filter((c) => c.id === selected).map((c) => (
            <li key={c.id}>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-ink">{c.name}</h3>
                    <p className="text-sm text-slate-600">{offerSummary(c, t, locale)}</p>
                    <p className="text-xs text-slate-500">
                      {c.window.startsAt.slice(0, 16).replace("T", " ")} → {c.window.endsAt.slice(0, 16).replace("T", " ")} ({c.window.timezone}) · {t("version")} {c.version}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS_TONE[c.status]}>{t("statuses." + c.status)}</Badge>
                    <Badge tone={c.providerSync.state === "failed" ? "danger" : c.providerSync.state === "pending" ? "warn" : "neutral"}>
                      {t("sync." + c.providerSync.state)}
                    </Badge>
                  </div>
                </div>
                {c.providerSync.state === "failed" && c.providerSync.error ? (
                  <p className="mt-2 text-xs text-red-700">{c.providerSync.error}</p>
                ) : null}
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <Metric label={t("reservedAtCheckout")} value={c.usage.reserved} />
                  <Metric label={t("confirmedPaid")} value={c.usage.confirmed} />
                  <Metric label={t("released")} value={c.usage.released} />
                  <Metric label={t("expiredHolds")} value={c.usage.expired} />
                </dl>
                <p className="mt-3 text-xs text-slate-600" data-testid={`campaign-outcomes-${c.id}`}>
                  {c.outcomes
                    ? t("outcomes", { orders: c.outcomes.paidOrders, discount: formatMinor(c.outcomes.discountMinor, c.outcomes.currency, locale), revenue: formatMinor(c.outcomes.netRevenueMinor, c.outcomes.currency, locale) })
                    : t("outcomesPending")}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {t("eligibility", { channels: c.eligibility.channels.map((ch) => t("channels." + ch)).join(", ") || t("none"), plans: c.eligibility.planIds.join(", ") || t("none"), total: c.limits.maxRedemptions ?? t("noCap"), customer: c.limits.maxPerCustomer ?? t("noCap") })}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {effectivePublish && c.capabilities.includes("campaign.publish") && c.status === "draft" ? (
                    <Button
                      onClick={() =>
                        setConfirm({
                          operationKey: `campaign.publish:${c.id}`,
                          title: t("publishTitle", { name: c.name }),
                          body: t("publishBody"),
                          confirmLabel: t("publish"),
                          tone: "neutral",
                          onConfirm: () => act(c, "Publish"),
                        })
                      }
                    >{t("publish")}</Button>
                  ) : null}
                  {effectiveDraft && !effectivePublish && c.status === "draft" ? (
                    <span className="text-xs font-semibold text-slate-600">
                      {t.has("awaitingFinancePublish")
                        ? t("awaitingFinancePublish")
                        : "Awaiting Finance Operations publish approval"}
                    </span>
                  ) : null}
                  {effectivePublish && c.capabilities.includes("campaign.publish") && c.providerSync.state === "failed" ? (
                    <Button variant="secondary" onClick={() => void act(c, "Retry sync")}>{t("retryProviderSync")}</Button>
                  ) : null}
                  {effectivePublish && c.capabilities.includes("campaign.revoke") && (c.status === "active" || c.status === "scheduled") ? (
                    <Button
                      variant="danger"
                      onClick={() =>
                        setConfirm({
                          operationKey: `campaign.revoke:${c.id}`,
                          title: t("revokeTitle", { name: c.name }),
                          body: t("revokeBody"),
                          confirmLabel: t("revoke"),
                          needReason: true,
                          onConfirm: (reason) => act(c, "Revoke", reason),
                        })
                      }
                    >{t("revoke")}</Button>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {stepUp.node}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-semibold tabular-nums text-ink">{value.toLocaleString()}</dd>
    </div>
  );
}

export function validateDraft(d: {
  name: string; code: string; amount: string; startsAt: string; endsAt: string; channels: CampaignChannel[]; planIds: string;
  kind: "percent_off" | "amount_off";
}, t: Translate = defaultT): string | null {
  if (!d.name.trim()) return t("validationName");
  if (!/^[A-Z0-9_-]{3,40}$/i.test(d.code.trim())) return t("validationCode");
  const n = Number(d.amount);
  if (!Number.isFinite(n) || n <= 0) return t("validationDiscount");
  if (d.kind === "percent_off" && n > 100) return t("validationPercent");
  if (!d.startsAt || !d.endsAt) return t("validationDates");
  if (new Date(d.endsAt) <= new Date(d.startsAt)) return t("validationOrder");
  if (d.channels.length === 0) return t("validationChannel");
  if (!d.planIds.trim()) return t("validationPlan");
  return null;
}

function CampaignDraftForm({
  template,
  onCancel,
  onSaved,
}: {
  template: CampaignTemplate | null;
  onCancel: () => void;
  onSaved: (msg: string, receiptPayload?: unknown) => void | Promise<void>;
}) {
  const t = useTranslations("paA.campaigns");
  const [name, setName] = useState(template?.name ?? "");
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"percent_off" | "amount_off">("percent_off");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [channels, setChannels] = useState<CampaignChannel[]>(["web_checkout", "household_checkout"]);
  const [planIds, setPlanIds] = useState("");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [maxPerCustomer, setMaxPerCustomer] = useState("1");
  const [durationKind, setDurationKind] = useState<"once" | "repeating" | "forever">("once");
  const [months, setMonths] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const invalid = validateDraft({ name, code, amount, startsAt, endsAt, channels, planIds, kind }, t);
    if (invalid) return setError(invalid);
    const n = Number(amount);
    const input: CampaignDraftInput = {
      name: name.trim(),
      templateKey: template?.key ?? null,
      offer: kind === "percent_off" ? { kind, percentOff: n } : { kind, amountOffMinor: Math.round(n * 100), currency },
      code: code.trim().toUpperCase(),
      eligibility: { planIds: planIds.split(",").map((p) => p.trim()).filter(Boolean), channels },
      window: { startsAt, endsAt, timezone },
      limits: {
        maxRedemptions: maxRedemptions ? Number(maxRedemptions) : null,
        maxPerCustomer: maxPerCustomer ? Number(maxPerCustomer) : null,
      },
      duration: { kind: durationKind, months: durationKind === "repeating" ? Number(months) || null : null },
    };
    setBusy(true);
    setError(null);
    const r = await createCampaignDraft(input, crypto.randomUUID());
    setBusy(false);
    if (r.status !== "success") return setError(errorText(r, t));
    await onSaved(t("draftSaved", { name: input.name }), r.data);
  }

  return (
    <Card className="p-5">
      <form onSubmit={submit} aria-label={t("newPriceCampaignDraft")} className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">{t("name")}<input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="text-sm">{t("publicCode")}<input className={FIELD} value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <label className="text-sm">{t("offerType")}<select className={FIELD} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="percent_off">{t("percentOff")}</option>
            <option value="amount_off">{t("fixedAmountOff")}</option>
          </select>
        </label>
        <label className="text-sm">{kind === "percent_off" ? t("percent") : t("amount")}
          <input className={FIELD} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        {kind === "amount_off" ? (
          <label className="text-sm">{t("currency")}<input className={FIELD} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} /></label>
        ) : null}
        <label className="text-sm">{t("starts")}<input type="datetime-local" className={FIELD} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></label>
        <label className="text-sm">{t("ends")}<input type="datetime-local" className={FIELD} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></label>
        <label className="text-sm">{t("timezoneIana")}<input className={FIELD} value={timezone} onChange={(e) => setTimezone(e.target.value)} /></label>
        <label className="text-sm">{t("eligiblePlansCommaSeparated")}<input className={FIELD} value={planIds} onChange={(e) => setPlanIds(e.target.value)} /></label>
        <label className="text-sm">{t("totalRedemptionLimit")}<input className={FIELD} inputMode="numeric" value={maxRedemptions} onChange={(e) => setMaxRedemptions(e.target.value)} placeholder={t("noCap")} /></label>
        <label className="text-sm">{t("perCustomerLimit")}<input className={FIELD} inputMode="numeric" value={maxPerCustomer} onChange={(e) => setMaxPerCustomer(e.target.value)} /></label>
        <label className="text-sm">{t("appliesTo")}<select className={FIELD} value={durationKind} onChange={(e) => setDurationKind(e.target.value as typeof durationKind)}>
            <option value="once">{t("firstChargeOnly")}</option>
            <option value="repeating">{t("aNumberOfMonths")}</option>
            <option value="forever">{t("everyRenewal")}</option>
          </select>
        </label>
        {durationKind === "repeating" ? (
          <label className="text-sm">{t("months")}<input className={FIELD} inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} /></label>
        ) : null}
        <fieldset className="text-sm sm:col-span-2">
          <legend>{t("checkoutChannels")}</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {CAMPAIGN_CHANNELS.map((ch) => (
              <label key={ch} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={channels.includes(ch)}
                  onChange={(e) => setChannels((cur) => (e.target.checked ? [...cur, ch] : cur.filter((x) => x !== ch)))}
                />
                {t("channels." + ch)}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">{t("appStoreChannelsAreOnlyHonouredIf")}</p>
        </fieldset>
        {error ? <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p> : null}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" disabled={busy}>{busy ? t("saving") : t("saveDraft")}</Button>
          <Button variant="ghost" onClick={onCancel}>{t("cancel")}</Button>
        </div>
      </form>
    </Card>
  );
}
