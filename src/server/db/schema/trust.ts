/**
 * Trust, safety, audit & accessibility (PROMPT 4).
 *
 * Child-facing AI guardrails (filter/groundedness/PII/tone/crisis), human-in-the-loop review
 * queue, AI transparency (model disclosures), the accessibility engine (5 functioning levels +
 * access methods), and compliance certs. Audit rows are served from schema/audit.ts.
 */
import { pgTable, text, timestamp, boolean, integer, jsonb, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

/** Configurable guardrails (toggled in the Trust surface; enforced in the brain gen path). */
export const guardrails = pgTable(
  "guardrails",
  {
    id: pk(),
    tenantId: tenantCol(),
    key: text("key").notNull(), // content_filter | groundedness | pii_redaction | tone_policy | crisis_detection | hitl_review
    name: text("name").notNull(),
    detail: text("detail").notNull().default(""),
    icon: text("icon").notNull().default("🛡️"),
    iconBg: text("icon_bg").notNull().default("#F3EEFE"),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("guardrail_tenant_idx").on(t.tenantId)],
);

/** Every guardrail decision in the generation path (powers KPIs + audit + review queue). */
export const guardrailEvents = pgTable(
  "guardrail_events",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull().default(""),
    guardrailKey: text("guardrail_key").notNull(),
    severity: text("severity").notNull().default("low"), // low | medium | high | critical
    outcome: text("outcome").notNull().default("allow"), // allow | revise | block | escalate
    reason: text("reason").notNull().default(""),
    excerptRedacted: text("excerpt_redacted").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("guardrail_event_tenant_idx").on(t.tenantId, t.guardrailKey)],
);

/** Human-in-the-loop review queue (escalations + crisis handoffs). */
export const guardrailReviews = pgTable(
  "guardrail_reviews",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull().default(""),
    eventId: text("event_id").notNull().default(""),
    kind: text("kind").notNull().default("escalation"), // escalation | crisis
    status: text("status").notNull().default("open"), // open | resolved
    assignedTo: text("assigned_to").notNull().default(""),
    notifiedGuardian: boolean("notified_guardian").notNull().default(false),
    notifiedCounselor: boolean("notified_counselor").notNull().default(false),
    note: text("note").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("guardrail_review_tenant_idx").on(t.tenantId, t.status)],
);

/** AI transparency — model disclosure records surfaced to learner/parent. */
export const modelDisclosures = pgTable(
  "model_disclosures",
  {
    id: pk(),
    tenantId: tenantCol(),
    surface: text("surface").notNull(), // tutor | iep_proposal | progress_summary
    modelName: text("model_name").notNull(),
    provider: text("provider").notNull().default(""),
    purpose: text("purpose").notNull().default(""),
    noChildPiiInTraining: boolean("no_child_pii_in_training").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("disclosure_tenant_idx").on(t.tenantId)],
);

/** Accessibility engine — the 5 functioning-level tiers (L1–L5). */
export const a11yLevels = pgTable(
  "a11y_levels",
  {
    id: pk(),
    tenantId: tenantCol(),
    tier: text("tier").notNull(), // L1..L5
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    color: text("color").notNull().default("#7C3AED"),
    learnersActive: integer("learners_active").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("a11y_level_tenant_idx").on(t.tenantId)],
);

/** Access methods (AAC/switch/eye-gaze/partner-assisted/screen-reader) + status. */
export const accessMethods = pgTable(
  "access_methods",
  {
    id: pk(),
    tenantId: tenantCol(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    detail: text("detail").notNull().default(""),
    icon: text("icon").notNull().default("♿"),
    status: text("status").notNull().default("available"), // on | available
    createdAt: createdAt(),
  },
  (t) => [index("access_method_tenant_idx").on(t.tenantId)],
);

export const complianceCerts = pgTable(
  "compliance_certs",
  {
    id: pk(),
    tenantId: tenantCol(),
    name: text("name").notNull(),
    detail: text("detail").notNull().default(""),
    status: text("status").notNull().default(""),
    statusKind: text("status_kind").notNull().default("onfile"), // certified | onfile
    icon: text("icon").notNull().default("🔒"),
    iconBg: text("icon_bg").notNull().default("#ECFDF5"),
    iconColor: text("icon_color").notNull().default("#10B981"),
    createdAt: createdAt(),
  },
  (t) => [index("cert_tenant_idx").on(t.tenantId)],
);

export type GuardrailRow = typeof guardrails.$inferSelect;
export type GuardrailEventRow = typeof guardrailEvents.$inferSelect;
