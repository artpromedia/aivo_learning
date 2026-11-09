/**
 * Runtime contract schemas (Phase 3, PROMPT 1) — the enforcement layer for `contracts/types.ts`.
 *
 * These zod schemas mirror the frozen enterprise contracts. Two guarantees:
 *  1. COMPILE-TIME: each schema is asserted bidirectionally assignable to its TS type below
 *     (`assertContract`), so changing the TS contract without updating the schema fails `tsc` — and
 *     vice-versa. The contract is frozen; drift cannot land silently.
 *  2. RUNTIME: contract tests parse real service output through these schemas, so a service that
 *     drifts from the published shape fails CI.
 */
import { z } from "zod";
import type {
  GoalBankItem, LivingIEP, LearnerProgress, IntegrationsData, TrustSafetyData, ContentStudioData,
} from "./types";

/** Bidirectional-assignability freeze: fails to compile if A and B structurally diverge. */
type Assignable<A, B> = A extends B ? true : false;
type Expect<T extends true> = T;

// ---------- IEP ----------
export const GoalBankItemSchema = z.object({ id: z.string(), domain: z.string(), standard: z.string(), text: z.string() });

const IEPProposalSchema = z.object({
  id: z.string(), title: z.string(), rationale: z.string(), appliesTo: z.string(),
  agreed: z.number(), needed: z.number(), status: z.enum(["open", "agreed", "discussing"]),
});
const IEPPlaafpAreaSchema = z.object({ id: z.string(), area: z.string(), icon: z.enum(["reading", "math", "speech", "social"]), text: z.string(), evidence: z.array(z.string()) });
const IEPGoalDetailSchema = z.object({ id: z.string(), domain: z.string(), standard: z.string(), status: z.string(), statusKind: z.enum(["on_track", "monitor", "off_track"]), text: z.string(), pct: z.number(), baseline: z.string(), target: z.string(), measure: z.string(), probes: z.string(), objectives: z.number() });
const IEPAccommodationSchema = z.object({ id: z.string(), name: z.string(), detail: z.string(), enabled: z.boolean() });
const IEPServiceLineSchema = z.object({ id: z.string(), name: z.string(), freq: z.string(), setting: z.string(), provider: z.string(), deliveredPct: z.number() });
const IEPMeetingSchema = z.object({ id: z.string(), mon: z.string(), day: z.string(), title: z.string(), detail: z.string(), tag: z.string(), tagKind: z.enum(["upcoming", "complete", "archived"]) });
const IEPSignerSchema = z.object({ id: z.string(), name: z.string(), role: z.string(), initials: z.string(), avatarColor: z.string(), signed: z.boolean(), date: z.string().optional() });

export const LivingIEPSchema = z.object({
  learnerId: z.string(), learnerName: z.string(), initials: z.string(), avatarColor: z.string(),
  grade: z.string(), caseManager: z.string(), schoolYear: z.string(), status: z.string(),
  reviewInDays: z.number(), nextReview: z.string(),
  eligibility: z.object({ primary: z.string(), secondary: z.string(), reevalDue: z.string() }),
  completeness: z.object({ pct: z.number(), complete: z.number(), total: z.number() }),
  lastAutoUpdate: z.object({ at: z.string(), source: z.string() }),
  proposal: IEPProposalSchema.optional(),
  plaafp: z.array(IEPPlaafpAreaSchema), goals: z.array(IEPGoalDetailSchema),
  accommodations: z.array(IEPAccommodationSchema), modifications: z.array(z.string()),
  serviceSummary: z.object({ minutesPerWeek: z.number(), deliveredPct: z.number(), providers: z.number(), medicaid: z.string() }),
  services: z.array(IEPServiceLineSchema), meetings: z.array(IEPMeetingSchema), signers: z.array(IEPSignerSchema), signLangs: z.string(),
});

// ---------- Progress ----------
const CbmProbeSchema = z.object({ id: z.string(), date: z.string(), task: z.string(), score: z.number() });
const CbmMethodSchema = z.object({ instrument: z.string(), cadence: z.string(), decisionRule: z.string(), reliability: z.string(), normSource: z.string() });
const ProgressMonitoringSchema = z.object({
  trendSlope: z.string(), trendNote: z.string(), probesCollected: z.number(), cadence: z.string(),
  decisionRule: z.string(), decisionRuleNote: z.string(), projection: z.string(), projectionNote: z.string(),
  chartTitle: z.string(), scores: z.array(z.number()), baseline: z.number(), goal: z.number(),
  weeks: z.array(z.string()), probes: z.array(CbmProbeSchema), method: CbmMethodSchema,
});
const StandardAlignmentRowSchema = z.object({ id: z.string(), code: z.string(), desc: z.string(), lessons: z.number(), pct: z.number(), iep: z.boolean() });
const DecisionTraceStepSchema = z.object({ id: z.string(), stage: z.string(), title: z.string(), detail: z.string(), kind: z.enum(["signal", "profile", "rule", "action"]) });
const DecisionTraceSchema = z.object({ time: z.string(), decision: z.string(), steps: z.array(DecisionTraceStepSchema) });
export const LearnerProgressSchema = z.object({
  learnerId: z.string(), learnerName: z.string(), monitoring: ProgressMonitoringSchema,
  framework: z.string(), grade: z.string(), subject: z.string(), frameworks: z.string(),
  standards: z.array(StandardAlignmentRowSchema), trace: DecisionTraceSchema,
});

// ---------- shared / Integrations ----------
const EnterpriseKpiSchema = z.object({ label: z.string(), value: z.string(), note: z.string(), color: z.string(), noteUp: z.boolean().optional() });
const RosterConnectionSchema = z.object({ id: z.string(), name: z.string(), mark: z.string(), brand: z.string(), detail: z.string(), connected: z.boolean(), records: z.string().optional(), lastSync: z.string().optional() });
const WritebackConnectorSchema = z.object({ id: z.string(), name: z.string(), icon: z.string(), iconBg: z.string(), detail: z.string(), status: z.string(), statusKind: z.enum(["active", "available"]) });
const SubgroupOutcomeSchema = z.object({ id: z.string(), name: z.string(), growth: z.string(), n: z.number(), pct: z.number() });
const DataExportSchema = z.object({ id: z.string(), name: z.string(), detail: z.string(), cta: z.string(), icon: z.string() });
export const IntegrationsDataSchema = z.object({
  district: z.string(), rostering: z.array(RosterConnectionSchema), writeback: z.array(WritebackConnectorSchema), specs: z.array(z.string()),
  analytics: z.object({ kpis: z.array(EnterpriseKpiSchema), subgroups: z.array(SubgroupOutcomeSchema), exports: z.array(DataExportSchema) }),
});

// ---------- Trust ----------
const GuardrailSchema = z.object({ id: z.string(), name: z.string(), detail: z.string(), icon: z.string(), iconBg: z.string(), enabled: z.boolean() });
const EngineLevelSchema = z.object({ tier: z.string(), name: z.string(), desc: z.string(), color: z.string(), active: z.boolean() });
const AccessMethodSchema = z.object({ id: z.string(), name: z.string(), detail: z.string(), icon: z.string(), status: z.enum(["on", "available"]) });
const AuditRowSchema = z.object({ id: z.string(), time: z.string(), actor: z.string(), action: z.string(), subject: z.string(), result: z.enum(["OK", "Blocked"]) });
const ComplianceCertSchema = z.object({ id: z.string(), name: z.string(), detail: z.string(), status: z.string(), statusKind: z.enum(["certified", "onfile"]), icon: z.string(), iconBg: z.string(), iconColor: z.string() });
// A09 delivery evidence: statuses only, never the notification's subject/body.
const SafetyDeliverySchema = z.object({ recipientRole: z.enum(["guardian", "counselor"]), recipientName: z.string(), channel: z.string(), status: z.enum(["queued", "claimed", "accepted", "delivered", "failed", "suppressed", "acknowledged"]), attempts: z.number(), lastError: z.string(), nextAttemptAt: z.string().nullable(), suppressedReason: z.string(), deferredReason: z.string(), holdReason: z.string(), escalationDueAt: z.string().nullable(), deliveredAt: z.string().nullable(), acknowledgedAt: z.string().nullable(), overdue: z.boolean(), leaseExpired: z.boolean() });
const SafetyBacklogSchema = z.object({ queued: z.number(), claimed: z.number(), accepted: z.number(), delivered: z.number(), failed: z.number(), suppressed: z.number(), acknowledged: z.number(), overdue: z.number() });
const SafetyReviewSchema = z.object({ id: z.string(), learner: z.string(), severity: z.enum(["crisis", "escalation"]), reason: z.string(), notifiedGuardian: z.boolean(), notifiedCounselor: z.boolean(), time: z.string(), deliveries: z.array(SafetyDeliverySchema), deliveryEvidence: z.enum(["recorded", "noRecipients", "unknown"]), overdue: z.boolean() });
export const TrustSafetyDataSchema = z.object({
  ai: z.object({ kpis: z.array(EnterpriseKpiSchema), guardrails: z.array(GuardrailSchema) }),
  a11y: z.object({ levels: z.array(EngineLevelSchema), access: z.array(AccessMethodSchema) }),
  audit: z.array(AuditRowSchema), certs: z.array(ComplianceCertSchema), reviewQueue: z.array(SafetyReviewSchema),
  safetyDelivery: SafetyBacklogSchema,
});

// ---------- Content ----------
const ActivityStepSchema = z.object({ id: z.string(), n: z.number(), type: z.string(), kind: z.enum(["warmup", "teach", "practice", "check"]), text: z.string() });
const ContentLessonSchema = z.object({ id: z.string(), title: z.string(), tutor: z.string(), tutorColor: z.string(), subject: z.string(), standard: z.string(), level: z.string(), status: z.string(), statusKind: z.enum(["published", "review", "draft"]) });
const ContentStandardTagSchema = z.object({ label: z.string(), kind: z.enum(["standard", "iep"]) });
const ReviewCheckSchema = z.object({ label: z.string(), ok: z.boolean() });
const ReviewItemSchema = z.object({ id: z.string(), title: z.string(), tutor: z.string(), tutorColor: z.string(), standard: z.string(), author: z.string(), when: z.string(), checks: z.array(ReviewCheckSchema) });
const ContentEditorSchema = z.object({ title: z.string(), objective: z.string(), steps: z.array(ActivityStepSchema), tutorName: z.string(), tutorEmoji: z.string(), tutorSubject: z.string(), surface: z.string(), standards: z.array(ContentStandardTagSchema), activeLevels: z.array(z.number()) });
export const ContentStudioDataSchema = z.object({
  kpis: z.array(EnterpriseKpiSchema), lessons: z.array(ContentLessonSchema), editor: ContentEditorSchema, reviewQueue: z.array(ReviewItemSchema),
});

/**
 * Compile-time freeze. Each row asserts the schema's inferred type and the published TS contract
 * are mutually assignable; if either diverges, `Expect<false>` fails `tsc`. Exported so it's not
 * flagged unused — referencing it (e.g. in a test) is optional, its job is done at compile time.
 */
export type __ContractFreeze = [
  Expect<Assignable<z.infer<typeof GoalBankItemSchema>, GoalBankItem>>, Expect<Assignable<GoalBankItem, z.infer<typeof GoalBankItemSchema>>>,
  Expect<Assignable<z.infer<typeof LivingIEPSchema>, LivingIEP>>, Expect<Assignable<LivingIEP, z.infer<typeof LivingIEPSchema>>>,
  Expect<Assignable<z.infer<typeof LearnerProgressSchema>, LearnerProgress>>, Expect<Assignable<LearnerProgress, z.infer<typeof LearnerProgressSchema>>>,
  Expect<Assignable<z.infer<typeof IntegrationsDataSchema>, IntegrationsData>>, Expect<Assignable<IntegrationsData, z.infer<typeof IntegrationsDataSchema>>>,
  Expect<Assignable<z.infer<typeof TrustSafetyDataSchema>, TrustSafetyData>>, Expect<Assignable<TrustSafetyData, z.infer<typeof TrustSafetyDataSchema>>>,
  Expect<Assignable<z.infer<typeof ContentStudioDataSchema>, ContentStudioData>>, Expect<Assignable<ContentStudioData, z.infer<typeof ContentStudioDataSchema>>>,
];
