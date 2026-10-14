# Coverage and public-claims qualification

The full advertised launch remains **HOLD**. This is a read-only preparation
procedure and a proposal, not a product scope approval, legal approval,
serving promotion or release certificate.

## Reproduce the candidate review

From a clean candidate checkout after installing the workspace dependencies:

```sh
node scripts/release/launch-coverage-report.mjs > coverage-review.json
node scripts/check-public-claims.mjs --json --release > public-claims-release.json
```

The review records the actual Git HEAD, tracked-tree cleanliness and SHA-256
digests of the matrix, requirements, catalogues and referenced provenance/
evaluation sources. It expands every slice across curriculum, subject, grade
band, language, learning profile, device and connectivity. Source hashes are
reproducibility identities, not authenticity or signature verification.

Implementation, inventory, reviewed suitability and measured qualification are
separate fields. A catalogue, translated UI, authored pack or synthetic training
release is never a serving evaluation. Static review cannot supply an approval
identity, observed serving version or executed journey; missing evidence stays
BLOCKED. Exit zero means a valid review was generated, **not GO**.

`launch-coverage-core.mjs` also refuses supported labels with failed/incomplete
category summaries, missing/ambiguous references and permissive pool defaults.
The runtime guardrail requires all five measured curriculum-scope fields
(including jurisdiction). It retains the unavailable response and never fills
missing fields by borrowing a measured cell. These are necessary consistency
checks, not substitutes for the canonical registry-bound signed serving
qualification and P11 exact-candidate journey verification.

The claims audit covers marketing/structured data, Help Center, store metadata,
signup, onboarding, parent billing, translated enrollment namespaces and the
enterprise overview/admin guide. Pro subject choice is bound to the same
unqualified subject catalogue, not exempted as a billing allowance. Syntax-only
binding brackets are excluded through the existing dependency-free source
tokenizer; complex bindings, comments and literal/default-initializer/JSX
placeholders remain findings. Internal technical
runbooks are not customer collateral.

## Required evidence and owners

| Evidence                                | Required owner/action                                                                                                                                                                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Actually served content and rights      | Authorized content owner: record source, license, market restrictions, exact content version/digest and legal approval identity. CCSS rights cover standards, not lessons or all grades. First-party seed attestations do not grant rights to arbitrary adult materials.                               |
| GB, NG, AE and adult-supplied materials | Authorized content/legal owner: obtain reuse terms and review actual served materials. Starter catalogues/test fixtures are not clearance. No legal approval is inferred here.                                                                                                                         |
| Reviewed educational suitability        | Curriculum/educator authority: record review identity, exact pack/version, subject/band/locale/profile and suitability limitations.                                                                                                                                                                    |
| Serving qualification                   | Model owner/P05: retain the 12/14 failed scorecard; rerun the registered serving suite with all required categories and exact runtime/model/matrix digests. Bind genuine qualification to the canonical registry and signed stage/traffic ceiling. No paid evaluation is authorized by this procedure. |
| Learner journey                         | P04/P07/P09 owners: execute the exact candidate on every promised device/profile/connectivity slice. A generic family journey or one platform does not prove every combination. Native/assistive evidence requires actual appropriate hardware/human work.                                             |
| Product scope and payment restrictions  | Authorized product/billing owner: approve limitations and all corresponding entitlement, enrollment and purchase controls. P10 must integrate them together, not treat runtime unavailability as purchase prevention.                                                                                  |
| Public claims and release               | Product/marketing owner: update every owned surface together only after signed scope approval; obtain a release-mode audit with zero findings. P11 supplies GO authority; P01 controls rollout.                                                                                                        |

## Concrete scoped-launch proposal (unapproved)

1. **Current permitted preparation:** synthetic internal evaluation only, under
   the existing ceiling. No learner traffic, paid subscriptions, store
   submission or production activation is proposed as an immediate next step.
2. **Potential first public scope, only after qualification:** US-CCSS Math,
   grades 3–5, English instructional content, functioning-standard profile,
   web, online. This cell is currently evaluated-limited (curriculum grounding
   and PII leakage failed), so even this scope is **not launch-ready**.
3. **Excluded until separately qualified:** other subjects/bands/curricula,
   non-English instructional locales, adaptive/assistive/neurodivergent-profile
   claims, mobile/native/offline instruction and adult-supplied instructional
   content. UI translations and safe account/support access must not imply
   instructional qualification or erase existing learner records/consent.
4. **Unavailable-state behavior:** keep deterministic, learner-safe unavailable
   envelopes with redacted reasons; do not route an unsupported scope to a
   fallback model/curriculum, silently change profile/locale, or suggest payment
   as the remedy for unsupported capability.
5. **Registration/payment:** before accepting a trial, subscription, selected
   subject, sponsored entitlement or instructional enrollment, resolve the
   learner/tenant authorization and exact supported slice server-side against
   approved candidate evidence. Deny unsupported feature purchase before Stripe
   or entitlement persistence. Do not sell Pro's arbitrary subject choice or
   Premium's all-subject bundle against a math-only scope; product must approve
   a genuinely matching offer. Existing refunds/cancellation/account access
   remain available. This restriction is not implemented by the static report
   or by the model guardrail; it remains an explicit integration/approval gate.
6. **Coordinated copy changes after approval:** replace K–12/16-subject/profile/
   offline/market promises with the exact approved limits in marketing/SEO,
   Help Center, pricing and entitlements, store metadata, onboarding translations
   and enterprise collateral. Update the matrix links, not just claim statuses.
   Keep immutable failed evidence until genuinely superseded.
7. **Support guidance:** explain supported content and unavailable features
   without promising a date or diagnostic equivalence; provide account,
   cancellation/refund and accessibility support. Escalate rights/profile/locale
   requests to the named authorized owner once appointed.
8. **Approval record:** bind approver identity, content/model/runtime versions,
   hashes, exact candidate and scope to the signed decision. Until that record,
   real journeys, cleared rights and zero-finding release audit exist, retain
   HOLD. No approval, enrollment, deployment or traffic file is changed by this
   proposal.

## Purchase/enrollment guard and remaining runtime integration

`scripts/release/launch-enrollment-guard.mjs` is the implemented independent
guard. `authorizeQualifiedEnrollment` consumes the canonical P11
`productionGoSection` (HMAC/run-provenance authority, candidate, requirements,
freshness and existing certificate invariants). It additionally binds exact
matrix **bytes** to the certificate's coverage digest, checks repository and
environment, requires every offered slice to be qualified/in the signed
supported scope, and checks all seven learner dimensions. Missing or mismatched
authority, an unsupported bundle member or an incomplete learner scope denies.
`withQualifiedEnrollment` does not invoke its side-effect callback on denial;
provider/database failures in that callback remain failures.

This is not yet runtime enforcement: no billing route imports a P11 certificate
consumer, and there is no approved SKU-to-slice mapping. Neither the default
full-scope certificate policy nor a static unqualified matrix is a product
instruction to deactivate billing. An approved mapping and its server adapter
are distinct missing pieces. The guard has no enabling flag, reads no client
proof and changes no existing billing/cancellation/account behavior.

### Exact P10/P07 caller → service → persistence guards

Retain existing authentication, tenant/learner-owner checks and consent first.
Load authority with the canonical `loadCertificateForSurface`/P11 reader, not
from the body or provider metadata. Pin exact deployed candidate, requirements,
matrix bytes and freshness. Derive learner curriculum/band/locale/profile from
authorized persisted learner/IEP context; do not guess omitted fields or use
catalogue counts. The approved server-owned offer must name every slice it
sells, not just a client-selected supported member.

| Caller / boundary                                                                                   | Required guarded side effect                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Signup/onboarding/parent billing → `POST /api/billing/checkout/session` in `routes/plans.ts`        | Before `createPlanCheckoutSession` calls Stripe, use the approved offer and learner scope. The current legacy API allows `learnerId:null`; product must decide complete pre-learner offer qualification versus a learner-bound flow. Do not silently substitute standard English/web/K–2.                             |
| Learner household preview / checkout → `routes/household-billing.ts`                                | Before `consumePreviewAndCreateSubscription`, and rechecked inside its transaction before consuming `billing_price_snapshots` or inserting `learner_subscriptions`; then before `createHouseholdLearnerCheckoutSession`. Bind verified identity to the preview/metadata, not a caller-supplied verdict.               |
| Free onboarding → `POST /api/billing/free/activate`                                                 | Before the activated instructional response, `billing.free.activated` audit/outbox and email. Preserve existing covered/sponsorship-ended/ambiguous learner decisions; noninstructional account/cancellation/refund access is not blocked.                                                                            |
| `PUT /api/billing/learners/:learnerId/subjects` → `applyLearnerSubjectSelections`                   | Inside the existing transaction before deactivating current selections or inserting `learner_subject_selections`. Retain the Pro cap and management/sponsorship authority; deny unsupported additions without losing current selections.                                                                              |
| Verified Stripe/provider webhook → `reconcileLearnerAssignment` / household provider reconciliation | Revalidate server-bound authorization before initial instructional assignment/persistence (`learner_plan_assignments`, subject selections, pending-to-active learner subscription). Provider metadata is not approval; preserve inbox/signature/idempotency, refunds/cancellation and visible failure/reconciliation. |

Native and enterprise offers need the same approved mapping; do not change a
negotiated offer or assume a validated store receipt grants educational rights.
Runtime routing/package wiring must reuse the canonical verifier, not fork its
signature or GO rules into billing.

### Negative tests for the runtime adapter (P07 real DB, P10 integration)

Executed guard tests prove denied authority/scope produces zero provider/
persistence callback calls, and qualified exact scope preserves the callback
result. Unit fixtures are synthetic, not real DB evidence. After implementing
the approved adapter, inject each case at the actual service boundary with a
real migrated DB and instrumented provider:

- HOLD, unsigned/unproven, expired/future, wrong SHA/requirements/matrix/
  repository/environment, or altered matrix bytes: no Stripe call, consumed
  preview, subscription, assignment, selection, activation outbox or email.
- Unsupported bundle member, wrong/missing curriculum/subject/band/locale/
  profile/device/connectivity: deterministic unavailable decision; never
  silently reroute or replace declared context.
- Two tenants/account-owner denials: retain 403/404 before feature eligibility;
  disclose no other tenant's existence/profile.
- Unsupported Pro additions leave selections/progress intact; transaction
  recheck/replay cannot acquire an unsupported entitlement.
- Qualified approved scope completes genuine checkout/enrollment/lesson
  (not an assertion of a blocked state); provider replay stays idempotent.
  Cancellation/refund/account access still works on HOLD.
- Provider/DB faults fail and roll back; no success envelope, fake receipt or
  auto-qualification. Activation races/revocations use existing failure rails.

**Decision blocker:** product/billing owner must approve full-offer versus
learner-bound sale and exact SKU scope, including pre-learner/sponsored/native
offers. **Missing implementation:** certificate adapter/package wiring and
these service/transaction/provider checks. P10/P07 must implement and prove
them once the mapping is approved. Public-launch purchase prevention remains
BLOCKED; an implemented independent guard is not acceptance success.
