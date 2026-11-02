import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  bigint,
  text,
  date,
  jsonb,
  boolean,
  index,
  uniqueIndex,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { leadSubmissions } from "./admin.js";
import { tenants } from "./tenants.js";
import { enterpriseContracts } from "./learner-billing.js";

/**
 * RT-08 sales workflow (migrations 0377, 0378):
 *
 *   lead → deal → versioned quote → acceptance → order
 *        → commercial authorization → idempotent fulfillment steps
 *
 * Five things stay separate on purpose: the CRM lead status
 * (`lead_submissions.status`, "won" included), quote issue/acceptance
 * (`sales_quotes.status`), commercial authorization (`sales_orders.
 * authorization_*`), fulfillment (`sales_fulfillment_steps`) and activation
 * (`sales_orders.status = 'active'`). Nothing here writes the lead status.
 *
 * No learner data is stored: partner inventory is read as counts from the
 * seat pool at request time.
 */

export const SALES_DEAL_PIPELINES = [
  "discovery",
  "quoting",
  "negotiation",
  "closed_won",
  "closed_lost",
] as const;
export type SalesDealPipeline = (typeof SALES_DEAL_PIPELINES)[number];

export const SALES_QUOTE_STATUSES = ["draft", "issued", "accepted", "superseded", "expired"] as const;
export type SalesQuoteStatus = (typeof SALES_QUOTE_STATUSES)[number];

export const SALES_ORDER_STATUSES = [
  "pending",
  "commercially_authorized",
  "provisioning",
  "active",
  "partially_failed",
  "suspended",
  "expired",
  "cancelled",
] as const;
export type SalesOrderStatus = (typeof SALES_ORDER_STATUSES)[number];

export const SALES_ORDER_KINDS = ["new", "expansion", "renewal"] as const;
export type SalesOrderKind = (typeof SALES_ORDER_KINDS)[number];

export const SALES_FULFILLMENT_STEPS = [
  "contract",
  "collaboration_limits",
  "seat_pool",
  "entitlements",
  "deployment",
] as const;
export type SalesFulfillmentStep = (typeof SALES_FULFILLMENT_STEPS)[number];

export const SALES_FULFILLMENT_STATES = ["pending", "done", "failed"] as const;
export type SalesFulfillmentState = (typeof SALES_FULFILLMENT_STATES)[number];

/** A deal opened from a lead. `version` is the optimistic-concurrency token
 *  every deal-scoped write (quote revisions) must present. */
export const salesDeals = pgTable(
  "sales_deals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    leadId: uuid("lead_id")
      .references(() => leadSubmissions.id, { onDelete: "restrict" })
      .notNull(),
    version: integer("version").default(1).notNull(),
    salesOwnerId: varchar("sales_owner_id", { length: 255 }),
    contractingOrganization: varchar("contracting_organization", { length: 255 }).notNull(),
    payer: varchar("payer", { length: 255 }).notNull(),
    /** [{ name, kind: district | school | partner_beneficiary }] — organizations, never learners. */
    recipients: jsonb("recipients").default([]).notNull(),
    pipeline: varchar("pipeline", { length: 20 }).default("discovery").notNull(),
    /** new | expansion | renewal; expansion/renewal name their base order. */
    kind: varchar("kind", { length: 16 }).default("new").notNull(),
    /** FK to sales_orders (added in 0378). */
    baseOrderId: uuid("base_order_id"),
    lostReason: text("lost_reason"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedBy: varchar("closed_by", { length: 128 }),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sales_deals_one_open_per_lead_uq")
      .on(t.leadId)
      .where(sql`"pipeline" NOT IN ('closed_won', 'closed_lost')`),
    index("idx_sales_deals_lead_created").on(t.leadId, t.createdAt, t.id),
    check(
      "sales_deals_pipeline_check",
      sql`"pipeline" IN ('discovery', 'quoting', 'negotiation', 'closed_won', 'closed_lost')`,
    ),
    check("sales_deals_version_check", sql`"version" >= 1`),
    check("sales_deals_kind_check", sql`"kind" IN ('new', 'expansion', 'renewal')`),
    check("sales_deals_base_order_check", sql`("kind" = 'new') = ("base_order_id" IS NULL)`),
    check("sales_deals_lost_reason_check", sql`("pipeline" = 'closed_lost') = ("lost_reason" IS NOT NULL)`),
  ],
);

/**
 * One quote revision. Priced by the server from the plan catalog when the
 * revision is saved; a database trigger refuses any change to the priced
 * content once the status leaves `draft`, and only the transitions
 * draft → issued | superseded and issued → accepted | superseded | expired.
 */
export const salesQuotes = pgTable(
  "sales_quotes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dealId: uuid("deal_id")
      .references(() => salesDeals.id, { onDelete: "restrict" })
      .notNull(),
    revision: integer("revision").notNull(),
    status: varchar("status", { length: 16 }).default("draft").notNull(),
    /** [{ offerId, offerVersion, label, seats, unitMinor, termMonths, discountMinor, totalMinor }] */
    lines: jsonb("lines").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
    termStart: date("term_start").notNull(),
    termEnd: date("term_end").notNull(),
    billing: varchar("billing", { length: 20 }).notNull(),
    netTermsDays: integer("net_terms_days"),
    poReference: varchar("po_reference", { length: 128 }),
    /** Per-learner collaboration limits the contract is provisioned with:
     *  { parentsPerLearner, caregiversPerLearner, parentInvitedTherapistsPerLearner,
     *    parentInvitedTeachersPerLearner, districtAssignedTeachers, districtAssignedTherapists, source }. */
    collaborationLimits: jsonb("collaboration_limits").notNull(),
    /** { ok, issues: [{code, message}], requiresApproval } as computed by the server. */
    validation: jsonb("validation").notNull(),
    catalogVersion: varchar("catalog_version", { length: 40 }).notNull(),
    /** sha256 over the priced content; frozen at issue. */
    priceDigest: varchar("price_digest", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    issuedBy: varchar("issued_by", { length: 128 }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedBy: varchar("accepted_by", { length: 128 }),
    customerSignatory: varchar("customer_signatory", { length: 255 }),
    acceptanceReference: varchar("acceptance_reference", { length: 128 }),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    supersededByQuoteId: uuid("superseded_by_quote_id"),
    expiredAt: timestamp("expired_at", { withTimezone: true }),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sales_quotes_deal_revision_uq").on(t.dealId, t.revision),
    uniqueIndex("sales_quotes_one_accepted_per_deal_uq")
      .on(t.dealId)
      .where(sql`"status" = 'accepted'`),
    check(
      "sales_quotes_status_check",
      sql`"status" IN ('draft', 'issued', 'accepted', 'superseded', 'expired')`,
    ),
    check("sales_quotes_billing_check", sql`"billing" IN ('card', 'invoice_net_terms')`),
    check(
      "sales_quotes_net_terms_check",
      sql`("billing" = 'invoice_net_terms') = ("net_terms_days" IS NOT NULL)`,
    ),
    check("sales_quotes_term_check", sql`"term_end" > "term_start"`),
    check("sales_quotes_revision_check", sql`"revision" >= 1`),
  ],
);

/**
 * The order an accepted quote opens. Its status can pass `pending` only
 * with a recorded commercial authorization (CHECK constraint), so no
 * fulfillment can start from a CRM "won" or an accepted quote alone.
 */
export const salesOrders = pgTable(
  "sales_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reference: varchar("reference", { length: 32 }).notNull(),
    dealId: uuid("deal_id")
      .references(() => salesDeals.id, { onDelete: "restrict" })
      .notNull(),
    quoteId: uuid("quote_id")
      .references(() => salesQuotes.id, { onDelete: "restrict" })
      .notNull(),
    status: varchar("status", { length: 24 }).default("pending").notNull(),
    kind: varchar("kind", { length: 16 }).default("new").notNull(),
    baseOrderId: uuid("base_order_id").references((): AnyPgColumn => salesOrders.id),
    seats: integer("seats").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
    unitMinor: integer("unit_minor").notNull(),
    termStart: date("term_start").notNull(),
    termEnd: date("term_end").notNull(),
    billing: varchar("billing", { length: 20 }).notNull(),
    collaborationLimits: jsonb("collaboration_limits").notNull(),
    authorizationKind: varchar("authorization_kind", { length: 16 }),
    /** attestation (Finance's reference) | stripe_invoice (verified against `invoices`). */
    authorizationEvidence: varchar("authorization_evidence", { length: 32 }),
    authorizedAt: timestamp("authorized_at", { withTimezone: true }),
    authorizedBy: varchar("authorized_by", { length: 128 }),
    authorizationReference: varchar("authorization_reference", { length: 128 }),
    authorizationNote: text("authorization_note"),
    customerTenantId: uuid("customer_tenant_id").references(() => tenants.id),
    /** True when this order's contract step created the customer tenant. */
    customerTenantCreated: boolean("customer_tenant_created").default(false).notNull(),
    /** The tenant to create for a new customer: { name, type, firstAdmin: { name, email } }. */
    newTenant: jsonb("new_tenant"),
    enterpriseContractId: uuid("enterprise_contract_id").references(() => enterpriseContracts.id),
    fulfillmentRequestedAt: timestamp("fulfillment_requested_at", { withTimezone: true }),
    fulfillmentRequestedBy: varchar("fulfillment_requested_by", { length: 128 }),
    fulfillmentOperationId: varchar("fulfillment_operation_id", { length: 128 }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: varchar("cancelled_by", { length: 128 }),
    cancelReason: text("cancel_reason"),
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    suspendedBy: varchar("suspended_by", { length: 128 }),
    suspensionReason: text("suspension_reason"),
    resumedAt: timestamp("resumed_at", { withTimezone: true }),
    version: integer("version").default(1).notNull(),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sales_orders_reference_uq").on(t.reference),
    uniqueIndex("sales_orders_deal_uq").on(t.dealId),
    uniqueIndex("sales_orders_quote_uq").on(t.quoteId),
    index("idx_sales_orders_customer_tenant").on(t.customerTenantId),
    check(
      "sales_orders_status_check",
      sql`"status" IN ('pending', 'commercially_authorized', 'provisioning', 'active', 'partially_failed', 'suspended', 'expired', 'cancelled')`,
    ),
    check(
      "sales_orders_authorization_kind_check",
      sql`"authorization_kind" IS NULL OR "authorization_kind" IN ('payment', 'net_terms')`,
    ),
    check(
      "sales_orders_authorization_pair_check",
      sql`("authorization_kind" IS NULL) = ("authorized_at" IS NULL)`,
    ),
    check(
      "sales_orders_authorized_before_fulfillment_check",
      sql`"status" IN ('pending', 'cancelled', 'expired') OR "authorized_at" IS NOT NULL`,
    ),
    check("sales_orders_seats_check", sql`"seats" > 0`),
    check("sales_orders_kind_check", sql`"kind" IN ('new', 'expansion', 'renewal')`),
    check("sales_orders_base_order_check", sql`("kind" = 'new') = ("base_order_id" IS NULL)`),
    check(
      "sales_orders_authorization_evidence_check",
      sql`"authorization_evidence" IS NULL OR "authorization_evidence" IN ('attestation', 'stripe_invoice')`,
    ),
  ],
);

/**
 * One row per (order, step). Each step records its own state and outcome;
 * `generation` increments on every operator retry and keys the outbox row,
 * so a retry re-runs exactly that step and nothing else. An INSERT is
 * refused by trigger unless the order carries a commercial authorization.
 */
export const salesFulfillmentSteps = pgTable(
  "sales_fulfillment_steps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .references(() => salesOrders.id, { onDelete: "restrict" })
      .notNull(),
    step: varchar("step", { length: 32 }).notNull(),
    state: varchar("state", { length: 16 }).default("pending").notNull(),
    generation: integer("generation").default(1).notNull(),
    attempts: integer("attempts").default(0).notNull(),
    errorCode: varchar("error_code", { length: 64 }),
    lastError: text("last_error"),
    retryable: boolean("retryable").default(false).notNull(),
    outcome: jsonb("outcome").default({}).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sales_fulfillment_steps_order_step_uq").on(t.orderId, t.step),
    check(
      "sales_fulfillment_steps_step_check",
      sql`"step" IN ('contract', 'collaboration_limits', 'seat_pool', 'entitlements', 'deployment')`,
    ),
    check("sales_fulfillment_steps_state_check", sql`"state" IN ('pending', 'done', 'failed')`),
  ],
);
