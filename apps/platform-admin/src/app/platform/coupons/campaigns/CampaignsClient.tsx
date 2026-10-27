"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card } from "@/components/primitives";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import {
  CAMPAIGN_CHANNELS,
  campaignErrorText,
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
  type ProviderSyncState,
} from "@/lib/platform-api/commercial/campaigns";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

const STATUS_TONE: Record<CampaignStatus, "ok" | "info" | "neutral" | "warn" | "danger"> = {
  draft: "neutral",
  scheduled: "info",
  active: "ok",
  ended: "warn",
  revoked: "danger",
};
const SYNC_LABEL: Record<ProviderSyncState, string> = {
  not_required: "No provider sync needed",
  pending: "Provider sync pending",
  synced: "Synced with payment provider",
  failed: "Provider sync failed",
};
const CHANNEL_LABEL: Record<CampaignChannel, string> = {
  web_checkout: "Web checkout",
  household_checkout: "Household checkout",
  apple: "App Store",
  google: "Google Play",
};

export function formatMinor(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}

export function offerSummary(c: Pick<Campaign, "offer" | "duration">): string {
  const off =
    c.offer.kind === "percent_off"
      ? `${c.offer.percentOff}% off`
      : `${formatMinor(c.offer.amountOffMinor, c.offer.currency)} off`;
  const dur =
    c.duration.kind === "once"
      ? "first charge only"
      : c.duration.kind === "forever"
        ? "every renewal"
        : `${c.duration.months ?? "?"} months`;
  return `${off} · ${dur}`;
}

type Load =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "ready"; campaigns: Campaign[] };

export function CampaignsClient({ canManage }: { canManage: boolean }) {
  const t = useTranslations("confirmDialog");
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [templates, setTemplates] = useState<CampaignTemplate[]>([]);
  const [creating, setCreating] = useState<CampaignTemplate | "blank" | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);

  const refresh = useCallback(async () => {
    const r = await listCampaigns();
    if (r.status === "success") setLoad({ kind: "ready", campaigns: r.data });
    else if (r.status === "empty") setLoad({ kind: "ready", campaigns: [] });
    else if (isRouteUnavailable(r)) setLoad({ kind: "unavailable" });
    else setLoad({ kind: "error", message: campaignErrorText(r, "Loading campaigns") });
  }, []);

  useEffect(() => {
    void refresh();
    void listCampaignTemplates().then((r) => setTemplates(r.status === "success" ? r.data : []));
  }, [refresh]);

  async function act(c: Campaign, verb: "Publish" | "Revoke" | "Retry sync") {
    const r =
      verb === "Publish"
        ? await publishCampaign(c.id, c.version)
        : verb === "Revoke"
          ? await revokeCampaign(c.id, c.version)
          : await retryCampaignSync(c.id);
    setNotice(
      r.status === "error"
        ? { tone: "danger", text: campaignErrorText(r, verb) }
        : { tone: "ok", text: `${verb} requested for “${c.name}”. Showing the server's current state.` },
    );
    await refresh();
    return outcomeFromResult(r, t("failedFallback"), (requestId) => t("supportReference", { requestId }));
  }

  if (load.kind === "loading") {
    return <p role="status" className="text-sm text-slate-500">Loading campaigns…</p>;
  }
  if (load.kind === "unavailable") {
    return (
      <Card className="p-6">
        <div data-testid="campaigns-unavailable">
        <h2 className="text-base font-semibold text-ink">Price campaigns aren&apos;t available yet</h2>
        <p className="mt-1 text-sm text-slate-600">
          Billing hasn&apos;t enabled the campaign service in this environment. No campaign data is
          shown, and checkout discounts still come only from the existing discount codes.
        </p>
        </div>
      </Card>
    );
  }
  if (load.kind === "error") {
    return (
      <Card className="p-6">
        <p role="alert" className="text-sm text-red-700">{load.message}</p>
        <Button variant="secondary" className="mt-3" onClick={() => void refresh()}>Retry</Button>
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

      {canManage ? (
        <section aria-labelledby="campaign-templates" className="space-y-2">
          <h2 id="campaign-templates" className="text-sm font-semibold text-ink">Start a draft</h2>
          <div className="flex flex-wrap gap-2">
            {templates.map((t) => (
              <Button key={t.key} variant="secondary" onClick={() => setCreating(t)} aria-label={`Start from ${t.name} template`}>
                {t.name}
              </Button>
            ))}
            <Button variant="ghost" onClick={() => setCreating("blank")}>Blank campaign</Button>
          </div>
          <p className="text-xs text-slate-500">
            Templates prefill a name only — you choose the dates, timezone, offer and limits every time.
          </p>
        </section>
      ) : null}

      {creating ? (
        <CampaignDraftForm
          template={creating === "blank" ? null : creating}
          onCancel={() => setCreating(null)}
          onSaved={async (msg) => {
            setCreating(null);
            setNotice({ tone: "ok", text: msg });
            await refresh();
          }}
        />
      ) : null}

      {load.campaigns.length === 0 ? (
        <Card className="p-6"><p className="text-sm text-slate-600">No price campaigns yet.</p></Card>
      ) : (
        <ul className="space-y-3" aria-label="Price campaigns">
          {load.campaigns.map((c) => (
            <li key={c.id}>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-[15px] font-semibold text-ink">{c.name}</h3>
                    <p className="text-sm text-slate-600">{offerSummary(c)}</p>
                    <p className="text-xs text-slate-500">
                      {c.window.startsAt.slice(0, 16).replace("T", " ")} → {c.window.endsAt.slice(0, 16).replace("T", " ")} ({c.window.timezone}) · v{c.version}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS_TONE[c.status]}>{c.status}</Badge>
                    <Badge tone={c.providerSync.state === "failed" ? "danger" : c.providerSync.state === "pending" ? "warn" : "neutral"}>
                      {SYNC_LABEL[c.providerSync.state]}
                    </Badge>
                  </div>
                </div>
                {c.providerSync.state === "failed" && c.providerSync.error ? (
                  <p className="mt-2 text-xs text-red-700">{c.providerSync.error}</p>
                ) : null}
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <Metric label="Reserved at checkout" value={c.usage.reserved} />
                  <Metric label="Confirmed (paid)" value={c.usage.confirmed} />
                  <Metric label="Released" value={c.usage.released} />
                  <Metric label="Expired holds" value={c.usage.expired} />
                </dl>
                <p className="mt-3 text-xs text-slate-600" data-testid={`campaign-outcomes-${c.id}`}>
                  {c.outcomes
                    ? `${c.outcomes.paidOrders} paid orders · ${formatMinor(c.outcomes.discountMinor, c.outcomes.currency)} discounted · ${formatMinor(c.outcomes.netRevenueMinor, c.outcomes.currency)} net revenue (from provider invoices)`
                    : "Financial outcome not reconciled yet — no revenue is reported until billing confirms paid invoices."}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Channels: {c.eligibility.channels.map((ch) => CHANNEL_LABEL[ch]).join(", ") || "none"} · Plans: {c.eligibility.planIds.join(", ") || "none"} · Limit: {c.limits.maxRedemptions ?? "no cap"} total, {c.limits.maxPerCustomer ?? "no cap"} per customer
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.capabilities.includes("campaign.publish") && c.status === "draft" ? (
                    <Button
                      onClick={() =>
                        setConfirm({
                          operationKey: `campaign.publish:${c.id}`,
                          title: `Publish “${c.name}”?`,
                          body: "Billing validates the window, limits and provider sync before customers can use it.",
                          confirmLabel: "Publish",
                          tone: "neutral",
                          onConfirm: () => act(c, "Publish"),
                        })
                      }
                    >
                      Publish
                    </Button>
                  ) : null}
                  {c.capabilities.includes("campaign.publish") && c.providerSync.state === "failed" ? (
                    <Button variant="secondary" onClick={() => void act(c, "Retry sync")}>Retry provider sync</Button>
                  ) : null}
                  {c.capabilities.includes("campaign.revoke") && (c.status === "active" || c.status === "scheduled") ? (
                    <Button
                      variant="danger"
                      onClick={() =>
                        setConfirm({
                          operationKey: `campaign.revoke:${c.id}`,
                          title: `Revoke “${c.name}”?`,
                          body: "New checkouts stop using it. Already-paid subscriptions keep the terms billing recorded.",
                          confirmLabel: "Revoke",
                          needReason: true,
                          onConfirm: () => act(c, "Revoke"),
                        })
                      }
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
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
}): string | null {
  if (!d.name.trim()) return "Give the campaign a name.";
  if (!/^[A-Z0-9_-]{3,40}$/i.test(d.code.trim())) return "Code must be 3–40 letters, numbers, dashes or underscores.";
  const n = Number(d.amount);
  if (!Number.isFinite(n) || n <= 0) return "Enter a positive discount.";
  if (d.kind === "percent_off" && n > 100) return "A percentage can't exceed 100.";
  if (!d.startsAt || !d.endsAt) return "Choose a start and end.";
  if (new Date(d.endsAt) <= new Date(d.startsAt)) return "The end must be after the start.";
  if (d.channels.length === 0) return "Choose at least one checkout channel.";
  if (!d.planIds.trim()) return "List at least one eligible plan.";
  return null;
}

function CampaignDraftForm({
  template,
  onCancel,
  onSaved,
}: {
  template: CampaignTemplate | null;
  onCancel: () => void;
  onSaved: (msg: string) => void | Promise<void>;
}) {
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
    const invalid = validateDraft({ name, code, amount, startsAt, endsAt, channels, planIds, kind });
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
    const r = await createCampaignDraft(input);
    setBusy(false);
    if (r.status === "error") return setError(campaignErrorText(r, "Saving the draft"));
    await onSaved(`Draft “${input.name}” saved. It isn't live until it's published and synced.`);
  }

  return (
    <Card className="p-5">
      <form onSubmit={submit} aria-label="New price campaign draft" className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Name<input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="text-sm">Public code<input className={FIELD} value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <label className="text-sm">Offer type
          <select className={FIELD} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="percent_off">Percent off</option>
            <option value="amount_off">Fixed amount off</option>
          </select>
        </label>
        <label className="text-sm">{kind === "percent_off" ? "Percent" : "Amount"}
          <input className={FIELD} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        {kind === "amount_off" ? (
          <label className="text-sm">Currency<input className={FIELD} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} /></label>
        ) : null}
        <label className="text-sm">Starts<input type="datetime-local" className={FIELD} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></label>
        <label className="text-sm">Ends<input type="datetime-local" className={FIELD} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></label>
        <label className="text-sm">Timezone (IANA)<input className={FIELD} value={timezone} onChange={(e) => setTimezone(e.target.value)} /></label>
        <label className="text-sm">Eligible plans (comma-separated)<input className={FIELD} value={planIds} onChange={(e) => setPlanIds(e.target.value)} placeholder="pro, premium" /></label>
        <label className="text-sm">Total redemption limit<input className={FIELD} inputMode="numeric" value={maxRedemptions} onChange={(e) => setMaxRedemptions(e.target.value)} placeholder="No cap" /></label>
        <label className="text-sm">Per-customer limit<input className={FIELD} inputMode="numeric" value={maxPerCustomer} onChange={(e) => setMaxPerCustomer(e.target.value)} /></label>
        <label className="text-sm">Applies to
          <select className={FIELD} value={durationKind} onChange={(e) => setDurationKind(e.target.value as typeof durationKind)}>
            <option value="once">First charge only</option>
            <option value="repeating">A number of months</option>
            <option value="forever">Every renewal</option>
          </select>
        </label>
        {durationKind === "repeating" ? (
          <label className="text-sm">Months<input className={FIELD} inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} /></label>
        ) : null}
        <fieldset className="text-sm sm:col-span-2">
          <legend>Checkout channels</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {CAMPAIGN_CHANNELS.map((ch) => (
              <label key={ch} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={channels.includes(ch)}
                  onChange={(e) => setChannels((cur) => (e.target.checked ? [...cur, ch] : cur.filter((x) => x !== ch)))}
                />
                {CHANNEL_LABEL[ch]}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">App-store channels are only honoured if billing supports them; otherwise publishing is refused.</p>
        </fieldset>
        {error ? <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p> : null}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save draft"}</Button>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}
