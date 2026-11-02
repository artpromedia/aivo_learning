/**
 * RT-08 — the sales workflow: lead → deal → versioned quote → acceptance →
 * order → commercial authorization → idempotent fulfillment.
 *
 * The client is apps/platform-admin/src/lib/platform-api/commercial/deals.ts.
 * Routes (platform namespace, prefix /api/admin-svc):
 *
 *   GET  /leads/:leadId/deals                 sales.read
 *   GET  /deals/:dealId                       sales.read
 *   GET  /sales/price-options                 sales.read
 *   POST /deals                               sales.quote.create
 *   POST /deals/:dealId/quotes                sales.quote.create   (expectedVersion)
 *   POST /quotes/:quoteId/issue               sales.quote.issue    + step-up quote:issue
 *   POST /quotes/:quoteId/accept              sales.order.create   (opens the order)
 *   POST /orders/:orderId/authorize           sales.order.authorize + step-up order:authorize
 *   POST /orders/:orderId/fulfillment         sales.fulfillment.request
 *   POST /orders/:orderId/fulfillment/retry   sales.fulfillment.retry
 *
 * Five things stay apart: the lead's CRM status (never read or written
 * here), quote issue/acceptance, the order's commercial authorization,
 * each fulfillment step, and activation (order status `active`).
 *
 * Every mutation runs through runAdminOperation (state change + hash-chained
 * audit + operation receipt in ONE transaction) and returns the receipt
 * (`toOperationReceiptWire`) next to its body. An `Idempotency-Key` replays
 * the original response for the same body and is a 409
 * `idempotency_key_reused` for a different one; a replay is answered before
 * the step-up check, and a refused step-up never consumes the key.
 */
import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq, inArray, max, ne } from "drizzle-orm";
import {
  OperationConflictError,
  enterpriseContracts,
  idempotencyKeys,
  operationDisplayNames,
  runAdminOperation,
  salesDeals,
  salesFulfillmentSteps,
  salesOrders,
  salesQuotes,
  seatPools,
  tenants,
  SALES_FULFILLMENT_STEPS,
  type AdminOperationDelivery,
} from "@aivo/db";
import { toOperationReceiptWire, type AdminOperationSummary, type OperationReceipt } from "@aivo/admin-contracts";
import { requireCapability, type PlatformActor } from "../lib/auth.js";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import {
  ADMIN_SVC_SOURCE,
  idempotencyKeyFrom,
  operationActors,
  platformReceiptPath,
  sendConflict,
  sendStepUpRequired,
  sendTemporarilyUnavailable,
  withReplayFlag,
} from "../lib/operations.js";
import { decodeKeyset, encodeKeyset, parseLimit } from "../lib/console-reads.js";
import {
  OfferVersionStaleError,
  QuoteInputError,
  parseQuoteDraft,
  priceOptions,
  priceQuote,
  quoteExpiry,
  catalogVersion,
  type QuoteDraft,
} from "../lib/sales/pricing.js";
import {
  dealView,
  effectiveQuoteStatus,
  isFulfillmentStep,
  leadExists,
  listLeadDeals,
  loadBundleFor,
  loadDealBundle,
  quoteView,
  type DealRow,
} from "../lib/sales/store.js";
import { INITIAL_STEPS, STEP_DEPENDENCIES, refreshOrderStatus, stepDelivery } from "../lib/sales/fulfillment.js";

const PREFIX = "/api/admin-svc";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** HIGH_RISK_OPERATIONS keys + scopes the console exchanges for the grants. */
export const SALES_STEP_UP = {
  issue: { operation: "sales.quote.issue", scope: "quote:issue" },
  authorize: { operation: "sales.order.authorize", scope: "order:authorize" },
} as const;

const RECIPIENT_KINDS = ["district", "school", "partner_beneficiary"] as const;
const ORDER_FULFILLING = ["provisioning", "active", "partially_failed"];

type Db = any;

// ── typed replies ──────────────────────────────────────────────────────

function notFound(reply: FastifyReply, code: string, message: string) {
  return reply.code(404).send({ error: "not_found", code, message });
}
function conflict(reply: FastifyReply, code: string, message: string, extra: Record<string, unknown> = {}) {
  return reply.code(409).send({ error: "conflict", code, message, ...extra });
}
function invalid(reply: FastifyReply, code: string, field: string, message: string) {
  return reply.code(422).send({ error: "validation", code, field, message });
}

const conflictError = (code: string, message: string, extra: Record<string, unknown> = {}) =>
  new OperationConflictError(message, { code, ...extra });

const UNIQUE_CONFLICTS: Record<string, { code: string; message: string }> = {
  sales_deals_one_open_per_lead_uq: { code: "deal_already_open", message: "This lead already has an open deal." },
  sales_quotes_deal_revision_uq: { code: "version_conflict", message: "Another revision was saved at the same time." },
  sales_quotes_one_accepted_per_deal_uq: { code: "quote_already_accepted", message: "This deal already has an accepted quote." },
  sales_orders_deal_uq: { code: "order_exists", message: "This deal already has an order." },
  sales_orders_quote_uq: { code: "order_exists", message: "This quote already has an order." },
};

function uniqueConflict(err: unknown): { code: string; message: string } | null {
  let cursor: any = err;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    if (cursor.code === "23505") {
      const name = cursor.constraint_name ?? cursor.constraint;
      return UNIQUE_CONFLICTS[name] ?? { code: "conflict", message: "A concurrent change conflicted with this one." };
    }
    cursor = cursor.cause;
  }
  return null;
}

// ── idempotency ────────────────────────────────────────────────────────

/** Digest of what the client asked for: route + resource + body. */
function requestDigest(route: string, body: unknown): string {
  const canonical = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(canonical)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.keys(v as Record<string, unknown>)
              .sort()
              .map((k) => [k, canonical((v as Record<string, unknown>)[k])]),
          )
        : v;
  return createHash("sha256").update(route).update("\n").update(JSON.stringify(canonical(body ?? {}))).digest("hex");
}

const replayScope = (actor: { id: string }) => `platform:${actor.id}`;

async function storedResponse(db: Db, scope: string, route: string, key: string) {
  const [row] = await db
    .select({
      body: idempotencyKeys.responseBody,
      status: idempotencyKeys.responseStatus,
      expiresAt: idempotencyKeys.expiresAt,
    })
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.tenantId, scope),
        eq(idempotencyKeys.route, route),
        eq(idempotencyKeys.idempotencyKey, key),
      ),
    )
    .limit(1);
  if (!row || new Date(row.expiresAt).getTime() <= Date.now()) return null;
  return { status: row.status as number, body: row.body as unknown };
}

/** Send a stored response: the original for the same request, 409 for a different one. */
function sendReplay(reply: FastifyReply, stored: { status: number; body: unknown }, digest: string) {
  const body = (stored.body ?? {}) as Record<string, unknown>;
  if (body._requestDigest !== digest) {
    return conflict(
      reply,
      "idempotency_key_reused",
      "This Idempotency-Key was already used for a different request.",
    );
  }
  const { _requestDigest: _ignored, ...original } = body;
  return reply.code(stored.status).send(withReplayFlag(original));
}

// ── shared mutation runner ─────────────────────────────────────────────

interface MutationOutput {
  /** The response body fields next to `operation` and `receipt`. */
  body: Record<string, unknown>;
  resourceId: string;
  resourceName: string;
  audit: { action: string; details: Record<string, unknown> };
  receiptLabel: string;
  diff?: { field: string; before: string | null; after: string | null }[];
  deliveries?: AdminOperationDelivery[];
}

interface MutationSpec {
  req: FastifyRequest;
  reply: FastifyReply;
  user: PlatformActor;
  route: string;
  digest: string;
  status: number;
  actionKey: string;
  resourceType: "sales_deal" | "sales_quote" | "sales_order";
  /** Customer tenant for tenant-scoped receipts (fulfillment); null = platform-scoped. */
  tenantId: string | null;
  reason?: string | null;
  reference?: string | null;
  operationId?: string;
  mutate: (tx: Db, ctx: { now: Date; actorName: string; operationId: string }) => Promise<MutationOutput>;
}

function makeRunner(db: Db) {
  return async function runSalesMutation(spec: MutationSpec) {
    const { req, reply, user } = spec;
    const { actor, impersonator } = operationActors(user as any);
    const names = await operationDisplayNames(db, actor, impersonator);
    const now = new Date();
    const operationId = spec.operationId ?? crypto.randomUUID();
    const respond = (out: MutationOutput, operation: AdminOperationSummary, receipt: OperationReceipt) => ({
      ...out.body,
      operation,
      receipt: toOperationReceiptWire(receipt, {
        actorDisplayName: names.actor,
        impersonatorDisplayName: names.impersonator,
        receiptPath: operation.receiptPath,
      }),
    });
    let out;
    try {
      out = await runAdminOperation<MutationOutput>(db, {
        operationId,
        actor,
        impersonator,
        tenantId: spec.tenantId,
        receiptPath: platformReceiptPath,
        capability: spec.actionKey,
        resourceType: spec.resourceType,
        resourceIdOf: (r) => r.resourceId,
        resourceNameOf: (r) => r.resourceName,
        sourceService: ADMIN_SVC_SOURCE,
        requestedAt: now,
        reason: spec.reason ?? null,
        reference: spec.reference ?? null,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) || null,
        mutate: (tx) =>
          spec.mutate(tx, { now, actorName: names.actor ?? "Unknown operator", operationId }),
        audit: (r) => r.audit,
        receipt: (r) => ({ actionLabel: r.receiptLabel, resourceName: r.resourceName, diff: r.diff ?? [] }),
        deliveries: (r) => r.deliveries ?? [],
        idempotency: {
          route: spec.route,
          key: idempotencyKeyFrom(req),
          scope: replayScope(actor),
          response: (r, operation, receipt) => ({
            status: spec.status,
            body: { ...respond(r, operation, receipt), _requestDigest: spec.digest },
          }),
        },
      });
    } catch (err) {
      if (err instanceof OperationConflictError) return sendConflict(reply, err);
      const unique = uniqueConflict(err);
      if (unique) return conflict(reply, unique.code, unique.message);
      req.log?.error?.({ err: String(err), route: spec.route }, "sales mutation failed");
      // Mutation, audit row and receipt commit together or not at all.
      return sendTemporarilyUnavailable(reply, { persisted: false });
    }
    if (out.replayed) return sendReplay(reply, out, spec.digest);
    return reply.code(spec.status).send(respond(out.result, out.operation, out.receipt));
  };
}

// ── body parsing ───────────────────────────────────────────────────────

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function optionalText(v: unknown, max: number): string | null | "invalid" {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return "invalid";
  const t = v.trim();
  if (t.length > max) return "invalid";
  return t || null;
}

function parseRecipients(v: unknown): { name: string; kind: (typeof RECIPIENT_KINDS)[number] }[] | null {
  if (!Array.isArray(v) || v.length > 20) return null;
  const out: { name: string; kind: (typeof RECIPIENT_KINDS)[number] }[] = [];
  for (const r of v) {
    if (!isRecord(r) || typeof r.name !== "string" || !r.name.trim() || r.name.trim().length > 255) return null;
    if (!(RECIPIENT_KINDS as readonly string[]).includes(String(r.kind))) return null;
    // Organizations only: nothing but a name and a kind is stored.
    out.push({ name: r.name.trim(), kind: r.kind as (typeof RECIPIENT_KINDS)[number] });
  }
  return out;
}

function newOrderReference(): string {
  return `SO-${randomBytes(5).toString("hex").toUpperCase()}`;
}

const display = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

// ── routes ─────────────────────────────────────────────────────────────

export function registerSalesRoutes(app: FastifyInstance, db: Db) {
  const runSalesMutation = makeRunner(db);

  async function viewFor(tx: Db, dealId: string, user: PlatformActor, now: Date, event?: { actor: string; action: string }) {
    const bundle = await loadDealBundle(tx, dealId);
    if (!bundle) throw new Error(`deal ${dealId} vanished`);
    return {
      bundle,
      view: await dealView(tx, bundle, user, now, event ? [{ at: now.toISOString(), actor: event.actor, event: event.action }] : []),
    };
  }

  // ── reads ────────────────────────────────────────────────────────────

  app.get(`${PREFIX}/leads/:leadId/deals`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.read");
    if (!user) return;
    const { leadId } = req.params as { leadId: string };
    const q = (req.query ?? {}) as { cursor?: string; limit?: string };
    const limit = parseLimit(q.limit, 20, 50);
    if (limit === null) return invalid(reply, "invalid_limit", "limit", "limit must be a whole number from 1 to 50");
    const after = decodeKeyset(q.cursor, (v) =>
      typeof v.t === "string" && typeof v.id === "string" && UUID_RE.test(v.id) && !Number.isNaN(Date.parse(v.t))
        ? { t: v.t, id: v.id }
        : null,
    );
    if (after === null) return invalid(reply, "invalid_cursor", "cursor", "cursor is not a cursor this list issued");
    if (!UUID_RE.test(leadId)) return notFound(reply, "lead_not_found", "lead not found");
    try {
      const lead = await leadExists(db, leadId);
      if (!lead) return notFound(reply, "lead_not_found", "lead not found");
      const now = new Date();
      const page = await listLeadDeals(db, leadId, after ?? null, limit);
      const items = [];
      for (const deal of page.rows) items.push(await dealView(db, await loadBundleFor(db, deal), user, now));
      const last = page.rows[page.rows.length - 1];
      reply.header("cache-control", "no-store");
      return {
        items,
        nextCursor:
          page.hasMore && last
            ? encodeKeyset({ t: new Date(last.createdAt).toISOString(), id: last.id })
            : null,
        limit,
        readAt: now.toISOString(),
      };
    } catch (err) {
      req.log?.error?.({ err: String(err), leadId }, "lead deals read failed");
      return sendTemporarilyUnavailable(reply);
    }
  });

  app.get(`${PREFIX}/deals/:dealId`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.read");
    if (!user) return;
    const { dealId } = req.params as { dealId: string };
    if (!UUID_RE.test(dealId)) return notFound(reply, "deal_not_found", "deal not found");
    try {
      const bundle = await loadDealBundle(db, dealId);
      if (!bundle) return notFound(reply, "deal_not_found", "deal not found");
      const now = new Date();
      reply.header("cache-control", "no-store");
      return { deal: await dealView(db, bundle, user, now), readAt: now.toISOString() };
    } catch (err) {
      req.log?.error?.({ err: String(err), dealId }, "deal read failed");
      return sendTemporarilyUnavailable(reply);
    }
  });

  app.get(`${PREFIX}/sales/price-options`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.read");
    if (!user) return;
    const items = priceOptions();
    // An empty catalog is a broken dependency, not "nothing to sell".
    if (items.length === 0) return sendTemporarilyUnavailable(reply);
    reply.header("cache-control", "no-store");
    return { items, catalogVersion: catalogVersion(), readAt: new Date().toISOString() };
  });

  // ── POST /deals ──────────────────────────────────────────────────────

  app.post(`${PREFIX}/deals`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.quote.create");
    if (!user) return;
    const body = isRecord(req.body) ? req.body : {};
    const leadId = typeof body.leadId === "string" ? body.leadId.trim() : "";
    if (!UUID_RE.test(leadId)) return invalid(reply, "invalid_lead_id", "leadId", "leadId (UUID) is required");
    const org = optionalText(body.contractingOrganization, 255);
    if (org === "invalid") return invalid(reply, "invalid_contracting_organization", "contractingOrganization", "at most 255 characters");
    const payer = optionalText(body.payer, 255);
    if (payer === "invalid") return invalid(reply, "invalid_payer", "payer", "at most 255 characters");
    let recipients: ReturnType<typeof parseRecipients> = null;
    if (body.recipients !== undefined) {
      recipients = parseRecipients(body.recipients);
      if (!recipients) {
        return invalid(reply, "invalid_recipients", "recipients", "up to 20 { name, kind: district | school | partner_beneficiary }");
      }
    }

    let lead: any;
    let openDeal: DealRow | undefined;
    try {
      lead = await leadExists(db, leadId);
      if (lead) {
        [openDeal] = await db
          .select()
          .from(salesDeals)
          .where(and(eq(salesDeals.leadId, leadId), ne(salesDeals.pipeline, "closed_lost")))
          .limit(1);
      }
    } catch (err) {
      req.log?.error?.({ err: String(err) }, "deal create pre-read failed");
      return sendTemporarilyUnavailable(reply);
    }
    if (!lead) return notFound(reply, "lead_not_found", "lead not found");
    const route = `sales.deal.create:${leadId}`;
    const digest = requestDigest(route, body);
    const key = idempotencyKeyFrom(req);
    if (key) {
      const stored = await storedResponse(db, replayScope({ id: user.sub }), route, key).catch(() => null);
      if (stored) return sendReplay(reply, stored, digest);
    }
    if (lead.status === "lost") return conflict(reply, "lead_lost", "A lost lead cannot open a deal.");
    if (openDeal) return conflict(reply, "deal_already_open", "This lead already has an open deal.", { dealId: openDeal.id });

    const organization = org ?? (lead.company?.trim() || lead.name);
    return runSalesMutation({
      req,
      reply,
      user,
      route,
      digest,
      status: 201,
      actionKey: "sales.deal.create",
      resourceType: "sales_deal",
      tenantId: null,
      mutate: async (tx, { now, actorName }) => {
        const [deal] = await tx
          .insert(salesDeals)
          .values({
            leadId,
            salesOwnerId: lead.ownerId ?? user.sub,
            contractingOrganization: organization,
            payer: payer ?? organization,
            recipients: recipients ?? [
              { name: organization, kind: lead.type === "partner" ? "partner_beneficiary" : "district" },
            ],
            pipeline: "discovery",
            createdBy: user.sub,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        const { view } = await viewFor(tx, deal.id, user, now, { actor: actorName, action: "sales.deal.opened" });
        return {
          body: { deal: view },
          resourceId: deal.id,
          resourceName: organization,
          audit: { action: "sales.deal.opened", details: { dealId: deal.id, leadId, organization } },
          receiptLabel: "Open deal",
        };
      },
    });
  });

  // ── POST /deals/:dealId/quotes ───────────────────────────────────────

  app.post(`${PREFIX}/deals/:dealId/quotes`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.quote.create");
    if (!user) return;
    const { dealId } = req.params as { dealId: string };
    if (!UUID_RE.test(dealId)) return notFound(reply, "deal_not_found", "deal not found");
    const body = isRecord(req.body) ? req.body : {};
    const expectedVersion = body.expectedVersion;
    if (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) || expectedVersion < 1) {
      return invalid(reply, "invalid_expected_version", "expectedVersion", "expectedVersion (the deal version you read) is required");
    }
    let draft: QuoteDraft;
    let priced: ReturnType<typeof priceQuote>;
    const now = new Date();
    try {
      draft = parseQuoteDraft(body);
      priced = priceQuote(draft, now);
    } catch (err) {
      if (err instanceof QuoteInputError) return invalid(reply, err.code, err.field, err.message);
      if (err instanceof OfferVersionStaleError) {
        return conflict(reply, "offer_version_stale", err.message, {
          offerId: err.offerId,
          currentVersion: err.current,
        });
      }
      throw err;
    }

    let deal: DealRow | undefined;
    try {
      [deal] = await db.select().from(salesDeals).where(eq(salesDeals.id, dealId)).limit(1);
    } catch (err) {
      req.log?.error?.({ err: String(err), dealId }, "quote create pre-read failed");
      return sendTemporarilyUnavailable(reply);
    }
    if (!deal) return notFound(reply, "deal_not_found", "deal not found");
    const route = `sales.quote.create:${dealId}`;
    const digest = requestDigest(route, body);
    const key = idempotencyKeyFrom(req);
    if (key) {
      const stored = await storedResponse(db, replayScope({ id: user.sub }), route, key).catch(() => null);
      if (stored) return sendReplay(reply, stored, digest);
    }

    return runSalesMutation({
      req,
      reply,
      user,
      route,
      digest,
      status: 201,
      actionKey: "sales.quote.create",
      resourceType: "sales_quote",
      tenantId: null,
      reference: draft.poReference,
      mutate: async (tx, { now: at, actorName }) => {
        const [locked] = await tx.select().from(salesDeals).where(eq(salesDeals.id, dealId)).for("update").limit(1);
        if (locked.pipeline === "closed_won" || locked.pipeline === "closed_lost") {
          throw conflictError("deal_closed", `The deal is ${locked.pipeline}; no new quote revision can be saved.`, {
            pipeline: locked.pipeline,
          });
        }
        if (locked.version !== expectedVersion) {
          throw conflictError("version_conflict", "The deal changed since you read it.", {
            currentVersion: locked.version,
            expectedVersion,
          });
        }
        const [{ top }] = await tx
          .select({ top: max(salesQuotes.revision) })
          .from(salesQuotes)
          .where(eq(salesQuotes.dealId, dealId));
        const previous = await tx
          .select()
          .from(salesQuotes)
          .where(and(eq(salesQuotes.dealId, dealId), inArray(salesQuotes.status, ["draft", "issued"])))
          .for("update");
        const quoteId = crypto.randomUUID();
        const revision = (top ?? 0) + 1;
        const [quote] = await tx
          .insert(salesQuotes)
          .values({
            id: quoteId,
            dealId,
            revision,
            status: "draft",
            lines: priced.lines,
            currency: priced.currency,
            totalMinor: priced.totalMinor,
            termStart: draft.termStart,
            termEnd: draft.termEnd,
            billing: draft.billing,
            netTermsDays: draft.netTermsDays,
            poReference: draft.poReference,
            validation: priced.validation,
            catalogVersion: priced.catalogVersion,
            priceDigest: priced.priceDigest,
            createdBy: user.sub,
            createdAt: at,
            updatedAt: at,
          })
          .returning();
        // A new revision supersedes every open one; an issued quote already
        // past its expiry is recorded as expired instead.
        const superseded: { id: string; revision: number; to: string }[] = [];
        for (const old of previous) {
          const to = effectiveQuoteStatus(old, at) === "expired" ? "expired" : "superseded";
          await tx
            .update(salesQuotes)
            .set(
              to === "expired"
                ? { status: "expired", expiredAt: at, updatedAt: at }
                : { status: "superseded", supersededAt: at, supersededByQuoteId: quoteId, updatedAt: at },
            )
            .where(eq(salesQuotes.id, old.id));
          superseded.push({ id: old.id, revision: old.revision, to });
        }
        await tx
          .update(salesDeals)
          .set({ version: locked.version + 1, pipeline: "quoting", updatedAt: at })
          .where(eq(salesDeals.id, dealId));
        const { view } = await viewFor(tx, dealId, user, at, { actor: actorName, action: "sales.quote.revision_saved" });
        return {
          body: { deal: view, quote: quoteView(quote, at) },
          resourceId: quote.id,
          resourceName: `${locked.contractingOrganization} — quote r${revision}`,
          audit: {
            action: "sales.quote.revision_saved",
            details: {
              dealId,
              revision,
              totalMinor: priced.totalMinor,
              currency: priced.currency,
              catalogVersion: priced.catalogVersion,
              priceDigest: priced.priceDigest,
              validationOk: priced.validation.ok,
              superseded,
            },
          },
          receiptLabel: "Save quote revision",
          diff: [
            { field: "revision", before: display(top), after: String(revision) },
            { field: "totalMinor", before: null, after: String(priced.totalMinor) },
          ],
        };
      },
    });
  });

  // ── POST /quotes/:quoteId/issue ──────────────────────────────────────

  app.post(`${PREFIX}/quotes/:quoteId/issue`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.quote.issue");
    if (!user) return;
    const { quoteId } = req.params as { quoteId: string };
    if (!UUID_RE.test(quoteId)) return notFound(reply, "quote_not_found", "quote not found");
    const body = isRecord(req.body) ? req.body : {};
    if (body.expectedVersion !== undefined && (typeof body.expectedVersion !== "number" || !Number.isInteger(body.expectedVersion))) {
      return invalid(reply, "invalid_expected_version", "expectedVersion", "expectedVersion must be an integer");
    }
    let quote: any;
    let deal: DealRow | undefined;
    try {
      [quote] = await db.select().from(salesQuotes).where(eq(salesQuotes.id, quoteId)).limit(1);
      if (quote) [deal] = await db.select().from(salesDeals).where(eq(salesDeals.id, quote.dealId)).limit(1);
    } catch (err) {
      req.log?.error?.({ err: String(err), quoteId }, "quote issue pre-read failed");
      return sendTemporarilyUnavailable(reply);
    }
    if (!quote || !deal) return notFound(reply, "quote_not_found", "quote not found");
    const route = `sales.quote.issue:${quoteId}`;
    const digest = requestDigest(route, body);
    const key = idempotencyKeyFrom(req);
    if (key) {
      const stored = await storedResponse(db, replayScope({ id: user.sub }), route, key).catch(() => null);
      if (stored) return sendReplay(reply, stored, digest);
    }

    // ── state + validation (before step-up, so a refusal never burns a grant)
    const now = new Date();
    const status = effectiveQuoteStatus(quote, now);
    if (status !== "draft") return conflict(reply, "quote_not_draft", `Quote r${quote.revision} is ${status}; only a draft can be issued.`, { status });
    if (deal.pipeline === "closed_won" || deal.pipeline === "closed_lost") {
      return conflict(reply, "deal_closed", `The deal is ${deal.pipeline}.`, { pipeline: deal.pipeline });
    }
    if (body.expectedVersion !== undefined && body.expectedVersion !== deal.version) {
      return conflict(reply, "version_conflict", "The deal changed since you read it.", { currentVersion: deal.version });
    }
    const stored = (quote.validation ?? {}) as { ok?: boolean; issues?: unknown[]; requiresApproval?: boolean };
    if (stored.ok !== true) return conflict(reply, "quote_not_valid", "This revision did not pass server validation.", { issues: stored.issues ?? [] });
    if (stored.requiresApproval === true) return conflict(reply, "quote_requires_approval", "This revision needs approval before it can be issued.");
    // Re-price against the catalog as it is now: a draft priced on an older
    // catalog, or whose term no longer validates, is never issued as-is.
    try {
      const lines = (quote.lines as Array<{ offerId: string; offerVersion: string; seats: number }>).map((l) => ({
        offerId: l.offerId,
        offerVersion: l.offerVersion,
        seats: l.seats,
      }));
      const repriced = priceQuote(
        {
          lines,
          termStart: String(quote.termStart).slice(0, 10),
          termEnd: String(quote.termEnd).slice(0, 10),
          billing: quote.billing,
          netTermsDays: quote.netTermsDays ?? null,
          poReference: quote.poReference ?? null,
        },
        now,
      );
      if (!repriced.validation.ok) {
        return conflict(reply, "quote_not_valid", "This revision no longer passes server validation; save a new revision.", {
          issues: repriced.validation.issues,
        });
      }
      if (repriced.priceDigest !== quote.priceDigest) {
        return conflict(reply, "quote_validation_stale", "Prices changed since this revision was saved; save a new revision.", {
          catalogVersion: repriced.catalogVersion,
        });
      }
    } catch (err) {
      if (err instanceof OfferVersionStaleError || err instanceof QuoteInputError) {
        return conflict(reply, "quote_validation_stale", "The catalog changed since this revision was saved; save a new revision.", {
          catalogVersion: catalogVersion(),
        });
      }
      throw err;
    }

    // ── server-side step-up ─────────────────────────────────────────────
    if (!(await verifyStepUpViaIdentity(req, SALES_STEP_UP.issue.scope))) {
      return sendStepUpRequired(reply, SALES_STEP_UP.issue.scope, SALES_STEP_UP.issue.operation);
    }

    return runSalesMutation({
      req,
      reply,
      user,
      route,
      digest,
      status: 200,
      actionKey: "sales.quote.issue",
      resourceType: "sales_quote",
      tenantId: null,
      reference: quote.poReference ?? null,
      mutate: async (tx, { now: at, actorName }) => {
        const [lockedDeal] = await tx.select().from(salesDeals).where(eq(salesDeals.id, deal!.id)).for("update").limit(1);
        const [locked] = await tx.select().from(salesQuotes).where(eq(salesQuotes.id, quoteId)).for("update").limit(1);
        if (locked.status !== "draft") {
          throw conflictError("quote_not_draft", `Quote r${locked.revision} is ${locked.status}.`, { status: locked.status });
        }
        const expiresAt = quoteExpiry(at);
        const [issued] = await tx
          .update(salesQuotes)
          .set({ status: "issued", issuedAt: at, issuedBy: user.sub, expiresAt, updatedAt: at })
          .where(eq(salesQuotes.id, quoteId))
          .returning();
        await tx
          .update(salesDeals)
          .set({ version: lockedDeal.version + 1, pipeline: "negotiation", updatedAt: at })
          .where(eq(salesDeals.id, lockedDeal.id));
        const { view } = await viewFor(tx, lockedDeal.id, user, at, { actor: actorName, action: "sales.quote.issued" });
        return {
          body: { deal: view, quote: quoteView(issued, at) },
          resourceId: quoteId,
          resourceName: `${lockedDeal.contractingOrganization} — quote r${issued.revision}`,
          audit: {
            action: "sales.quote.issued",
            details: {
              dealId: lockedDeal.id,
              revision: issued.revision,
              totalMinor: Number(issued.totalMinor),
              currency: issued.currency,
              priceDigest: issued.priceDigest,
              expiresAt: expiresAt.toISOString(),
            },
          },
          receiptLabel: "Issue quote",
          diff: [{ field: "status", before: "draft", after: "issued" }],
        };
      },
    });
  });

  // ── POST /quotes/:quoteId/accept ─────────────────────────────────────

  app.post(`${PREFIX}/quotes/:quoteId/accept`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.order.create");
    if (!user) return;
    const { quoteId } = req.params as { quoteId: string };
    if (!UUID_RE.test(quoteId)) return notFound(reply, "quote_not_found", "quote not found");
    const body = isRecord(req.body) ? req.body : {};
    const signatory = optionalText(body.customerSignatory, 255);
    if (signatory === "invalid" || signatory === null) {
      return invalid(reply, "customer_signatory_required", "customerSignatory", "the customer's signatory (1–255 characters) is required");
    }
    const acceptanceReference = optionalText(body.acceptanceReference, 128);
    if (acceptanceReference === "invalid") {
      return invalid(reply, "invalid_acceptance_reference", "acceptanceReference", "at most 128 characters");
    }
    let quote: any;
    let deal: DealRow | undefined;
    let existingOrder: any;
    try {
      [quote] = await db.select().from(salesQuotes).where(eq(salesQuotes.id, quoteId)).limit(1);
      if (quote) {
        [deal] = await db.select().from(salesDeals).where(eq(salesDeals.id, quote.dealId)).limit(1);
        [existingOrder] = await db.select({ id: salesOrders.id }).from(salesOrders).where(eq(salesOrders.dealId, quote.dealId)).limit(1);
      }
    } catch (err) {
      req.log?.error?.({ err: String(err), quoteId }, "quote accept pre-read failed");
      return sendTemporarilyUnavailable(reply);
    }
    if (!quote || !deal) return notFound(reply, "quote_not_found", "quote not found");
    const route = `sales.quote.accept:${quoteId}`;
    const digest = requestDigest(route, body);
    const key = idempotencyKeyFrom(req);
    if (key) {
      const stored = await storedResponse(db, replayScope({ id: user.sub }), route, key).catch(() => null);
      if (stored) return sendReplay(reply, stored, digest);
    }
    const now = new Date();
    const status = effectiveQuoteStatus(quote, now);
    if (existingOrder) return conflict(reply, "order_exists", "This deal already has an order.", { orderId: existingOrder.id });
    if (status !== "issued") {
      const code =
        status === "expired" ? "quote_expired" : status === "superseded" ? "quote_superseded" : status === "accepted" ? "quote_already_accepted" : "quote_not_issued";
      return conflict(reply, code, `Quote r${quote.revision} is ${status}; only an issued, unexpired quote can be accepted.`, { status });
    }

    return runSalesMutation({
      req,
      reply,
      user,
      route,
      digest,
      status: 201,
      actionKey: "sales.order.create",
      resourceType: "sales_order",
      tenantId: null,
      reference: acceptanceReference,
      mutate: async (tx, { now: at, actorName }) => {
        const [lockedDeal] = await tx.select().from(salesDeals).where(eq(salesDeals.id, deal!.id)).for("update").limit(1);
        const [locked] = await tx.select().from(salesQuotes).where(eq(salesQuotes.id, quoteId)).for("update").limit(1);
        const lockedStatus = effectiveQuoteStatus(locked, at);
        if (lockedStatus !== "issued") {
          throw conflictError(lockedStatus === "expired" ? "quote_expired" : "quote_not_issued", `Quote r${locked.revision} is ${lockedStatus}.`, {
            status: lockedStatus,
          });
        }
        const [accepted] = await tx
          .update(salesQuotes)
          .set({
            status: "accepted",
            acceptedAt: at,
            acceptedBy: user.sub,
            customerSignatory: signatory,
            acceptanceReference,
            updatedAt: at,
          })
          .where(eq(salesQuotes.id, quoteId))
          .returning();
        const lines = accepted.lines as Array<{ seats: number; unitMinor: number }>;
        const [order] = await tx
          .insert(salesOrders)
          .values({
            reference: newOrderReference(),
            dealId: lockedDeal.id,
            quoteId,
            status: "pending",
            seats: lines.reduce((s, l) => s + l.seats, 0),
            unitMinor: lines[0]?.unitMinor ?? 0,
            currency: accepted.currency,
            totalMinor: Number(accepted.totalMinor),
            termStart: String(accepted.termStart).slice(0, 10),
            termEnd: String(accepted.termEnd).slice(0, 10),
            billing: accepted.billing,
            createdBy: user.sub,
            createdAt: at,
            updatedAt: at,
          })
          .returning();
        await tx
          .update(salesDeals)
          .set({ version: lockedDeal.version + 1, pipeline: "closed_won", updatedAt: at })
          .where(eq(salesDeals.id, lockedDeal.id));
        const { view } = await viewFor(tx, lockedDeal.id, user, at, { actor: actorName, action: "sales.order.opened" });
        return {
          body: { deal: view, quote: quoteView(accepted, at), order: view.order },
          resourceId: order.id,
          resourceName: `Order ${order.reference}`,
          audit: {
            action: "sales.order.opened",
            details: {
              dealId: lockedDeal.id,
              quoteId,
              revision: accepted.revision,
              orderReference: order.reference,
              seats: order.seats,
              totalMinor: Number(order.totalMinor),
              currency: order.currency,
              acceptanceReference,
            },
          },
          receiptLabel: "Record quote acceptance and open order",
          diff: [
            { field: "quote.status", before: "issued", after: "accepted" },
            { field: "order.status", before: null, after: "pending" },
          ],
        };
      },
    });
  });

  // ── POST /orders/:orderId/authorize ──────────────────────────────────

  app.post(`${PREFIX}/orders/:orderId/authorize`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.order.authorize");
    if (!user) return;
    const { orderId } = req.params as { orderId: string };
    if (!UUID_RE.test(orderId)) return notFound(reply, "order_not_found", "order not found");
    const body = isRecord(req.body) ? req.body : {};
    const kind = body.kind;
    if (kind !== "payment" && kind !== "net_terms") {
      return invalid(reply, "invalid_authorization_kind", "kind", 'kind must be "payment" (payment confirmed) or "net_terms" (approved net terms)');
    }
    const reference = optionalText(body.reference, 128);
    if (reference === "invalid" || reference === null) {
      return invalid(reply, "reference_required", "reference", "a payment or approval reference (1–128 characters) is required");
    }
    const note = optionalText(body.note, 1000);
    if (note === "invalid") return invalid(reply, "invalid_note", "note", "at most 1000 characters");
    let order: any;
    try {
      [order] = await db.select().from(salesOrders).where(eq(salesOrders.id, orderId)).limit(1);
    } catch (err) {
      req.log?.error?.({ err: String(err), orderId }, "order authorize pre-read failed");
      return sendTemporarilyUnavailable(reply);
    }
    if (!order) return notFound(reply, "order_not_found", "order not found");
    const route = `sales.order.authorize:${orderId}`;
    const digest = requestDigest(route, body);
    const key = idempotencyKeyFrom(req);
    if (key) {
      const stored = await storedResponse(db, replayScope({ id: user.sub }), route, key).catch(() => null);
      if (stored) return sendReplay(reply, stored, digest);
    }
    if (order.status !== "pending") {
      return conflict(reply, "order_not_pending", `Order ${order.reference} is ${order.status}; only a pending order can be authorized.`, {
        status: order.status,
      });
    }
    if (kind === "net_terms" && order.billing !== "invoice_net_terms") {
      return invalid(reply, "authorization_kind_mismatch", "kind", "net terms can only authorize an order quoted for invoice billing");
    }

    if (!(await verifyStepUpViaIdentity(req, SALES_STEP_UP.authorize.scope))) {
      return sendStepUpRequired(reply, SALES_STEP_UP.authorize.scope, SALES_STEP_UP.authorize.operation);
    }

    return runSalesMutation({
      req,
      reply,
      user,
      route,
      digest,
      status: 200,
      actionKey: "sales.order.authorize",
      resourceType: "sales_order",
      tenantId: null,
      reason: note,
      reference,
      mutate: async (tx, { now: at, actorName }) => {
        const [locked] = await tx.select().from(salesOrders).where(eq(salesOrders.id, orderId)).for("update").limit(1);
        if (locked.status !== "pending") {
          throw conflictError("order_not_pending", `Order ${locked.reference} is ${locked.status}.`, { status: locked.status });
        }
        await tx
          .update(salesOrders)
          .set({
            status: "commercially_authorized",
            authorizationKind: kind,
            authorizedAt: at,
            authorizedBy: user.sub,
            authorizationReference: reference,
            authorizationNote: note,
            version: locked.version + 1,
            updatedAt: at,
          })
          .where(eq(salesOrders.id, orderId));
        const { view } = await viewFor(tx, locked.dealId, user, at, { actor: actorName, action: "sales.order.authorized" });
        return {
          body: { deal: view, order: view.order },
          resourceId: orderId,
          resourceName: `Order ${locked.reference}`,
          audit: {
            action: "sales.order.authorized",
            details: { dealId: locked.dealId, orderReference: locked.reference, kind, reference, totalMinor: Number(locked.totalMinor) },
          },
          receiptLabel: kind === "payment" ? "Authorize order: payment confirmed" : "Authorize order: net terms approved",
          diff: [{ field: "status", before: "pending", after: "commercially_authorized" }],
        };
      },
    });
  });

  // ── POST /orders/:orderId/fulfillment ────────────────────────────────

  app.post(`${PREFIX}/orders/:orderId/fulfillment`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.fulfillment.request");
    if (!user) return;
    const { orderId } = req.params as { orderId: string };
    if (!UUID_RE.test(orderId)) return notFound(reply, "order_not_found", "order not found");
    const body = isRecord(req.body) ? req.body : {};
    const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
    if (!UUID_RE.test(tenantId)) {
      return invalid(reply, "invalid_tenant_id", "tenantId", "tenantId (the provisioned customer tenant's UUID) is required");
    }
    let order: any;
    let tenant: any;
    let activeContract: any;
    let pool: any;
    try {
      [order] = await db.select().from(salesOrders).where(eq(salesOrders.id, orderId)).limit(1);
      [tenant] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
      [activeContract] = await db
        .select({ id: enterpriseContracts.id })
        .from(enterpriseContracts)
        .where(and(eq(enterpriseContracts.tenantId, tenantId), inArray(enterpriseContracts.status, ["active", "pilot", "grace"])))
        .limit(1);
      [pool] = await db.select({ total: seatPools.total }).from(seatPools).where(eq(seatPools.tenantId, tenantId)).limit(1);
    } catch (err) {
      req.log?.error?.({ err: String(err), orderId }, "fulfillment request pre-read failed");
      return sendTemporarilyUnavailable(reply);
    }
    if (!order) return notFound(reply, "order_not_found", "order not found");
    const route = `sales.fulfillment.request:${orderId}`;
    const digest = requestDigest(route, body);
    const key = idempotencyKeyFrom(req);
    if (key) {
      const stored = await storedResponse(db, replayScope({ id: user.sub }), route, key).catch(() => null);
      if (stored) return sendReplay(reply, stored, digest);
    }
    if (order.status === "pending") {
      return conflict(reply, "order_not_authorized", `Order ${order.reference} has no commercial authorization; nothing is provisioned before it.`, {
        status: order.status,
      });
    }
    if (ORDER_FULFILLING.includes(order.status)) {
      return conflict(reply, "fulfillment_already_requested", `Fulfillment of order ${order.reference} was already requested.`, {
        status: order.status,
      });
    }
    if (order.status !== "commercially_authorized") {
      return conflict(reply, "order_not_fulfillable", `Order ${order.reference} is ${order.status}.`, { status: order.status });
    }
    if (!tenant) return invalid(reply, "unknown_tenant", "tenantId", "no tenant has this id; provision the customer tenant first");
    if (activeContract || (pool && pool.total > 0)) {
      return conflict(
        reply,
        "tenant_already_contracted",
        "The tenant already has an enterprise contract or seat capacity; expansion and renewal orders are not supported yet.",
        { contractId: activeContract?.id ?? null, seatPoolTotal: pool?.total ?? null },
      );
    }

    return runSalesMutation({
      req,
      reply,
      user,
      route,
      digest,
      status: 202,
      actionKey: "sales.fulfillment.request",
      resourceType: "sales_order",
      // Tenant-scoped: the customer sees their order being provisioned,
      // and the receipt carries the queued deliveries.
      tenantId,
      reference: order.reference,
      mutate: async (tx, { now: at, actorName, operationId }) => {
        const [locked] = await tx.select().from(salesOrders).where(eq(salesOrders.id, orderId)).for("update").limit(1);
        if (locked.status !== "commercially_authorized" || !locked.authorizedAt) {
          throw conflictError("order_not_authorized", `Order ${locked.reference} is ${locked.status}.`, { status: locked.status });
        }
        await tx
          .update(salesOrders)
          .set({
            status: "provisioning",
            customerTenantId: tenantId,
            fulfillmentRequestedAt: at,
            fulfillmentRequestedBy: user.sub,
            fulfillmentOperationId: operationId,
            version: locked.version + 1,
            updatedAt: at,
          })
          .where(eq(salesOrders.id, orderId));
        await tx.insert(salesFulfillmentSteps).values(
          SALES_FULFILLMENT_STEPS.map((step) => ({
            orderId,
            step,
            state: "pending",
            generation: 1,
            createdAt: at,
            updatedAt: at,
          })),
        );
        const { view } = await viewFor(tx, locked.dealId, user, at, { actor: actorName, action: "sales.fulfillment.requested" });
        return {
          body: { deal: view, order: view.order },
          resourceId: orderId,
          resourceName: `Order ${locked.reference}`,
          audit: {
            action: "sales.fulfillment.requested",
            details: { dealId: locked.dealId, orderReference: locked.reference, tenantId, steps: [...SALES_FULFILLMENT_STEPS] },
          },
          receiptLabel: "Request order fulfillment",
          diff: [
            { field: "status", before: "commercially_authorized", after: "provisioning" },
            { field: "customerTenantId", before: null, after: tenantId },
          ],
          deliveries: INITIAL_STEPS.map((step) => stepDelivery({ orderId, step, generation: 1, operationId })),
        };
      },
    });
  });

  // ── POST /orders/:orderId/fulfillment/retry ──────────────────────────

  app.post(`${PREFIX}/orders/:orderId/fulfillment/retry`, async (req, reply) => {
    const user = await requireCapability(req, reply, "sales.fulfillment.retry");
    if (!user) return;
    const { orderId } = req.params as { orderId: string };
    if (!UUID_RE.test(orderId)) return notFound(reply, "order_not_found", "order not found");
    const body = isRecord(req.body) ? req.body : {};
    const step = body.step;
    if (!isFulfillmentStep(step)) {
      return invalid(reply, "invalid_step", "step", `step must be one of ${SALES_FULFILLMENT_STEPS.join(", ")}`);
    }
    let order: any;
    let steps: any[] = [];
    try {
      [order] = await db.select().from(salesOrders).where(eq(salesOrders.id, orderId)).limit(1);
      if (order) steps = await db.select().from(salesFulfillmentSteps).where(eq(salesFulfillmentSteps.orderId, orderId));
    } catch (err) {
      req.log?.error?.({ err: String(err), orderId }, "fulfillment retry pre-read failed");
      return sendTemporarilyUnavailable(reply);
    }
    if (!order) return notFound(reply, "order_not_found", "order not found");
    const route = `sales.fulfillment.retry:${orderId}:${step}`;
    const digest = requestDigest(route, body);
    const key = idempotencyKeyFrom(req);
    if (key) {
      const stored = await storedResponse(db, replayScope({ id: user.sub }), route, key).catch(() => null);
      if (stored) return sendReplay(reply, stored, digest);
    }
    const row = steps.find((s) => s.step === step);
    if (!row) return conflict(reply, "fulfillment_not_requested", `Fulfillment of order ${order.reference} has not been requested.`);
    if (row.state !== "failed") return conflict(reply, "step_not_failed", `The ${step} step is ${row.state}; only a failed step can be retried.`, { state: row.state });
    if (!row.retryable) return conflict(reply, "step_not_retryable", `The ${step} step failed permanently (${row.errorCode ?? "unknown"}).`, { errorCode: row.errorCode });
    const done = new Set(steps.filter((s) => s.state === "done").map((s) => s.step));
    const waitingFor = STEP_DEPENDENCIES[step].filter((d) => !done.has(d));
    if (waitingFor.length) return conflict(reply, "step_blocked", `The ${step} step waits for ${waitingFor.join(", ")}.`, { waitingFor });

    return runSalesMutation({
      req,
      reply,
      user,
      route,
      digest,
      status: 202,
      actionKey: "sales.fulfillment.retry",
      resourceType: "sales_order",
      tenantId: order.customerTenantId,
      reference: order.reference,
      mutate: async (tx, { now: at, actorName, operationId }) => {
        const [locked] = await tx
          .select()
          .from(salesFulfillmentSteps)
          .where(and(eq(salesFulfillmentSteps.orderId, orderId), eq(salesFulfillmentSteps.step, step)))
          .for("update")
          .limit(1);
        if (locked.state !== "failed" || !locked.retryable) {
          throw conflictError("step_not_failed", `The ${step} step is ${locked.state}.`, { state: locked.state });
        }
        const generation = locked.generation + 1;
        await tx
          .update(salesFulfillmentSteps)
          .set({ state: "pending", generation, attempts: 0, errorCode: null, lastError: null, retryable: false, updatedAt: at })
          .where(eq(salesFulfillmentSteps.id, locked.id));
        await refreshOrderStatus(tx, orderId, at);
        const { view } = await viewFor(tx, order.dealId, user, at, { actor: actorName, action: "sales.fulfillment.retried" });
        return {
          body: { deal: view, order: view.order },
          resourceId: orderId,
          resourceName: `Order ${order.reference}`,
          audit: {
            action: "sales.fulfillment.retried",
            details: {
              dealId: order.dealId,
              orderReference: order.reference,
              step,
              generation,
              previousError: locked.errorCode ?? null,
            },
          },
          receiptLabel: `Retry fulfillment step: ${step}`,
          diff: [{ field: `fulfillment.${step}`, before: "failed", after: "pending" }],
          deliveries: [stepDelivery({ orderId, step, generation, operationId })],
        };
      },
    });
  });
}
