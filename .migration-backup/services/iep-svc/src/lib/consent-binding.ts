/**
 * Consent reference binding — the ONE resolver every consent route uses to
 * turn caller-supplied `planId` / `versionId` / `linkedRecommendationId`
 * into references that are PROVEN to belong to the authenticated tenant and
 * the authorized learner, and to re-verify those references (plus who may
 * decide) at grant / decline / revoke time (audit C07).
 *
 * Why this exists: the request route used to verify ownership only inside
 * the `linkedRecommendationId` branch. A request for any other consent kind
 * could persist a foreign plan/version after authorizing just the learner,
 * and the decision route then followed that stored `plan_id` to decide
 * whether rights had transferred — an unrelated plan deciding who may
 * decide. Now:
 *
 *   - EVERY supplied reference is resolved inside `(tenant, learner)` —
 *     never trusted from the body — and a version must belong to the same
 *     plan. Contradictory ids are refused, never reconciled silently;
 *     canonical ids are derived server-side (version → its plan,
 *     recommendation → its plan + base version).
 *   - Decision authority (`rightsTransferred`) is a LEARNER-level fact
 *     resolved over the learner's OWN plans in the consent's tenant — a
 *     consent that legitimately carries no plan (records release, an
 *     initial-evaluation request before a plan head exists) still honours
 *     an applicable transfer, and a stored plan reference that does not
 *     resolve to this learner is never consulted.
 *   - Refusals are stable codes with VERBATIM messages (the family surface
 *     renders them as-is), and they reveal nothing about a foreign plan:
 *     "not a plan for this learner" reads the same whether the id is
 *     unknown, another learner's, or another tenant's.
 *
 * `binding` on the wire (see `describeConsentBinding`) is the server's own
 * verdict on the version binding — `waiting` / `stale` / `null` — so no
 * client re-derives that policy.
 */
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import {
  spedConsents,
  spedIepPlans,
  spedIepVersions,
  spedRecommendations,
  type Database,
  type SpedConsentRow,
  type SpedIepPlanRow,
} from "@aivo/db";

/**
 * The query surface the resolver needs — satisfied by the `Database` handle
 * AND by a `db.transaction` callback's `tx`, so a decision route can run the
 * SAME resolver inside the transaction that holds the consent row locked
 * (no check-then-act window between "is the binding current / does this
 * caller hold authority" and the UPDATE that records the decision).
 */
export type ConsentBindingDb = Pick<Database, "select">;

/* ----------------------------- Refusal contract ---------------------------- */

/**
 * Stable consent refusal codes + the exact messages that travel with them.
 * The messages are contract: the family consent surface renders a refusal
 * verbatim and never claims to know which underlying case applies, so a
 * message must be true for every case it covers.
 */
export const CONSENT_REFUSALS = {
  /** 403 — the actor holds no CURRENT consent-decision authority on this learner (no relationship, or rights transferred). */
  CONSENT_DECISION_DENIED: {
    status: 403,
    message:
      "You can't decide this consent. Decision authority for this learner's consents belongs to someone else right now. If you believe this is not correct, contact the school team who manages this plan.",
  },
  /** 400 on request / 409 on decision — a plan/version reference that is not this learner's own, or a version not of the named plan. */
  CONSENT_REFERENCE_INVALID: {
    status: 400,
    message: "This consent references a plan or version that is not this learner's current record. The school team must correct the request before it can be decided.",
  },
  /** 409 on grant — the bound version is no longer the plan's current record. */
  CONSENT_BINDING_STALE: {
    status: 409,
    message:
      "The plan has been updated since this consent was requested, so this request no longer describes the current record. It can't be granted as-is; the school team needs to request consent again against the current plan.",
  },
} as const;

export type ConsentRefusalCode = keyof typeof CONSENT_REFUSALS;

export interface ConsentRefusal<S extends 400 | 403 | 409 = 400 | 403 | 409> {
  status: S;
  code: ConsentRefusalCode | "invalid_linked_recommendation";
  error: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* --------------------------- Request-time resolver ------------------------- */

export interface ConsentReferenceInput {
  /** The consent kind being requested — an `amendment` MUST bind an exact version (directly, or through its recommendation). */
  kind?: string | null;
  planId?: string | null;
  versionId?: string | null;
  linkedRecommendationId?: string | null;
}

export interface ResolvedConsentReferences {
  ok: true;
  planId: string | null;
  versionId: string | null;
  linkedRecommendationId: string | null;
  /**
   * `sped_iep_versions.content_hash` of the bound version AT REQUEST TIME —
   * the exact content the family is asked about. A draft is mutable in
   * place (section / goal / prescription edits rewrite its hash), so the
   * binding pins the content, not only the id: drift makes it `stale`.
   * `null` when no version is bound.
   */
  versionContentHash: string | null;
}

export type ConsentReferenceResolution = ResolvedConsentReferences | ({ ok: false } & ConsentRefusal<400>);

/** The request-route messages for a plan/version that does not resolve. Existence never leaks: one message per field, whatever the reason. */
export const CONSENT_REQUEST_REFERENCE_MESSAGES = {
  plan: "planId does not reference a plan for this learner.",
  version: "versionId does not reference a version for this learner.",
  versionPlanMismatch: "versionId does not belong to the requested plan.",
  /** The version exists and is the learner's, but the plan has already moved past it — the family would be asked to decide a request the server will refuse to grant. */
  versionRetired: "versionId is no longer this plan's current record.",
  /** An amendment names no exact change: neither a version nor a recommendation (whose base version is the change). */
  amendmentUnbound: "An amendment consent must name the plan version (or recommendation) it decides.",
  malformed: "planId and versionId must be uuids.",
} as const;

/** The `invalid_linked_recommendation` (F11) messages. Unknown / other-learner / other-tenant collapse to ONE message — a sibling's recommendation id must read exactly like a random one. */
export const CONSENT_LINKED_RECOMMENDATION_MESSAGES = {
  malformed: "linkedRecommendationId must be a uuid.",
  notForLearner: "linkedRecommendationId does not reference a recommendation for this learner.",
  planMismatch: "planId does not match the linked recommendation's plan.",
  versionMismatch: "versionId does not match the linked recommendation's base version.",
} as const;

function refuse(status: 400, code: ConsentRefusal["code"], error: string): { ok: false } & ConsentRefusal<400> {
  return { ok: false, status, code, error };
}

/**
 * Resolve the references a consent REQUEST names, for every consent kind.
 * `scope` is the learner the caller was just authorized on (`access.learner`
 * from `authorizeIepAction`), never a body field.
 *
 * Order: the recommendation (when named) is the anchor — its plan and base
 * version are the canonical ids and any supplied plan/version must equal
 * them (the pre-existing F11 messages and `invalid_linked_recommendation`
 * code are kept verbatim). Otherwise the version (when named) anchors the
 * plan, and a supplied plan must equal it. Otherwise the plan is verified
 * on its own. Every lookup is `(id, tenant, learner)`-scoped.
 */
export async function resolveConsentRequestReferences(
  db: ConsentBindingDb,
  scope: { tenantId: string; learnerId: string },
  input: ConsentReferenceInput,
): Promise<ConsentReferenceResolution> {
  const planId = input.planId ?? null;
  const versionId = input.versionId ?? null;
  const linkedRecommendationId = input.linkedRecommendationId ?? null;

  if ((planId && !UUID_RE.test(planId)) || (versionId && !UUID_RE.test(versionId))) {
    return refuse(400, "CONSENT_REFERENCE_INVALID", CONSENT_REQUEST_REFERENCE_MESSAGES.malformed);
  }

  // Each material change needs its exact-change/version binding: an
  // `amendment` that names neither a version nor a recommendation (whose
  // base version IS the change) pins no record for the family to decide
  // and is refused before any lookup — a system recommendation is NOT
  // mandatory (a human-authored draft version binds just as well), and the
  // other kinds keep their legitimate plan-only / plan-less states.
  if (input.kind === "amendment" && !versionId && !linkedRecommendationId) {
    return refuse(400, "CONSENT_REFERENCE_INVALID", CONSENT_REQUEST_REFERENCE_MESSAGES.amendmentUnbound);
  }

  if (linkedRecommendationId) {
    // The shared uuidString body schema only enforces non-empty — refuse a
    // malformed id here (400) instead of 500ing on the uuid cast.
    if (!UUID_RE.test(linkedRecommendationId)) {
      return refuse(400, "invalid_linked_recommendation", CONSENT_LINKED_RECOMMENDATION_MESSAGES.malformed);
    }
    const [rec] = await db
      .select({
        id: spedRecommendations.id,
        learnerId: spedRecommendations.learnerId,
        planId: spedRecommendations.planId,
        baseVersionId: spedRecommendations.baseVersionId,
      })
      .from(spedRecommendations)
      .where(and(eq(spedRecommendations.id, linkedRecommendationId), eq(spedRecommendations.tenantId, scope.tenantId)));
    // Unknown and another learner's collapse to the SAME message: the
    // existence of a sibling's (or anyone's) recommendation never leaks
    // through the shape of a refusal.
    const issue =
      !rec || rec.learnerId !== scope.learnerId
        ? CONSENT_LINKED_RECOMMENDATION_MESSAGES.notForLearner
        : planId && planId !== rec.planId
          ? CONSENT_LINKED_RECOMMENDATION_MESSAGES.planMismatch
          : versionId && versionId !== rec.baseVersionId
            ? CONSENT_LINKED_RECOMMENDATION_MESSAGES.versionMismatch
            : null;
    if (issue) return refuse(400, "invalid_linked_recommendation", issue);
    // The recommendation's own plan/base version are still verified below
    // as this learner's (a recommendation row is never trusted on its own
    // to prove the plan is the learner's — the same lookups apply).
    const verified = await verifyPlanAndVersion(db, scope, rec!.planId, rec!.baseVersionId);
    if (!verified.ok) return verified;
    return { ok: true, planId: rec!.planId, versionId: rec!.baseVersionId, linkedRecommendationId: rec!.id, versionContentHash: verified.versionContentHash };
  }

  const verified = await verifyPlanAndVersion(db, scope, planId, versionId);
  if (!verified.ok) return verified;
  return { ok: true, planId: verified.planId, versionId: verified.versionId, linkedRecommendationId: null, versionContentHash: verified.versionContentHash };
}

/**
 * Verify (and, from a version, derive) a plan/version pair inside
 * `(tenant, learner)`. A version the plan has already moved past (retired,
 * or a draft older than the plan's active version) is refused here — the
 * same `isBindingStale` notion the decision route enforces — so a family
 * is never asked to decide a request that could not be granted as-is.
 */
async function verifyPlanAndVersion(
  db: ConsentBindingDb,
  scope: { tenantId: string; learnerId: string },
  planId: string | null,
  versionId: string | null,
): Promise<ConsentReferenceResolution> {
  let resolvedPlanId = planId;
  let version: { id: string; planId: string; versionNumber: number; state: string; contentHash: string } | null = null;

  if (versionId) {
    const [found] = await db
      .select({ id: spedIepVersions.id, planId: spedIepVersions.planId, versionNumber: spedIepVersions.versionNumber, state: spedIepVersions.state, contentHash: spedIepVersions.contentHash })
      .from(spedIepVersions)
      .where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, scope.tenantId), eq(spedIepVersions.learnerId, scope.learnerId)));
    if (!found) return refuse(400, "CONSENT_REFERENCE_INVALID", CONSENT_REQUEST_REFERENCE_MESSAGES.version);
    // A supplied plan that contradicts the version's own plan is refused —
    // never resolved in favour of either id.
    if (resolvedPlanId && resolvedPlanId !== found.planId) {
      return refuse(400, "CONSENT_REFERENCE_INVALID", CONSENT_REQUEST_REFERENCE_MESSAGES.versionPlanMismatch);
    }
    resolvedPlanId = found.planId;
    version = found;
  }

  if (resolvedPlanId) {
    const [plan] = await db
      .select({ id: spedIepPlans.id, activeVersionId: spedIepPlans.activeVersionId })
      .from(spedIepPlans)
      .where(and(eq(spedIepPlans.id, resolvedPlanId), eq(spedIepPlans.tenantId, scope.tenantId), eq(spedIepPlans.learnerId, scope.learnerId)));
    if (!plan) return refuse(400, "CONSENT_REFERENCE_INVALID", CONSENT_REQUEST_REFERENCE_MESSAGES.plan);

    if (version) {
      let activeVersion: ConsentBindingResolution["activeVersion"] = null;
      if (plan.activeVersionId && plan.activeVersionId !== version.id) {
        const [active] = await db
          .select({ id: spedIepVersions.id, versionNumber: spedIepVersions.versionNumber })
          .from(spedIepVersions)
          .where(and(eq(spedIepVersions.id, plan.activeVersionId), eq(spedIepVersions.planId, plan.id)));
        activeVersion = active ?? null;
      }
      const stale = isBindingStale({
        reference: "valid",
        plan: { id: plan.id, activeVersionId: plan.activeVersionId, rightsTransferredAt: null },
        version: { id: version.id, planId: version.planId, versionNumber: version.versionNumber, state: version.state, contentHash: version.contentHash },
        activeVersion,
        requestedContentHash: null,
      });
      if (stale) return refuse(400, "CONSENT_REFERENCE_INVALID", CONSENT_REQUEST_REFERENCE_MESSAGES.versionRetired);
    }
  }

  return { ok: true, planId: resolvedPlanId, versionId, linkedRecommendationId: null, versionContentHash: version?.contentHash ?? null };
}

/* ---------------------------- Stored-row resolver -------------------------- */

export type ConsentReferenceState = "none" | "valid" | "invalid";

export interface ConsentBindingResolution {
  /** `none`: no plan stored. `valid`: plan (and version, when stored) resolve inside the consent's own tenant + learner (+ plan). `invalid`: they do not — a legacy row the report/quarantine procedure owns. */
  reference: ConsentReferenceState;
  plan: { id: string; activeVersionId: string | null; rightsTransferredAt: Date | null } | null;
  version: { id: string; planId: string; versionNumber: number; state: string; contentHash: string } | null;
  /** The plan's active version, when it has one and the row is readable. */
  activeVersion: { id: string; versionNumber: number } | null;
  /** `sped_consents.version_content_hash` — the bound version's content at request time; `null` on a row that predates the pin (id-bound only). */
  requestedContentHash: string | null;
}

const UNRESOLVED: ConsentBindingResolution = { reference: "invalid", plan: null, version: null, activeVersion: null, requestedContentHash: null };

/**
 * Re-resolve the stored references of consent rows — batched (one plan
 * read, one version read), and per row re-checked against the row's own
 * tenant/learner/plan. The id column alone is never trusted.
 */
export async function resolveConsentBindings(db: ConsentBindingDb, rows: SpedConsentRow[]): Promise<Map<string, ConsentBindingResolution>> {
  const out = new Map<string, ConsentBindingResolution>();
  const planIds = [...new Set(rows.map((r) => r.planId).filter((id): id is string => !!id))];
  const plans =
    planIds.length === 0
      ? []
      : await db
          .select({
            id: spedIepPlans.id,
            tenantId: spedIepPlans.tenantId,
            learnerId: spedIepPlans.learnerId,
            activeVersionId: spedIepPlans.activeVersionId,
            rightsTransferredAt: spedIepPlans.rightsTransferredAt,
          })
          .from(spedIepPlans)
          .where(inArray(spedIepPlans.id, planIds));
  const planById = new Map(plans.map((p) => [p.id, p]));

  const versionIds = new Set<string>();
  for (const r of rows) if (r.versionId) versionIds.add(r.versionId);
  for (const p of plans) if (p.activeVersionId) versionIds.add(p.activeVersionId);
  const versions =
    versionIds.size === 0
      ? []
      : await db
          .select({
            id: spedIepVersions.id,
            tenantId: spedIepVersions.tenantId,
            learnerId: spedIepVersions.learnerId,
            planId: spedIepVersions.planId,
            versionNumber: spedIepVersions.versionNumber,
            state: spedIepVersions.state,
            contentHash: spedIepVersions.contentHash,
          })
          .from(spedIepVersions)
          .where(inArray(spedIepVersions.id, [...versionIds]));
  const versionById = new Map(versions.map((v) => [v.id, v]));

  for (const consent of rows) {
    if (!consent.planId) {
      // A version without a plan is a reference the schema no longer admits
      // (CHECK constraint); a legacy row shaped that way is invalid, not bare.
      out.set(consent.id, { ...UNRESOLVED, reference: consent.versionId ? "invalid" : "none" });
      continue;
    }
    const plan = planById.get(consent.planId);
    if (!plan || plan.tenantId !== consent.tenantId || plan.learnerId !== consent.learnerId) {
      out.set(consent.id, { ...UNRESOLVED });
      continue;
    }
    let version: ConsentBindingResolution["version"] = null;
    if (consent.versionId) {
      const v = versionById.get(consent.versionId);
      if (!v || v.planId !== plan.id || v.tenantId !== consent.tenantId || v.learnerId !== consent.learnerId) {
        out.set(consent.id, { ...UNRESOLVED });
        continue;
      }
      version = { id: v.id, planId: v.planId, versionNumber: v.versionNumber, state: v.state, contentHash: v.contentHash };
    }
    const active = plan.activeVersionId ? versionById.get(plan.activeVersionId) : undefined;
    out.set(consent.id, {
      reference: "valid",
      plan: { id: plan.id, activeVersionId: plan.activeVersionId, rightsTransferredAt: plan.rightsTransferredAt },
      version,
      activeVersion: active && active.planId === plan.id ? { id: active.id, versionNumber: active.versionNumber } : null,
      requestedContentHash: consent.versionContentHash ?? null,
    });
  }
  return out;
}

/* ------------------------- Plan-scoped consent reads ----------------------- */

/**
 * The consent rows of ONE plan that are provably the plan's learner's OWN —
 * for every reader that used to take `plan_id` alone as proof of ownership
 * (the activation gate, the family overview, the exports, the caseload
 * action list). Scoped at the query by the plan's own tenant + learner + id
 * AND re-resolved through `resolveConsentBindings`, so a legacy row of
 * another learner carrying this plan's id (storable only while the 0285 FK
 * is still `NOT VALID`, pending the quarantine) is never returned: it can
 * neither satisfy an activation rule nor travel in an export. Newest
 * request first (`requested_at`, then `created_at`), so "latest per kind"
 * is a deterministic fold, not heap order.
 *
 * `lock: "share"` — for the APPLY step (the activation transaction): the
 * rows are read `FOR SHARE`, so a decision or revoke on any of them (which
 * takes the row `FOR UPDATE`) serializes with the apply. Whichever commits
 * first is what the other one sees: a revoke that landed between the gate
 * evaluation and the apply is read here as `revoked`, never applied over.
 */
export async function listOwnPlanConsents(
  db: ConsentBindingDb,
  plan: Pick<SpedIepPlanRow, "id" | "tenantId" | "learnerId">,
  opts: { lock?: "share" } = {},
): Promise<SpedConsentRow[]> {
  return (await listOwnPlanConsentsResolved(db, plan, opts)).map((entry) => entry.row);
}

/** A plan's own consent row together with the resolver's verdict on its stored binding (`reference` is never `invalid` here). */
export interface OwnPlanConsent {
  row: SpedConsentRow;
  binding: ConsentBindingResolution;
}

/**
 * `listOwnPlanConsents`, keeping each row's binding resolution — for the
 * APPLY step, which must judge a row by the resolver's verdict on its
 * binding and not by its `state` column alone (`effectiveConsentState`).
 */
export async function listOwnPlanConsentsResolved(
  db: ConsentBindingDb,
  plan: Pick<SpedIepPlanRow, "id" | "tenantId" | "learnerId">,
  opts: { lock?: "share" } = {},
): Promise<OwnPlanConsent[]> {
  const query = db
    .select()
    .from(spedConsents)
    .where(and(eq(spedConsents.tenantId, plan.tenantId), eq(spedConsents.learnerId, plan.learnerId), eq(spedConsents.planId, plan.id)))
    .orderBy(desc(spedConsents.requestedAt), desc(spedConsents.createdAt));
  const rows: SpedConsentRow[] = opts.lock === "share" ? await query.for("share") : await query;
  const bindings = await resolveConsentBindings(db, rows);
  const out: OwnPlanConsent[] = [];
  for (const row of rows) {
    const binding = bindings.get(row.id);
    if (!binding || binding.reference === "invalid") continue;
    out.push({ row, binding });
  }
  return out;
}

/**
 * The state a consent row EFFECTIVELY holds for the step that applies it —
 * the SAME verdict the decision route (`consentDecisionRefusal`) and the
 * recommendation saga's parent-consent step give: a `granted` row whose
 * bound version is no longer the record the family was asked about
 * (`isBindingStale`: retired, moved past, or its pinned content drifted) is
 * reported as `"stale"`, never as a standing grant. With
 * `applyingVersionId`, a grant bound to a DIFFERENT version than the one
 * being applied is `"stale"` for that apply as well — the family consented
 * to that version's content, not to another draft's. Plan-only rows (no
 * version bound) carry no such pin and keep their state. Every other state
 * (`pending`, `declined`, `revoked`, `expired`, …) is returned as stored.
 */
export function effectiveConsentState(entry: OwnPlanConsent, opts: { applyingVersionId?: string | null } = {}): string {
  const { row, binding } = entry;
  if (row.state !== "granted" || binding.reference !== "valid" || !binding.version) return row.state;
  if (isBindingStale(binding)) return "stale";
  if (opts.applyingVersionId && binding.version.id !== opts.applyingVersionId) return "stale";
  return row.state;
}

/**
 * The activation gate's `consentStateByKind`: the LATEST request of each
 * kind decides that kind's state (an older grant followed by a newer revoke
 * or re-request is not a standing grant), and that state is the EFFECTIVE
 * one (`effectiveConsentState`) — a grant on a stale binding reads as
 * `"stale"`, so `evaluateConsentRules` fails with a finding naming it.
 * `rows` must be newest-first, as `listOwnPlanConsentsResolved` returns them.
 */
export function effectiveConsentStateByKind(
  rows: readonly OwnPlanConsent[],
  opts: { applyingVersionId?: string | null } = {},
): Record<string, string | undefined> {
  const byKind: Record<string, string | undefined> = {};
  for (const entry of rows) if (!(entry.row.kind in byKind)) byKind[entry.row.kind] = effectiveConsentState(entry, opts);
  return byKind;
}

/* ---------------------------- Decision authority --------------------------- */

export interface ConsentDecisionAuthorityContext {
  /** True when ANY plan of this learner in the consent's tenant records an IDEA rights transfer (34 C.F.R. §300.520). */
  rightsTransferred: boolean;
  /** The plans that recorded it (empty when none) — for the audit row, never the wire. */
  transferredPlanIds: string[];
}

/**
 * Who currently holds consent-decision authority for a consent's learner —
 * resolved from the learner's OWN plans in the consent's tenant, never from
 * the consent's stored `plan_id` alone. Rights transfer is a fact about the
 * learner (age of majority), recorded on a plan and irreversible through
 * the route layer, so: transferred on any of the learner's plans ⇒ the
 * eligible student decides, for plan-bound and plan-less consents alike. A
 * stored plan reference that is not this learner's contributes nothing.
 */
export async function resolveConsentDecisionAuthority(
  db: ConsentBindingDb,
  consent: Pick<SpedConsentRow, "tenantId" | "learnerId">,
): Promise<ConsentDecisionAuthorityContext> {
  const transferred = await db
    .select({ id: spedIepPlans.id })
    .from(spedIepPlans)
    .where(and(eq(spedIepPlans.tenantId, consent.tenantId), eq(spedIepPlans.learnerId, consent.learnerId), isNotNull(spedIepPlans.rightsTransferredAt)));
  return { rightsTransferred: transferred.length > 0, transferredPlanIds: transferred.map((p) => p.id) };
}

/* ------------------------------- Wire binding ------------------------------ */

export type ConsentBindingState = "waiting" | "stale" | null;

/**
 * `consent.binding` — the server's verdict on the version the consent binds
 * to, for recommendation-bound AND human-authored (version-bound, no
 * recommendation) consents alike. `null` when the consent carries no plan
 * or when its stored reference is invalid (nothing about a foreign record
 * travels — the row reads exactly like an unbound one).
 */
export interface ConsentBindingWire {
  planId: string;
  versionId: string | null;
  /** `sped_iep_versions.version_number` of the bound version; `null` when the consent is plan-bound only. */
  versionNumber: number | null;
  /** The plan's CURRENT active version, when it has one. */
  activeVersionId: string | null;
  activeVersionNumber: number | null;
  /**
   * `stale`   — the bound version is no longer the plan's current record
   *             (superseded / historical / voided, or a draft the plan's
   *             active version has moved past), OR its content changed
   *             since the request (a draft edited in place — the content
   *             hash pinned at request time no longer matches). Granting is
   *             refused (`CONSENT_BINDING_STALE`); declining and revoking
   *             are not.
   * `waiting` — the bound version is current and a decision (pending) or its
   *             effect (granted, change not yet applied) is outstanding.
   * `null`    — nothing outstanding: consent declined / revoked / expired,
   *             the bound recommendation applied / expired / withdrawn, a
   *             human-authored version already active under a granted
   *             consent, or a plan-bound consent with no version.
   */
  state: ConsentBindingState;
}

const CLOSED_CONSENT_STATES: ReadonlySet<string> = new Set(["declined", "revoked", "expired"]);
const RETIRED_VERSION_STATES: ReadonlySet<string> = new Set(["superseded", "historical", "voided"]);
const ENDED_RECOMMENDATION_STATES: ReadonlySet<string> = new Set(["applied", "expired", "withdrawn"]);

/** Whether the bound version is no longer the plan's current record — the same notion the recommendation `stale_base` check and the saga `staleness_check` enforce. */
export function isBindingStale(resolution: ConsentBindingResolution): boolean {
  const { version, activeVersion, requestedContentHash } = resolution;
  if (!version) return false;
  if (RETIRED_VERSION_STATES.has(version.state)) return true;
  // The exact content the family was asked about: a draft edited in place
  // after the request (its content hash moved) is a different change.
  if (requestedContentHash && requestedContentHash !== version.contentHash) return true;
  // A draft the plan has moved past (a later version is active) no longer
  // describes the current record; a draft NEWER than the active version is
  // the pending amendment itself, and is current.
  return !!activeVersion && activeVersion.id !== version.id && activeVersion.versionNumber > version.versionNumber;
}

export function describeConsentBinding(
  consent: Pick<SpedConsentRow, "state">,
  resolution: ConsentBindingResolution,
  /** `sped_recommendations.state` of the bound recommendation when the consent has a readable one; `null` otherwise. */
  recommendationState: string | null,
): ConsentBindingWire | null {
  if (resolution.reference !== "valid" || !resolution.plan) return null;
  const { plan, version, activeVersion } = resolution;
  let state: ConsentBindingState = null;
  if (version && !CLOSED_CONSENT_STATES.has(consent.state)) {
    if (recommendationState && recommendationState === "applied") state = null;
    else if (isBindingStale(resolution)) state = "stale";
    else if (recommendationState && ENDED_RECOMMENDATION_STATES.has(recommendationState)) state = null;
    else if (consent.state === "granted" && !recommendationState && version.state === "active") state = null;
    else state = "waiting";
  }
  return {
    planId: plan.id,
    versionId: version?.id ?? null,
    versionNumber: version?.versionNumber ?? null,
    activeVersionId: activeVersion?.id ?? null,
    activeVersionNumber: activeVersion?.versionNumber ?? null,
    state,
  };
}

/* ----------------------------- Decision refusals --------------------------- */

/**
 * The binding refusal (if any) for a grant / decline on a PENDING consent,
 * evaluated after authority. An invalid stored reference blocks both
 * outcomes (the row is quarantined until the team corrects it — a decision
 * about a record that is not this learner's is void either way); a stale
 * binding blocks only the GRANT (a family may always say no).
 */
export function consentDecisionRefusal(
  decision: "granted" | "declined",
  resolution: ConsentBindingResolution,
  recommendationState: string | null,
): ConsentRefusal<409> | null {
  if (resolution.reference === "invalid") {
    return { status: 409, code: "CONSENT_REFERENCE_INVALID", error: CONSENT_REFUSALS.CONSENT_REFERENCE_INVALID.message };
  }
  if (decision === "granted" && recommendationState !== "applied" && isBindingStale(resolution)) {
    return { status: 409, code: "CONSENT_BINDING_STALE", error: CONSENT_REFUSALS.CONSENT_BINDING_STALE.message };
  }
  return null;
}
