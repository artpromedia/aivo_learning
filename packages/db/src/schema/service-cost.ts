/**
 * F6 — full service cost per active learner and customer cohort
 * (migration 0315).
 *
 * Owner: billing-svc (it owns revenue, invoices, coupons and the pilot /
 * subscription truth; it READS provider usage from ai-svc's routing receipts
 * and budget ledger and from imported provider billing records). Nothing
 * here meters a child: components are per (period, tenant-or-cohort,
 * category) with an explicit value status.
 *
 * Truth rules:
 *   * every component carries `value_status` ∈ actual | estimated |
 *     allocated | pending | unavailable; a missing provider record is
 *     `unavailable` with a null value — never zero;
 *   * shared infrastructure is allocated by a DECLARED, VERSIONED policy
 *     row; the component names the policy version;
 *   * revenue joins invoices/credits/refunds for the same period with
 *     currency + FX provenance; contribution margin is computed from
 *     labelled components and is never company profitability;
 *   * denominators (`active_learner`, `completed_valid_session`) are
 *     DECLARED on the period row (definition text + version) and computed
 *     by the owner service;
 *   * reconciliation compares recorded usage totals against the provider
 *     ledger/export for the same period and records the variance; a period
 *     with any `pending` or `unavailable` component cannot be `closed`;
 *   * role-restricted detail: finance roles read money; nothing in these
 *     tables carries diagnoses, conversations or disability information.
 */
import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const SERVICE_COST_CATEGORIES = [
  "inference",
  "speech",
  "vision",
  "fallback_retry",
  "storage",
  "other_variable",
  "onboarding",
  "support",
  "content_review",
  "shared_infrastructure",
] as const;
export type ServiceCostCategory = (typeof SERVICE_COST_CATEGORIES)[number];

export const SERVICE_COST_VALUE_STATUSES = [
  "actual",
  "estimated",
  "allocated",
  "pending",
  "unavailable",
] as const;
export type ServiceCostValueStatus = (typeof SERVICE_COST_VALUE_STATUSES)[number];

export const SERVICE_COST_PERIOD_STATUSES = ["open", "reconciled", "closed"] as const;

/** Declared, versioned allocation policy for shared costs. */
export const serviceCostAllocationPolicies = pgTable(
  "service_cost_allocation_policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    policyKey: text("policy_key").notNull(),
    version: integer("version").notNull(),
    /** { basis: 'active_learners'|'completed_sessions'|'equal_share'|'declared_share', shares?: {...}, note } */
    rule: jsonb("rule").notNull(),
    /** Which categories this policy allocates. */
    categories: jsonb("categories").notNull().default([]),
    declaredBy: varchar("declared_by", { length: 128 }).notNull(),
    effectiveFrom: timestamp("effective_from").notNull(),
    effectiveUntil: timestamp("effective_until"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_scap_key_version").on(t.policyKey, t.version)],
);

/** A costed period for one subject (tenant, cohort or platform total). */
export const serviceCostPeriods = pgTable(
  "service_cost_periods",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** `YYYY-MM` */
    period: varchar("period", { length: 7 }).notNull(),
    /** tenant | cohort | platform */
    subjectKind: varchar("subject_kind", { length: 16 }).notNull(),
    /** tenant id, cohort key, or 'platform'. */
    subjectKey: text("subject_key").notNull(),
    status: varchar("status", { length: 16 }).notNull().default("open"),
    /** Reporting currency for the period (components convert into it with provenance). */
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    /** Declared denominators: { activeLearner: { definition, version, value|null, asOf }, completedValidSession: {...} } */
    denominators: jsonb("denominators").notNull().default({}),
    allocationPolicyId: uuid("allocation_policy_id").references(() => serviceCostAllocationPolicies.id),
    /** Computed read model snapshot (labelled): { totals, perActiveLearner, perSession, margin, completeness } */
    readModel: jsonb("read_model").notNull().default({}),
    readModelAsOf: timestamp("read_model_as_of"),
    version: integer("version").notNull().default(1),
    closedBy: varchar("closed_by", { length: 128 }),
    closedAt: timestamp("closed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_scp_period_subject").on(t.period, t.subjectKind, t.subjectKey),
    index("idx_scp_status").on(t.status, t.period),
  ],
);

export const serviceCostComponents = pgTable(
  "service_cost_components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => serviceCostPeriods.id, { onDelete: "cascade" }),
    category: varchar("category", { length: 32 }).notNull(),
    /** Stable key within the period: `<category>:<source>:<ref>` */
    componentKey: text("component_key").notNull(),
    /** provider_usage | provider_billing | allocation | manual_record | derived */
    source: varchar("source", { length: 24 }).notNull(),
    valueStatus: varchar("value_status", { length: 16 }).notNull(),
    /** Minor units in `currency`; NULL when pending/unavailable. */
    valueMinor: bigint("value_minor", { mode: "number" }),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    /** Conversion into the period currency: { rate, source, asOf } or null when same currency. */
    fxProvenance: jsonb("fx_provenance"),
    /** { receiptCount, tokens, retries, fallbacks, gpuSeconds, records: [...ids] } */
    quantity: jsonb("quantity").notNull().default({}),
    /** Where the number came from (export digest, ledger rows, policy version). */
    provenance: jsonb("provenance").notNull().default({}),
    allocationPolicyVersion: integer("allocation_policy_version"),
    /** Tail/driver annotation: { p95Minor, topDrivers: [{ key, shareBps }] } */
    drivers: jsonb("drivers").notNull().default({}),
    asOf: timestamp("as_of").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_scc_period_key").on(t.periodId, t.componentKey),
    index("idx_scc_period_category").on(t.periodId, t.category),
  ],
);

/** Authorized revenue for the same period and subject. */
export const serviceRevenueComponents = pgTable(
  "service_revenue_components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => serviceCostPeriods.id, { onDelete: "cascade" }),
    /** gross | discount | refund | credit | fee */
    kind: varchar("kind", { length: 16 }).notNull(),
    componentKey: text("component_key").notNull(),
    valueStatus: varchar("value_status", { length: 16 }).notNull(),
    valueMinor: bigint("value_minor", { mode: "number" }),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    fxProvenance: jsonb("fx_provenance"),
    /** { invoiceIds, subscriptionIds, couponCodes, refundIds } */
    provenance: jsonb("provenance").notNull().default({}),
    asOf: timestamp("as_of").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_src_period_key").on(t.periodId, t.componentKey)],
);

/** Reconciliation of recorded usage vs provider ledger for a period. */
export const serviceCostReconciliations = pgTable(
  "service_cost_reconciliations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => serviceCostPeriods.id, { onDelete: "cascade" }),
    runNo: integer("run_no").notNull(),
    /** Per provider: { provider, recordedMinor, ledgerMinor|null, varianceMinor|null, varianceBps|null, status: matched|variance|ledger_unavailable } */
    lines: jsonb("lines").notNull().default([]),
    /** matched | variance | incomplete */
    status: varchar("status", { length: 16 }).notNull(),
    toleranceBps: integer("tolerance_bps").notNull().default(100),
    /** Provider export digests consumed. */
    sources: jsonb("sources").notNull().default([]),
    note: text("note"),
    ranBy: varchar("ran_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_scr_period_run").on(t.periodId, t.runNo)],
);

/** Imported provider billing records (content-addressed) that reconciliation reads. */
export const providerBillingRecords = pgTable(
  "provider_billing_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: varchar("provider", { length: 40 }).notNull(),
    period: varchar("period", { length: 7 }).notNull(),
    /** sha256 of the imported export file. */
    exportDigest: varchar("export_digest", { length: 80 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    totalMinor: bigint("total_minor", { mode: "number" }).notNull(),
    /** Per line: { sku|model, quantity, unit, amountMinor, tenantRef? } */
    lines: jsonb("lines").notNull().default([]),
    importedBy: varchar("imported_by", { length: 128 }).notNull(),
    importedAt: timestamp("imported_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_pbr_provider_period_digest").on(t.provider, t.period, t.exportDigest)],
);

