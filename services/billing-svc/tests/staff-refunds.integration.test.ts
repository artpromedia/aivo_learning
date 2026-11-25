import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { approvalNeeded, usdCents, requestHash, validRequest, type RefundRequest } from "../src/lib/staff-refund-policy.js";
import { createRefund, submitRefund, viewRefund, reconcileRefundEvent } from "../src/lib/staff-refunds.js";
import type { PaymentObservation, RefundObservation, RefundProvider } from "../src/lib/staff-refund-provider.js";

it("distinguishes single and combined boundaries with exact rounding and non-dollar units", () => {
  assert.equal(approvalNeeded(50000n,49999n,false),false);
  assert.equal(approvalNeeded(50001n,0n,false),true);
  assert.equal(approvalNeeded(50000n,50000n,false),true);
  assert.equal(approvalNeeded(1n,0n,true),true);
  assert.equal(usdCents(333,1n,3n),111n);
  assert.equal(usdCents(334,1n,3n),112n);
  assert.throws(() => usdCents(100,1n,0n));
  assert.equal(validRequest({amountMinor: NaN} as RefundRequest),false);
});

// Runs only against a disposable, EMPTY, loopback database supplied by the test operator.
// Run from repository root: DATABASE_URL_REFUND_TEST=... node --import tsx --test services/billing-svc/tests/staff-refunds.integration.test.ts
const url = process.env.DATABASE_URL_REFUND_TEST;
describe("Finance workflows on PostgreSQL with the real workforce and audit SQL functions", { skip: !url }, () => {
  const connection = url ? new URL(url) : null;
  if (connection && !["127.0.0.1","localhost","[::1]"].includes(connection.hostname)) throw Error("Local disposable test DB required");
  const pg = postgres(url || "postgres://localhost/unused", {max:6,onnotice:()=>{}});
  const db = drizzle(pg);
  const maker = { actor:randomUUID(), sid:randomUUID() };
  const reviewer = { actor:randomUUID(), sid:randomUUID() };
  const reviewerAssignment = randomUUID();
  const book = randomUUID();
  const unrelatedBook = randomUUID();
  const instructions = new Map<string,RefundObservation>();
  const payments = new Map<string,PaymentObservation>();
  const external: RefundObservation[] = [];
  let timeOutOnce = false;
  let calls = 0;
  const provider: RefundProvider = {
    async payment(ref) { const p=payments.get(ref); assert.ok(p); return p; },
    async recent(customers) {
      const relevant = [...payments.values()].filter(p=>customers.includes(p.customer)).map(p=>p.charge);
      return [...instructions.values(),...external].filter(o=>relevant.includes(o.charge));
    },
    async findOnCharge(charge,id) { const r=instructions.get(id); return r?.charge===charge ? r : null; },
    async create(charge,amount,operation) {
      calls++;
      const p=[...payments.values()].find(x=>x.charge===charge); assert.ok(p);
      const r={ id:"re_"+randomUUID(), charge, amount, currency:p.currency, created:Math.floor(Date.now()/1000), status:"succeeded", operation };
      if (instructions.has(operation)) throw Error("duplicate provider post");
      instructions.set(operation,r); p.refunded+=amount;
      if(timeOutOnce) { timeOutOnce=false; throw Error("provider accepted and timed out"); }
      return r;
    },
    async get(ref) { const r=[...instructions.values()].find(o=>o.id===ref); assert.ok(r); return r; },
  };
  before(async () => {
    const [exists] = await pg`SELECT to_regclass('public.invoices') AS invoices, to_regclass('public.users') AS users, to_regclass('public.staff_audit_ledger') AS ledger`;
    assert.ok(!exists.invoices && !exists.users && !exists.ledger,"use an empty disposable DB");
    await pg.unsafe(`CREATE TABLE users(id uuid PRIMARY KEY,deactivated_at timestamptz,role text DEFAULT 'FINANCE');
      CREATE TABLE security_incidents(id uuid PRIMARY KEY,status text,resolved_at timestamptz,commander_user_id uuid);
      CREATE TABLE sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES users,provider text,expires_at timestamptz,authenticated_at timestamptz DEFAULT now()-interval '1 minute');
      CREATE TABLE invoices(id uuid PRIMARY KEY,stripe_invoice_id text,stripe_customer_id text,status text,currency text);`);
    for (const name of ["0436_staff_audit_ledger","0437_workforce_authority","0438_workforce_refunds"]) {
      const script=await readFile("packages/db/drizzle/"+name+".sql","utf8");
      await pg.unsafe(script);
    }
    await pg`INSERT INTO billing_refund_books VALUES(${book},true,'test:scope'),(${unrelatedBook},true,'test:other')`;
    for (const [actor,assignment] of [[maker,randomUUID()],[reviewer,reviewerAssignment]] as const) {
      await pg`INSERT INTO users VALUES(${actor.actor},null)`;
      await pg`INSERT INTO sessions VALUES(${actor.sid},${actor.actor},'workforce-sso',now()+interval '1 hour')`;
      await pg`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at) VALUES(${actor.actor},'https://workforce.example',${actor.actor},now())`;
      await pg`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
        VALUES(${assignment},${actor.actor},'finance','permanent',ARRAY[${"book:"+book}],
          ARRAY['refunds.create','refunds.view','refunds.approve'],now()-interval '1 minute')`;
      await pg`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at)
        VALUES(${actor.sid},${actor.actor},${assignment},1,now()-interval '10 seconds')`;
    }
  });
  after(async () => { await pg.end(); });
  async function instrument(amount=100000,currency="USD",group=randomUUID(),bookId=book) {
    const id=randomUUID(), ref="in_"+id, cust="cus_"+id;
    payments.set(ref,{charge:"ch_"+id,customer:cust,currency,captured:amount,refunded:0,disputed:false});
    await pg`INSERT INTO invoices VALUES(${id},${ref},${cust},'paid',${currency.toLowerCase()})`;
    await pg`INSERT INTO billing_refund_payers VALUES(${cust},${bookId},${group},'test:attestation')`;
    return {id,ref,group};
  }
  async function request(paymentId:string,amountMinor:number,expectedBalanceMinor=100000,currency="USD") {
    const body={paymentId,amountMinor,currency,expectedBalanceMinor,reason:"Incorrect plan charge"};
    const key=randomUUID(), proof=randomUUID();
    await pg`INSERT INTO workforce_stepups(id,staff_id,session_id,epoch,bound_hash,expires_at)
       VALUES(${proof},${maker.actor},${maker.sid},1,${requestHash(body,key)},now()+interval '5 minutes')`;
    const create=()=>createRefund(db,provider,maker,body,key,proof,randomUUID());
    return {body,key,proof,create};
  }
  type Result = Awaited<ReturnType<typeof createRefund>>;
  const submit=(r:Result, changes={})=>submitRefund(db,provider,maker,r.refundId,{expectedAmount:r.amountMinor,
    currency:r.currency,rev:r.rev,approvalId:r.approvalId ?? undefined,...changes},randomUUID());
  async function approve(r:Result) {
    assert.ok(r.approvalId);
    await pg`UPDATE workforce_actions SET decision='approve',reviewer_id=${reviewer.actor},
      reviewer_assignment=${reviewerAssignment},reviewer_epoch=1,decided_at=now() WHERE id=${r.approvalId}`;
  }
  it("reserves once, returns a stable operation on replay, and prevents mismatched replay",async()=>{
    const p=await instrument(); const request1=await request(p.id,2500);
    const [a,b]=await Promise.all([request1.create(),request1.create()]);
    assert.equal(a.refundId,b.refundId); assert.equal(a.status,"submitted"); assert.equal(a.providerState,null);
    await assert.rejects(createRefund(db,provider,maker,{...request1.body,reason:"other"},request1.key,request1.proof,randomUUID()),/idempotency_conflict/);
    const [receipts]=await pg`SELECT count(*)::int AS n FROM staff_audit_ledger WHERE envelope->>'resourceRef'=${a.refundId}`;
    assert.equal(receipts.n,1);
  });
  it("resolves cross-book and revoked assignments on the server before exposing balances",async()=>{
    const other=await instrument(100000,"USD",randomUUID(),unrelatedBook);
    await assert.rejects((await request(other.id,1)).create(),/not_found/);
    const p=await instrument(), r=await (await request(p.id,1)).create();
    await pg`UPDATE workforce_sessions SET ended_at=now() WHERE id=${reviewer.sid}`;
    await assert.rejects(viewRefund(db,reviewer,r.refundId,randomUUID()),/not_found/);
    await pg`UPDATE workforce_sessions SET ended_at=null WHERE id=${reviewer.sid}`;
  });
  it("requires one exact, live step-up and rolls back the intent if proof is invalid",async()=>{
    const p=await instrument(), q=await request(p.id,100);
    await assert.rejects(createRefund(db,provider,maker,{...q.body,amountMinor:101},q.key,q.proof,randomUUID()),/step-up required|Failed query/);
    assert.equal((await pg`SELECT * FROM billing_staff_refunds WHERE invoice_id=${p.id}`).length,0);
    const res=await q.create(); assert.equal(res.amountMinor,100);
  });
  it("uses a unique verified FX quote for the provider's minor units and locks the rate into the intent",async()=>{
    const p=await instrument(100000,"JPY"), q=await request(p.id,75001,100000,"JPY");
    await assert.rejects(q.create(),/verified_fx_unavailable/);
    await pg`INSERT INTO billing_refund_quotes(book_id,currency,usd_cents_numerator,minor_denominator,valid_from,valid_until,source_ref)
      VALUES(${book},'JPY',2,3,now()-interval '1 minute',now()+interval '30 minutes','test:fx')`;
    const r=await q.create(); assert.equal(r.status,"pendingApproval");
    const [saved]=await pg`SELECT usd_cents, quote_numerator, quote_denominator FROM billing_staff_refunds WHERE id=${r.refundId}`;
    assert.deepEqual([String(saved.usd_cents),String(saved.quote_numerator),String(saved.quote_denominator)],["50001","2","3"]);
  });
  it("serializes related instruments and escalates exactly at the rolling threshold",async()=>{
    const p=await instrument(), p2=await instrument(100000,"USD",p.group);
    const q1=await request(p.id,50000), q2=await request(p2.id,50000);
    const rows=await Promise.all([q1.create(),q2.create()]);
    assert.deepEqual(rows.map(r=>r.status).sort(),["pendingApproval","submitted"]);
    const first=rows.find(r=>r.status==="submitted")!;
    assert.equal((await submit(first)).status,"pendingApproval","re-evaluates concurrent reservations at submit");
    assert.equal(instructions.has(first.refundId),false);
  });
  it("includes externally initiated related refunds in rolling exposure",async()=>{
    const p=await instrument(), p2=await instrument(100000,"USD",p.group);
    external.push({ id:"re_external",charge:"ch_"+p2.id,currency:"USD",amount:65000,status:"succeeded",created:Math.floor(Date.now()/1000) });
    const r=await (await request(p.id,35000)).create(); assert.equal(r.status,"pendingApproval");
  });
  it("refuses changed amounts, independent approval missing, self-review and revoked reviewer",async()=>{
    const p=await instrument(), r=await (await request(p.id,57000)).create(); assert.ok(r.approvalId);
    await assert.rejects(submit(r,{expectedAmount:56000}),/intent_changed/);
    await assert.rejects(submit(r),/approval not executable|Failed query/);
    await assert.rejects(pg`UPDATE workforce_actions SET reviewer_id=${maker.actor} WHERE id=${r.approvalId}`);
    await approve(r);
    await pg`UPDATE workforce_assignments SET revoked_at=now() WHERE id=${reviewerAssignment}`;
    await assert.rejects(submit(r),/approval not executable|Failed query/);
    await pg`UPDATE workforce_assignments SET revoked_at=null WHERE id=${reviewerAssignment}`;
    assert.equal((await submit(r)).status,"settled");
  });
  it("recovers timeout after acceptance and duplicate retries without another provider post",async()=>{
    const p=await instrument(), r=await (await request(p.id,9500)).create(); const before=calls;
    timeOutOnce=true; await assert.rejects(submit(r),/accepted and timed out/);
    assert.equal((await viewRefund(db,maker,r.refundId,randomUUID())).status,"submitted");
    const [first,second]=await Promise.all([submit(r),submit(r)]);
    assert.equal(first.status,"settled"); assert.equal(second.status,"settled"); assert.equal(calls-before,1);
    const obs=instructions.get(r.refundId)!;
    await Promise.all([1,2].map(()=>reconcileRefundEvent(db,provider,"evt_synthetic",obs.id,r.refundId)));
    assert.equal((await pg`SELECT event_ref FROM billing_staff_refund_events WHERE event_ref='evt_synthetic'`).length,1);
    const original=obs.amount; obs.amount++; await assert.rejects(reconcileRefundEvent(db,provider,"evt_wrong",obs.id,r.refundId),/evidence_mismatch/); obs.amount=original;
  });
  it("refuses stale balances, expired intents and destructive rollback over actual records",async()=>{
    const p=await instrument(), r=await (await request(p.id,600)).create();
    await assert.rejects((await request(p.id,100)).create(),/refundable_balance_changed/);
    await pg`UPDATE billing_staff_refunds SET expires_at=now()-interval '1 minute' WHERE id=${r.refundId}`;
    assert.equal((await viewRefund(db,maker,r.refundId,randomUUID())).status,"expired");
    await assert.rejects(submit(r),/stale_intent/);
    const down=await readFile("packages/db/drizzle/down/0438_workforce_refunds.down.sql","utf8");
    await assert.rejects(pg.unsafe(down),/Retain Finance mappings/);
  });
});
