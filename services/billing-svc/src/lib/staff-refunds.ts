import { randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import { appendStaffAuditEvent } from "@aivo/db";
import { decideStaffAccess, type WorkforceContext } from "@aivo/security";
import { approvalNeeded, digest, providerState, REFUND_POLICY, rejectRefund, requestHash, usdCents,
  type RefundRequest } from "./staff-refund-policy.js";
import type { RefundProvider, RefundObservation, PaymentObservation } from "./staff-refund-provider.js";

export interface RefundTx { execute(query: SQL): PromiseLike<unknown>; }
export interface RefundDb extends RefundTx { transaction<T>(work:(tx: RefundTx)=>Promise<T>): Promise<T>; }
interface Source { id: string; invoice: string; customer: string; currency: string; book: string; group_id: string }
interface Intent {
  id: string; maker_id: string; invoice_id: string; operation_key: string; body_hash: string; action_hash: string;
  customer_ref: string; book_id: string; exposure_group: string; amount_minor: string; currency: string;
  charge_ref: string; usd_cents: string; approval_id: string | null; state: string; provider_state: string | null;
  provider_ref: string | null; receipt_id: string | null; rev: number; expires_at: Date | string;
  first_submit_at: Date | string | null; submit_revision: number | null; provider_at: Date | string | null;
}
async function read<T>(tx: RefundTx, q: SQL): Promise<T[]> {
  const result = await tx.execute(q);
  return (Array.isArray(result) ? result : (result as {rows: T[]}).rows) as T[];
}
export interface Caller { actor: string; sid: string; }
export interface SubmitRequest { expectedAmount: number; currency: string; approvalId?: string; rev: number; }
const scope = (s: Source) => "book:" + s.book;
const financialFields = ["refundId","requestor","paymentId","amountMinor","currency","status","rev","approvalId",
  "providerState","receiptRef","policyVersion","actionId"];
async function authorize(tx: RefundTx, caller: Caller, s: Source, id: string, action: "refunds.create" | "refunds.view") {
  const [row] = await read<{ctx: WorkforceContext | null}>(tx,
    sql`SELECT workforce_context(${caller.actor}::uuid,${caller.sid}::uuid) AS ctx`);
  const ctx = row?.ctx;
  const now = Date.now();
  if (!ctx || ctx.principal.staffId !== caller.actor || ctx.principal.sessionId !== caller.sid ||
      !ctx.scopeKeys.includes(scope(s))) return rejectRefund("not_found", 404);
  const target = { id, scopeKey: scope(s), purpose: "billing_refund", subjectId: null,
    evidence: { scope: "F" as const, scopeKey: scope(s), resourceId: id, subjectId: null,
      assignmentId: ctx.assignment.id, staffId: caller.actor, epoch: ctx.assignment.currentEpoch,
      action, purpose: "billing_refund", checkedAtMs: now, expiresAtMs: now + 1000, allowedFields: financialFields } };
  const decision = decideStaffAccess({ nowMs: now, ...ctx, action, resource: target });
  if (!decision.allowed) return rejectRefund("not_found", 404);
  return ctx;
}
export async function refusal(db: RefundTx, caller: Caller, id: string, reason: string, requestId: string) {
  await appendStaffAuditEvent(db, { producerId: "billing-svc", eventId: randomUUID(), occurredAt: new Date().toISOString(),
    requestId, actorRef: caller.actor, activeRole: "unresolved", resourceType: "refund", resourceRef: id,
    scopeRef: "unresolved", action: "refunds.access", outcome: "denied", reasonCode: reason,
    sourceContext: "workforce", policyVersion: REFUND_POLICY, retentionClass: "financial_control" });
}
async function record(tx: RefundTx, ctx: WorkforceContext, s: Source, id: string, phase: string,
  requestId: string, hash?: string, approval?: string | null) {
  const eventId = randomUUID();
  await appendStaffAuditEvent(tx, { producerId: "billing-svc", eventId, occurredAt: new Date().toISOString(), requestId,
    actorRef: ctx.principal.staffId, activeRole: ctx.assignment.role, resourceType: "refund", resourceRef: id,
    scopeRef: scope(s), action: phase, outcome: "allowed", reasonCode: "authorized",
    sourceContext: "workforce", policyVersion: REFUND_POLICY, retentionClass: "financial_control",
    assignmentRef: ctx.assignment.id, epoch: ctx.principal.epoch, operationId: id, changeDigest: hash,
    approvalRef: approval ?? undefined });
  return eventId;
}
async function source(tx: RefundTx, paymentId: string): Promise<Source> {
  const [s] = await read<Source>(tx, sql`SELECT i.id, i.stripe_invoice_id AS invoice, i.stripe_customer_id AS customer,
    upper(i.currency) AS currency, p.book_id AS book, p.exposure_group AS group_id FROM invoices i
    JOIN billing_refund_payers p ON p.customer_ref=i.stripe_customer_id JOIN billing_refund_books b
      ON b.book_id=p.book_id WHERE i.id=${paymentId}::uuid AND i.status='paid' AND b.active FOR SHARE OF i,p,b`);
  return s ?? rejectRefund("not_found", 404);
}
async function groupLock(tx: RefundTx, s: Source) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"billing-refund:" + s.book + ":" + s.group_id},0))`);
}
async function getIntent(tx: RefundTx, id: string, locked = false): Promise<Intent> {
  const [r] = await read<Intent>(tx, sql`SELECT * FROM billing_staff_refunds WHERE id=${id}::uuid ${locked ? sql.raw("FOR UPDATE") : sql.raw("")}`);
  return r ?? rejectRefund("not_found", 404);
}
function assertSource(s: Source, r: Intent) {
  if (r.book_id !== s.book || r.exposure_group !== s.group_id || r.customer_ref !== s.customer || r.currency !== s.currency)
    return rejectRefund("billing_source_changed");
}
async function quote(tx: RefundTx, book: string, currency: string, at: Date) {
  if (currency === "USD") return { ref: "USD:par", n: 1n, d: 1n };
  const rates = await read<{id:string; usd_cents_numerator:string; minor_denominator:string}>(tx,
    sql`SELECT id,usd_cents_numerator,minor_denominator FROM billing_refund_quotes
    WHERE book_id=${book}::uuid AND currency=${currency} AND valid_from<=${at.toISOString()}::timestamptz
    AND valid_until>${at.toISOString()}::timestamptz LIMIT 2 FOR SHARE`);
  if (rates.length !== 1) return rejectRefund("verified_fx_unavailable", 503);
  return { ref: rates[0].id, n: BigInt(rates[0].usd_cents_numerator), d: BigInt(rates[0].minor_denominator) };
}
function matches(r: Intent, o: RefundObservation) {
  return o.operation === r.id && o.charge === r.charge_ref && o.amount === Number(r.amount_minor) &&
    o.currency === r.currency && (!r.provider_ref || r.provider_ref === o.id);
}
async function exposure(tx: RefundTx, provider: RefundProvider, s: Source, payment: PaymentObservation, omit?: string) {
  const now = new Date();
  const from = new Date(now.getTime()-86400000);
  const members = await read<{customer_ref: string}>(tx,
    sql`SELECT customer_ref FROM billing_refund_payers WHERE book_id=${s.book}::uuid AND exposure_group=${s.group_id}::uuid FOR SHARE`);
  const observations = await provider.recent(members.map(m => m.customer_ref), from);
  const local = await read<Intent>(tx, sql`SELECT * FROM billing_staff_refunds WHERE book_id=${s.book}::uuid
    AND exposure_group=${s.group_id}::uuid AND (state IN ('sending','providerPending')
    OR (state IN ('pendingApproval','queued') AND expires_at>now())
    OR (state='settled' AND provider_at>=${from.toISOString()}::timestamptz))`);
  const represented = new Set<string>();
  let previousCents = 0n;
  let reserved = 0;
  for (const obs of observations) {
    if (providerState(obs.status) === "failed") continue;
    const own = local.find(r => matches(r, obs));
    if (own) represented.add(own.id);
    if (own && own.id === omit) continue;
    if (own) previousCents += BigInt(own.usd_cents);
    else {
      const rate = await quote(tx,s.book,obs.currency,new Date(obs.created * 1000));
      previousCents += usdCents(obs.amount,rate.n,rate.d);
    }
    // Providers may include pending returns in amount_refunded. Reserve conservatively.
    if (obs.charge === payment.charge && providerState(obs.status) === "providerPending") reserved += obs.amount;
  }
  for (const r of local) {
    if (r.id === omit || represented.has(r.id)) continue;
    previousCents += BigInt(r.usd_cents);
    if (r.state !== "settled" && r.charge_ref === payment.charge) reserved += Number(r.amount_minor);
  }
  return { previousCents, balance: Math.max(0,payment.captured-payment.refunded-reserved) };
}
async function makeApproval(tx: RefundTx, caller: Caller, source: Source, hash: string, expires: string | Date) {
  const [a] = await read<{id:string}>(tx,sql`SELECT wf_make_approval(${caller.actor}::uuid,${caller.sid}::uuid,
    NULL::uuid,'refunds',${scope(source)},${hash},${new Date(expires).toISOString()}::timestamptz) AS id`);
  return a?.id ?? rejectRefund("approval_unavailable", 503);
}
function visible(row: Intent) {
  const publicState: Readonly<Record<string,string>> = {queued:"submitted",sending:"submitted"};
  const status = ["queued","pendingApproval"].includes(row.state) && new Date(row.expires_at).getTime() <= Date.now()
    ? "expired" : (publicState[row.state] ?? row.state);
  return { refundId: row.id, requestor: row.maker_id, paymentId: row.invoice_id, amountMinor: Number(row.amount_minor),
    currency: row.currency, status, rev: row.rev, approvalId: row.approval_id, actionId: row.approval_id,
    providerState: row.provider_state, receiptRef: row.receipt_id, policyVersion: REFUND_POLICY };
}
export async function createRefund(db: RefundDb, provider: RefundProvider, caller: Caller, body: RefundRequest,
  operationKey: string, stepUp: string, requestId: string) {
  const bodyHash = requestHash(body, operationKey);
  return db.transaction(async tx => {
    const s = await source(tx,body.paymentId);
    const ctx = await authorize(tx,caller,s,s.id,"refunds.create");
    await groupLock(tx,s);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${caller.actor + ":" + operationKey},1))`);
    const [prior] = await read<Intent>(tx,sql`SELECT * FROM billing_staff_refunds WHERE maker_id=${caller.actor}::uuid AND operation_key=${operationKey}::uuid`);
    if (prior) {
      if (prior.body_hash !== bodyHash) return rejectRefund("idempotency_conflict");
      assertSource(s,prior);
      return visible(prior);
    }
    if (body.currency !== s.currency) return rejectRefund("payment_currency_mismatch");
    const payment = await provider.payment(s.invoice,s.customer,s.currency);
    const totals = await exposure(tx,provider,s,payment);
    if (body.expectedBalanceMinor !== totals.balance || body.amountMinor > totals.balance)
      return rejectRefund("refundable_balance_changed");
    const rate = await quote(tx,s.book,body.currency,new Date());
    const cents = usdCents(body.amountMinor,rate.n,rate.d);
    const id = randomUUID();
    const hash = digest([REFUND_POLICY,id,bodyHash,s.id,payment.charge,s.book,s.group_id,rate.ref,rate.n.toString(),
      rate.d.toString(),cents.toString()]);
    await tx.execute(sql`SELECT wf_consume_stepup(${caller.actor}::uuid,${caller.sid}::uuid,${stepUp}::uuid,${bodyHash})`);
    const expiry = new Date(Date.now()+30*60*1000).toISOString();
    const review = approvalNeeded(cents,totals.previousCents,payment.disputed);
    const approval = review ? await makeApproval(tx,caller,s,hash,expiry) : null;
    const receipt = await record(tx,ctx,s,id,"refunds.create",requestId,hash,approval);
    const [row] = await read<Intent>(tx,sql`INSERT INTO billing_staff_refunds(id,invoice_id,maker_id,operation_key,body_hash,
      action_hash,charge_ref,customer_ref,book_id,exposure_group,amount_minor,currency,quote_ref,quote_numerator,
      quote_denominator,usd_cents,reason,policy_version,approval_id,state,receipt_id,expires_at)
      VALUES (${id}::uuid,${s.id}::uuid,${caller.actor}::uuid,${operationKey}::uuid,${bodyHash},${hash},
      ${payment.charge},${s.customer},${s.book}::uuid,${s.group_id}::uuid,${body.amountMinor},${s.currency},
      ${rate.ref},${rate.n.toString()}::bigint,${rate.d.toString()}::bigint,${cents.toString()}::bigint,${body.reason},
      ${REFUND_POLICY},${approval}::uuid,${review ? "pendingApproval" : "queued"},${receipt}::uuid,${expiry}::timestamptz) RETURNING *`);
    return visible(row);
  });
}
export async function viewRefund(db: RefundDb, caller: Caller, id: string, requestId: string) {
  return db.transaction(async tx => {
    const r = await getIntent(tx,id);
    const s = await source(tx,r.invoice_id);
    assertSource(s,r);
    const ctx = await authorize(tx,caller,s,id,"refunds.view");
    await record(tx,ctx,s,id,"refunds.view",requestId);
    return visible(r);
  });
}

async function applyObservation(tx: RefundTx, r: Intent, obs: RefundObservation, eventId?: string) {
  if (!matches(r,obs)) return rejectRefund("refund_evidence_mismatch",503);
  const next = providerState(obs.status);
  if (r.state === "settled" && next !== "settled" || r.state === "failed" && next !== "failed")
    return rejectRefund("terminal_state_conflict",503);
  if (eventId) {
    const [previous] = await read<{refund_id:string;provider_ref:string}>(tx,
      sql`SELECT refund_id,provider_ref FROM billing_staff_refund_events WHERE event_ref=${eventId}`);
    if (previous && (previous.refund_id !== r.id || previous.provider_ref !== obs.id))
      return rejectRefund("refund_event_conflict",503);
    await tx.execute(sql`INSERT INTO billing_staff_refund_events(event_ref,refund_id,provider_ref,provider_state)
      VALUES(${eventId},${r.id}::uuid,${obs.id},${obs.status}) ON CONFLICT(event_ref) DO NOTHING`);
  }
  if (r.state === next && r.provider_ref === obs.id && r.provider_state === obs.status) return r;
  const [updated] = await read<Intent>(tx,sql`UPDATE billing_staff_refunds SET state=${next},
    provider_ref=${obs.id},provider_state=${obs.status},provider_at=now(),rev=rev+1 WHERE id=${r.id}::uuid RETURNING *`);
  return updated;
}
export async function submitRefund(db: RefundDb, provider: RefundProvider, caller: Caller, id: string,
  body: SubmitRequest, requestId: string) {
  // Commit a durable attempt before provider I/O. A timeout or rolled-back local write
  // leaves the same operation recoverable across processes and releases.
  const authorized = await db.transaction(async tx => {
    const found = await getIntent(tx,id);
    const s = await source(tx,found.invoice_id);
    await groupLock(tx,s);
    const r = await getIntent(tx,id,true);
    assertSource(s,r);
    const ctx = await authorize(tx,caller,s,id,"refunds.create");
    if (r.maker_id !== caller.actor || Number(r.amount_minor) !== body.expectedAmount ||
        r.currency !== body.currency || (body.approvalId ?? null) !== r.approval_id) return rejectRefund("intent_changed");
    if (r.first_submit_at) {
      if (body.rev !== r.submit_revision && body.rev !== r.rev) return rejectRefund("stale_intent");
      return {state:r.state,view:visible(r)};
    }
    if (r.rev !== body.rev || new Date(r.expires_at).getTime() <= Date.now()) return rejectRefund("stale_intent");
    const payment = await provider.payment(s.invoice,s.customer,s.currency);
    if (payment.charge !== r.charge_ref) return rejectRefund("payment_source_changed");
    const totals = await exposure(tx,provider,s,payment,r.id);
    if (totals.balance < Number(r.amount_minor)) return rejectRefund("refundable_balance_changed");
    if (approvalNeeded(BigInt(r.usd_cents),totals.previousCents,payment.disputed) && !r.approval_id) {
      const approval = await makeApproval(tx,caller,s,r.action_hash,r.expires_at);
      await tx.execute(sql`UPDATE billing_staff_refunds SET state='pendingApproval',approval_id=${approval}::uuid,rev=rev+1 WHERE id=${id}::uuid`);
      await record(tx,ctx,s,id,"refunds.approval_required",requestId,r.action_hash,approval);
      return {state:"recheck",view:visible(await getIntent(tx,id))};
    }
    if (r.approval_id) await tx.execute(sql`SELECT wf_consume_approval(${r.approval_id}::uuid,${caller.actor}::uuid,
      ${caller.sid}::uuid,'refunds',${scope(s)},${r.action_hash})`);
    const receipt = await record(tx,ctx,s,id,"refunds.authorize_submit",requestId,r.action_hash,r.approval_id);
    await tx.execute(sql`UPDATE billing_staff_refunds SET state='sending',first_submit_at=now(),submit_revision=rev,rev=rev+1,
      receipt_id=${receipt}::uuid WHERE id=${id}::uuid`);
    return {state:"sending",view:visible(await getIntent(tx,id))};
  });
  if (authorized.state !== "sending") return authorized.view;

  return db.transaction(async tx => {
    const found = await getIntent(tx,id);
    const s = await source(tx,found.invoice_id);
    await groupLock(tx,s);
    const r = await getIntent(tx,id,true);
    assertSource(s,r);
    const ctx = await authorize(tx,caller,s,id,"refunds.create");
    if (r.maker_id !== caller.actor) return rejectRefund("not_found",404);
    if (r.state !== "sending") return visible(r);
    // First recover any actual provider acceptance, even if the original permission or
    // quote has since expired. Only a new payment instruction needs fresh authority.
    let observed = await provider.findOnCharge(r.charge_ref,r.id);
    if (!observed) {
      const now = Date.now();
      if (new Date(r.expires_at).getTime() <= now || !r.first_submit_at ||
          now - new Date(r.first_submit_at).getTime() >= 23*3600000)
        return rejectRefund("provider_reconciliation_required");
      const payment = await provider.payment(s.invoice,s.customer,s.currency);
      if (payment.charge !== r.charge_ref) return rejectRefund("payment_source_changed");
      const totals = await exposure(tx,provider,s,payment,r.id);
      if (totals.balance < Number(r.amount_minor)) return rejectRefund("refundable_balance_changed");
      if (approvalNeeded(BigInt(r.usd_cents),totals.previousCents,payment.disputed) && !r.approval_id) {
        const approval = await makeApproval(tx,caller,s,r.action_hash,r.expires_at);
        await tx.execute(sql`UPDATE billing_staff_refunds SET state='pendingApproval',approval_id=${approval}::uuid,
          first_submit_at=NULL,submit_revision=NULL,rev=rev+1 WHERE id=${id}::uuid`);
        await record(tx,ctx,s,id,"refunds.approval_required",requestId,r.action_hash,approval);
        return visible(await getIntent(tx,id));
      }
      if (r.approval_id) {
        const authority = await read(tx,sql`SELECT id FROM workforce_actions a WHERE id=${r.approval_id}::uuid
          AND a.kind='refunds' AND a.scope_key=${scope(s)} AND a.payload_hash=${r.action_hash} AND a.decision='approve'
          AND a.maker_id=${caller.actor}::uuid AND a.reviewer_id<>a.maker_id AND consumed_at IS NOT NULL
          AND expires_at>clock_timestamp() AND wf_grant_live(a.maker_id,a.maker_assignment,a.maker_epoch,'refunds.create',a.scope_key)
          AND wf_grant_live(a.reviewer_id,a.reviewer_assignment,a.reviewer_epoch,'refunds.approve',a.scope_key) FOR SHARE`);
        if (authority.length !== 1) return rejectRefund("approval_no_longer_active");
      }
      observed = await provider.create(r.charge_ref,Number(r.amount_minor),r.id);
    }
    const updated = await applyObservation(tx,r,observed);
    await record(tx,ctx,s,id,"refunds.provider_observed",requestId,r.action_hash,r.approval_id);
    return visible(updated);
  });
}

// Called only after canonical provider inbox signature verification and event admission.
// Metadata is an index hint. Re-fetch and match the source/amount/currency/ID before writing.
export async function reconcileRefundEvent(db: RefundDb, provider: RefundProvider, eventId: string,
  providerRef: string, operation: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(operation)) return;
  const obs = await provider.get(providerRef);
  await db.transaction(async tx => {
    const r = await getIntent(tx,operation,true);
    if (!r.first_submit_at || obs.id !== providerRef) return rejectRefund("refund_event_mismatch",503);
    await applyObservation(tx,r,obs,eventId);
  });
}
