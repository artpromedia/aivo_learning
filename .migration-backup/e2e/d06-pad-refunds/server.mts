// Loopback-only test server. NOT production auth/BFF/admin-svc authorization.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { eq } from "drizzle-orm";
import { publicContentTenantId } from "../../apps/web/src/server/services/blog/service";
import {
  listOwnPadDeposits,
  maskPadEmail,
} from "../../apps/web/src/server/services/marketing/pad-waitlist";
import {
  requestPadDepositRefund,
  reconcilePadDepositRefund,
  buildPadRefundReceipt,
} from "../../apps/web/src/server/services/marketing/pad-deposit-refunds";
import {
  derivePadDepositState,
  isPadDepositRefundable,
} from "@aivo/admin-contracts/pad-deposit";
const dir = path.resolve(import.meta.dirname);
process.env.PGLITE_DATA_DIR = process.env.D06_DB ?? "/tmp/aivo-d06-browser-db";
delete process.env.DATABASE_URL;
const require = createRequire(path.resolve(dir, "../../apps/web/package.json"));
const s = require("../../apps/web/src/server/db/schema");
const { PGlite } = require("@electric-sql/pglite");
const { drizzle } = require("drizzle-orm/pglite");
const { migrate } = require("drizzle-orm/pglite/migrator");
const client = new PGlite(process.env.PGLITE_DATA_DIR);
const db = drizzle(client, {
  schema: s,
  logger: {
    logQuery(query: string, params: any[]) {
      fs.appendFileSync(
        "/tmp/d06-sql.log",
        JSON.stringify({ query, params }) + "\n",
      );
    },
  },
});
await migrate(db, {
  migrationsFolder: path.resolve(
    dir,
    "../../apps/web/src/server/db/migrations",
  ),
});
console.log("D06 migrated DB ready");
const tenantId = publicContentTenantId();
const identities: Record<string, any> = {
  "parent-a": {
    id: "parent-a",
    email: "depositor@example.com",
    manage: true,
    role: "parent",
  },
  "parent-b": {
    id: "parent-b",
    email: "other@example.com",
    manage: true,
    role: "parent",
  },
  "operator-a": {
    id: "operator-a",
    email: "ops@example.com",
    manage: true,
    role: "platform_admin",
  },
  "operator-b": {
    id: "operator-b",
    email: "opsb@example.com",
    manage: true,
    role: "platform_admin",
  },
  "operator-denied": {
    id: "operator-denied",
    email: "reader@example.com",
    manage: false,
    role: "support",
  },
};
let ledger = new Map<string, any>(),
  calls: any[] = [],
  events: any[] = [];
let modes: Record<string, string> = {},
  held = new Map<string, () => void>();
let readMode = "ready",
  readHold = false,
  readReleases: (() => void)[] = [];
const deps = {
  gatewayByName: () => ({
    async refund(input: any) {
      calls.push({ ...input });
      const mode = modes[input.gatewayRef] ?? "success";
      if (mode === "hold")
        await new Promise<void>((r) => held.set(input.gatewayRef, r));
      if (mode === "failed")
        return {
          status: "failed",
          gateway: "stripe",
          sandbox: true,
          failureReason: "provider_declined",
        };
      let row = ledger.get(input.idempotencyKey);
      if (!row) {
        row = {
          id: `re_d06_${ledger.size + 1}`,
          ...input,
          status: mode === "pending" ? "pending" : "succeeded",
        };
        ledger.set(input.idempotencyKey, row);
      }
      if (mode === "timeout")
        return {
          status: "unknown",
          gateway: "stripe",
          sandbox: true,
          failureReason: "provider_timeout",
        };
      return {
        status: row.status,
        gateway: "stripe",
        sandbox: true,
        providerRefundId: row.id,
      };
    },
    async lookupRefund(input: any) {
      const row = ledger.get(input.idempotencyKey);
      return row
        ? {
            status: row.status,
            gateway: "stripe",
            sandbox: true,
            providerRefundId: row.id,
          }
        : { status: "not_found", gateway: "stripe", sandbox: true };
    },
  }),
};
async function reset() {
  for (const release of held.values()) release();
  held.clear();
  ledger.clear();
  calls = [];
  events = [];
  modes = {};
  readMode = "ready";
  readHold = false;
  for (const release of readReleases) release();
  readReleases = [];
  await db.delete(s.padDepositRefundAttempts);
  await db.delete(s.padDepositRefunds);
  await db.delete(s.padReservations);
  await db.delete(s.padWaitlistSignups);
  const states: Record<string, [string, string?]> = {
    payment_pending: ["created"],
    held: ["held"],
    canceled: ["canceled"],
    refund_pending: ["refund_pending", "pending"],
    refund_reconciling: ["refund_pending", "reconciling"],
    refund_failed: ["held", "failed"],
    refunded: ["refunded", "succeeded"],
    refund_unverified: ["refunded"],
    unknown: ["future_status"],
    failure: ["held"],
    timeout: ["held"],
    concurrent: ["held"],
    completion: ["held"],
    other: ["held"],
  };
  for (const [id, [status, refundStatus]] of Object.entries(states)) {
    const email =
      id === "other" ? "other@example.com" : identities["parent-a"].email;
    await db
      .insert(s.padWaitlistSignups)
      .values({
        id: `signup-${id}`,
        tenantId,
        email,
        emailNorm: email + "-" + id,
        plan: "deposit",
        country: "US",
        relationship: "parent",
        preferredColor: "aivo-violet",
      });
    const [r] = await db
      .insert(s.padReservations)
      .values({
        id,
        tenantId,
        signupId: `signup-${id}`,
        code: `RSV-D06-${id.toUpperCase()}`,
        email,
        emailNorm: email,
        color: "aivo-violet",
        colorName: "AIVO Violet",
        amountCents: 10000,
        currency: "USD",
        gateway: "stripe",
        gatewayRef: `pi_d06_${id}`,
        status,
      })
      .returning();
    if (refundStatus)
      await db
        .insert(s.padDepositRefunds)
        .values({
          id: `refund-${id}`,
          tenantId,
          reservationId: id,
          amountCents: 10000,
          currency: "USD",
          gateway: "stripe",
          paymentRef: r.gatewayRef,
          status: refundStatus,
          attemptCount: 1,
          idempotencyKey: `pad-refund:${r.code}`,
          requestedVia: "parent",
          failureReason: refundStatus === "failed" ? "provider_declined" : "",
          providerRefundId: refundStatus === "succeeded" ? "re_seed" : "",
          confirmedAt: refundStatus === "succeeded" ? new Date() : null,
        });
  }
  await db
    .insert(s.padWaitlistSignups)
    .values({
      id: "signup-subscribed",
      tenantId,
      email: "sub@example.com",
      emailNorm: "sub@example.com",
      plan: "free",
      country: "US",
      relationship: "parent",
      preferredColor: "aivo-violet",
    });
}
async function rows() {
  const reservations = await db.select().from(s.padReservations);
  const refunds = await db.select().from(s.padDepositRefunds);
  const list = reservations.map((r) => {
    const f = refunds.find((f) => f.reservationId === r.id);
    const status = derivePadDepositState(r.status, f?.status);
    return {
      id: r.id,
      reservationId: r.id,
      maskedEmail: maskPadEmail(r.email),
      live: true,
      country: "US",
      relationship: "parent",
      plan: "deposit",
      depositCents: r.amountCents,
      color: r.color,
      colorName: r.colorName,
      createdAt: r.createdAt.toISOString(),
      status,
      refundable: isPadDepositRefundable(status),
      refund: f
        ? {
            status: f.status,
            attempt: f.attemptCount,
            failureReason: f.failureReason,
            requestedVia: f.requestedVia,
            requestedAt: f.requestedAt.toISOString(),
            confirmedAt: f.confirmedAt?.toISOString(),
          }
        : null,
    };
  });
  return [
    ...list,
    {
      id: "signup-subscribed",
      reservationId: null,
      maskedEmail: "s•••@example.com",
      live: true,
      plan: "free",
      status: "subscribed",
      refundable: false,
      createdAt: new Date().toISOString(),
    },
  ];
}
await reset();
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url!, "http://127.0.0.1");
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const sid = /(?:^|; )d06=([^;]+)/.exec(req.headers.cookie ?? "")?.[1];
    const session = identities[sid ?? ""];
    const json = (data: any, status = 200) => {
      res.writeHead(status, {
        "content-type": "application/json",
        "cache-control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    if (url.pathname === "/__session") {
      const identity = identities[body.id];
      if (!identity) return json({ error: "unknown_identity" }, 400);
      res.setHeader(
        "Set-Cookie",
        `d06=${identity.id}; HttpOnly; SameSite=Lax; Path=/`,
      );
      return json(identity);
    }
    if (url.pathname === "/__control") {
      if (body.reset) await reset();
      Object.assign(modes, body.modes ?? {});
      if (body.readMode) readMode = body.readMode;
      if (body.readHold !== undefined) readHold = body.readHold;
      if (body.releaseReads) {
        for (const r of readReleases) r();
        readReleases = [];
      }
      for (const key of body.release ?? []) {
        held.get(key)?.();
        held.delete(key);
      }
      return json({ ok: true });
    }
    if (url.pathname === "/__evidence") {
      const reservations = await db.select().from(s.padReservations);
      const refunds = await db.select().from(s.padDepositRefunds);
      return json({
        session,
        identities,
        reservations,
        refunds,
        canonical: reservations.map((r) => ({
          id: r.id,
          state: buildPadRefundReceipt(
            r,
            refunds.find((f) => f.reservationId === r.id) ?? null,
          ).state,
        })),
        ledger: [...ledger.values()],
        calls,
        events,
        held: [...held.keys()],
        heldReads: readReleases.length,
      });
    }
    if (url.pathname.startsWith("/api/")) {
      if (!session) return json({ error: "unauthorized" }, 401);
      events.push({
        path: url.pathname,
        method: req.method,
        actor: session.id,
        manage: session.manage,
        body: raw,
      });
      const parent = url.pathname.startsWith("/api/waitlist/");
      if (req.method === "GET") {
        const result = parent
          ? {
              status: "success",
              data: { deposits: await listOwnPadDeposits(db, session.email) },
            }
          : { rows: await rows() };
        const capturedMode = readMode;
        if (readHold) await new Promise<void>((r) => readReleases.push(r));
        if (capturedMode === "failed")
          return json({ error: "unavailable" }, 503);
        if (capturedMode === "denied")
          return json({ status: "error", error: { code: "FORBIDDEN" } }, 403);
        return json(result);
      }
      if (!session.manage) return json({ error: "forbidden" }, 403);
      const match = /reservations\/([^/]+)\/(refund|reconcile)$/.exec(
        url.pathname,
      );
      if (!match) return json({ error: "not_found" }, 404);
      const [, id, action] = match;
      if (
        !parent &&
        action === "refund" &&
        (body.reason?.trim().length < 3 ||
          body.reason?.trim().length > 500 ||
          !body.reason)
      )
        return json({ error: "reason_required" }, 400);
      const input: any = {
        reservationId: id,
        actor: { id: session.id, role: session.role },
        via: parent ? "parent" : "operator",
        ownerEmailNorm: parent ? session.email : null,
        reason: body.reason,
      };
      const result =
        action === "refund"
          ? await requestPadDepositRefund(db, input, deps as any)
          : await reconcilePadDepositRefund(db, id, input.actor, deps as any);
      const status =
        {
          refunded: 200,
          refund_pending: 202,
          refund_reconciling: 202,
          refund_failed: 502,
          not_found: 404,
          not_refundable: 409,
          payment_reference_missing: 409,
        }[result.outcome] ?? 409;
      if (parent) {
        if (status >= 400)
          return json(
            {
              status: "error",
              error: {
                code: result.outcome.toUpperCase(),
                message: result.outcome,
              },
            },
            status,
          );
        return json(
          {
            status: "success",
            data: {
              refunded: result.outcome === "refunded",
              receipt: result.receipt,
            },
          },
          status,
        );
      }
      return json(
        {
          status: result.receipt?.state ?? "unknown",
          receipt: result.receipt,
          error: status >= 400 ? result.outcome : undefined,
        },
        status,
      );
    }
    if (
      url.pathname === "/parent" ||
      url.pathname === "/admin" ||
      url.pathname === "/"
    ) {
      const surface = url.pathname === "/admin" ? "admin" : "parent";
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(
        `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>D06 local service harness</title><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/${surface}.css"></head><body><div id="root"></div><script>window.__SESSION__=${JSON.stringify(session ?? null)}</script><script type="module" src="/${surface}.js"></script></body></html>`,
      );
    }
    const file =
      url.pathname === "/tokens.css"
        ? path.resolve(
            dir,
            "../../packages/design-tokens/src/generated/tokens.css",
          )
        : path.join(dir, "output", path.basename(url.pathname));
    if (fs.existsSync(file)) {
      res.writeHead(200, {
        "content-type": file.endsWith(".css")
          ? "text/css"
          : "application/javascript",
      });
      return res.end(fs.readFileSync(file));
    }
    return json({ error: "not_found" }, 404);
  } catch (error) {
    console.error(error);
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: String(error) }));
  }
});
server.listen(4326, "127.0.0.1", () =>
  console.log(
    "D06 ready http://127.0.0.1:4326 PGlite=" + process.env.PGLITE_DATA_DIR,
  ),
);
