"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, ButtonLink, Card } from "@/components/primitives";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import type { Deal, Order } from "@/lib/platform-api/commercial/deals";
import type { Result } from "@/lib/platform-api/types";
import { liveLaunchGateway, type LaunchGateway, type ScopedDeal } from "./launch-client";
import { maySubmitNewDistrict, milestones, orderHref, REGISTER, signedQuote, type AdminInvitation, type Projection } from "./launch-model";

const field = "mt-1 block w-full rounded-xl border border-plane-200 px-3 py-2 text-sm";
const heading = "font-heading text-lg font-semibold text-ink";

export function OrderHandoff({ dealId, orderId, screen, canCreate, canManage, operator, gateway = liveLaunchGateway }: {
  dealId: string; orderId: string; screen: "OPS2" | "OPS3"; canCreate: boolean; canManage: boolean; operator: Operator; gateway?: LaunchGateway;
}) {
  const [refresh, setRefresh] = useState(0);
  const key = JSON.stringify([dealId, orderId, refresh]);
  const [load, setLoad] = useState<{ key: string; result: Result<ScopedDeal> } | null>(null);
  useEffect(() => {
    let live = true;
    void gateway.deal(dealId, orderId).then(result => { if (live) setLoad({ key, result }); });
    return () => { live = false; };
  }, [dealId, orderId, key, gateway]);
  if (load?.key !== key) return <p role="status">Checking the signed order…</p>;
  if (load.result.status !== "success") {
    const denied = load.result.status === "error" && ["HTTP_403", "HTTP_401"].includes(load.result.error);
    return <Card><p role="alert">{denied ? "Your session cannot view this order." :
      "This order is unavailable, has been replaced, or no longer belongs to this deal."}</p>
      <div className="mt-3 flex flex-wrap gap-2"><Button onClick={() => setRefresh(v => v + 1)}>Check again</Button>
      <ButtonLink href={REGISTER} variant="secondary">Contract register</ButtonLink></div></Card>;
  }
  const { deal, districtId, invitation } = load.result.data;
  const order = deal.order;
  if (!order || !signedQuote(deal, order)) return <Card><p role="status">This order has no matching accepted quote.</p>
    <ButtonLink href={REGISTER}>Return to signed contracts</ButtonLink></Card>;
  if (screen === "OPS3") return <Readiness key={key} deal={deal} order={order} districtId={districtId}
    gateway={gateway} reload={() => setRefresh(v => v + 1)} />;
  return <Provision key={deal.id + "/" + order.id} deal={deal} order={order} canCreate={canCreate}
    canManage={canManage} operator={operator} invitation={invitation} gateway={gateway} />;
}

function Provision({ deal, order, canCreate, canManage, operator, invitation, gateway }: {
  deal: Deal; order: Order; canCreate: boolean; canManage: boolean; operator: Operator; invitation: AdminInvitation | null; gateway: LaunchGateway;
}) {
  const [mode, setMode] = useState<"" | "existing" | "new">("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [tenant, setTenant] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [notice, setNotice] = useState("");
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const locked = useRef(false);
  const stepUp = useStepUp(operator);
  const quote = signedQuote(deal, order)!;
  const readyHref = orderHref(deal.id, order.id) + "/readiness";
  const commercialHref = "/platform/leads/" + encodeURIComponent(deal.leadId) + "/deal";
  const eligible = maySubmitNewDistrict(deal, order, canManage);
  const newDistrict = eligible && canCreate;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || submitted || !eligible || !mode || (mode === "new" && !newDistrict)) return;
    if (mode === "new" && (!contact.trim() || !email.trim())) return;
    if (mode === "existing" && !tenant.trim()) return;
    locked.current = true;
    setBusy(true);
    setNotice("");
    const payload = mode === "new" ? { newTenant: { name: deal.contractingOrganization, type: "B2B_DISTRICT" as const,
      firstAdmin: { name: contact.trim(), email: email.trim() } } } : { tenantId: tenant.trim() };
    const fingerprint = JSON.stringify([order.id, payload]);
    try {
      if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key: crypto.randomUUID() };
      const key = attempt.current.key;
      if (mode === "new") {
        const result = await stepUp.run("tenant.create", "Provision " + deal.contractingOrganization, token =>
          gateway.fulfill(order.id, payload, token, key));
        if (result.status !== "succeeded") {
          setNotice((result.status === "failed" || result.status === "pending") ? result.message : "Verification was cancelled. You can return to this order.");
          return;
        }
      } else {
        const result = await gateway.fulfill(order.id, payload, undefined, key);
        if (result.status !== "success") {
          setNotice(result.status === "error" ? result.error : "The service returned no fulfillment receipt.");
          return;
        }
      }
      setSubmitted(true);
      setNotice("The order service accepted the fulfillment request. Check district readiness for delivery and acceptance receipts.");
    } catch {
      setNotice("The fulfillment result is unknown. Check the order before retrying. A retry with the same details reuses the request key.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return <div className="space-y-5">{stepUp.node}<Card>
    <h2 className={heading}>Signed order details</h2>
    <dl className="my-4 grid gap-4 sm:grid-cols-2">{[
      ["Contracting organization", deal.contractingOrganization], ["Order reference", order.reference],
      ["Starts", quote.termStart], ["Expires", quote.termEnd], ["Licensed seats", order.seats],
      ["Commercial status", order.status.replaceAll("_", " ")],
      ["Finance authorization", order.authorization.at], ["Contracted offers", quote.lines.map(line => line.label).filter(Boolean).join(", ")],
    ].map(([label,value]) => <div key={label}><dt className="text-sm text-slate-600">{label}</dt>
      <dd className="font-semibold text-ink">{value ?? "Unavailable"}</dd></div>)}</dl>
    <p className="rounded-xl bg-plane-50 p-3 text-sm">The agreement-signing service owns the district’s data agreement. Its verified signature is required before any policy-governed student import.</p>
  </Card><Card><h2 className={heading}>District administrator and tenant</h2>
    {eligible && !submitted ? <form onSubmit={submit} className="mt-3 space-y-4">
      <label className="block text-sm font-semibold">Customer tenant<select className={field} required value={mode}
        onChange={event => setMode(event.target.value as typeof mode)} disabled={busy}>
        <option value="">Select the contract target</option><option value="existing">Use an existing customer tenant</option>
        {newDistrict && <option value="new">Create a new district and invite its first administrator</option>}
      </select></label>
      {mode === "new" && <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">District administrator name
        <input className={field} required maxLength={255} value={contact} disabled={busy} onChange={e => setContact(e.target.value)} /></label>
        <label className="text-sm font-semibold">District administrator email
          <input className={field} type="email" required maxLength={254} value={email} disabled={busy} onChange={e => setEmail(e.target.value)} /></label></div>}
      {mode === "existing" && <label className="block text-sm font-semibold">Verified customer tenant ID
        <input className={field} required pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
          value={tenant} disabled={busy} onChange={e => setTenant(e.target.value)} />
        <small>The order service validates the existing tenant. Its administrator keeps their existing access.</small>
      </label>}
      <Button type="submit" disabled={!mode || busy}>{busy ? "Submitting…" : "Request district provisioning"}</Button>
    </form> : <p className="mt-2 text-sm">{submitted ? "Fulfillment has been requested." :
      "Check the order’s current commercial state, district recipient, effective permissions and any prior fulfillment in the deal workspace."}</p>}
    <p role="status" className="my-3" aria-live="polite">{notice}</p>
    <div className="flex flex-wrap gap-2"><ButtonLink href={readyHref}>View district readiness</ButtonLink>
      <ButtonLink href={commercialHref} variant="secondary">Open deal and recovery actions</ButtonLink></div>
  </Card><Card><h2 className={heading}>District administrator invitation</h2>
    {invitation ? <dl className="mt-3 grid gap-2 sm:grid-cols-2">
      <div><dt>Recipient</dt><dd>{invitation.recipient}</dd></div>
      <div><dt>Delivery</dt><dd>{invitation.delivery}</dd></div>
      <div><dt>Access claim</dt><dd>{invitation.claim}</dd></div>
      <div><dt>Link expires</dt><dd>{invitation.expiresAt ?? "Unavailable"}</dd></div>
    </dl> : <p className="mt-2 text-sm" role="status">Invitation delivery and acceptance receipts are unavailable. Check the issuing identity service before sending another invitation.</p>}
  </Card></div>;
}

function Readiness({ deal, order, districtId, reload, gateway }: { deal: Deal; order: Order; districtId: string | null; reload: () => void; gateway: LaunchGateway }) {
  const [state, setState] = useState<Projection | null>(null);
  useEffect(() => {
    let live = true;
    void gateway.readiness(districtId).then(result => { if (live) setState(result); });
    return () => { live = false; };
  }, [districtId, gateway]);
  if (!state) return <p role="status">Checking implementation receipts…</p>;
  if (state.kind === "denied") return <Card><p role="alert">Your session cannot read district implementation receipts.</p></Card>;
  const receipts = state.kind === "available" ? state.receipts : [];
  // A finance order only confirms the commercial handoff. Every school milestone needs separate evidence.
  const rows = milestones.map(([id,label,owner]) => {
    const recorded = receipts.find(item => item.id === id);
    return { id, label, owner: recorded?.ownerRole || owner, asOf: recorded?.asOf,
      status: id === "contract" && signedQuote(deal,order) ? "confirmed" : recorded?.status ?? "unavailable" };
  });
  const next = rows.find(row => row.status !== "confirmed");
  return <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
    <Card><h2 className={heading}>Implementation milestones</h2>
    <p className="my-2 text-sm text-slate-600">{deal.contractingOrganization} · {order.reference}</p>
    {state.kind === "unavailable" && <p role="status" className="mb-3 rounded-xl bg-plane-50 p-3">The verified district checklist is unavailable. Commercial records are shown separately.</p>}
    <ol className="divide-y divide-plane-200">{rows.map(row => <li key={row.id} className="py-3">
      <span className="font-medium">{row.label}</span><span className="ml-2 rounded-full bg-plane-100 px-2 py-1 text-xs">{row.status}</span>
      <div className="text-sm text-slate-600">{row.owner}{row.asOf ? " · " + row.asOf : ""}</div>
    </li>)}</ol></Card>
    <div className="space-y-4"><Card><h2 className={heading}>Next handoff</h2><p className="my-2">{next ? next.label : "All recorded launch milestones are confirmed."}</p>
      {next && <p className="mb-3 text-sm">Responsible team: {next.owner}</p>}
      <Button onClick={reload}>Refresh receipts</Button></Card>
      <Card><h2 className={heading}>Commercial fulfillment</h2><p className="my-2">Order status · {order.status.replaceAll("_", " ")}</p>
        {order.fulfillment.length > 0 && <ul>{order.fulfillment.map(step => <li key={step.step}>{step.step.replaceAll("_", " ")} · {step.state}</li>)}</ul>}
        <div className="mt-3 flex flex-wrap gap-2"><ButtonLink href={orderHref(deal.id,order.id)} variant="secondary">Signed order</ButtonLink>
        {order.customerTenantId && <ButtonLink href={"/platform/tenants/deployments?tenantId="+encodeURIComponent(order.customerTenantId)} variant="secondary">Deployment workspace</ButtonLink>}</div>
      </Card></div></div>;
}
