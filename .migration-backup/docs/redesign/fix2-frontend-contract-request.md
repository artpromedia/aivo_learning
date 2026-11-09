# FIX-2 frontend contract request (red-team remediation)

Devin owns the FIX-2 screens; Claude Code owns SEC-1 and SEC-4. FIX-1 ships
without them, so the screens below stay hidden or unchanged until each route
exists. These are the exact contracts the screens will call. Nothing here is
implemented in the frontend yet, and no endpoint is fabricated.

## 1. Whole-learner policy and consent (SEC-4)

- Routes the web client already calls (`apps/web/src/lib/api/whole-learner-policy.ts`):
  district policy view, history, propose, decide, revoke, and parent per-topic
  consent read/write, as specified in `docs/redesign/whole-learner-district-policy.md` §6.
- The backend PR that ships them flips `WHOLE_LEARNER_POLICY_API_SHIPPED`
  in `apps/web/src/lib/api/whole-learner-policy-shipped.ts` to `true`. That
  single constant shows the district nav entry, un-404s
  `/admin/district/whole-learner-content`, and renders the parent consent
  sections on web and mobile.
- Request: district verification state on the policy view, so the console
  can show who verified the district and when:
  `verification: { state: "verified" | "pending" | "rejected"; verifiedBy: string | null; verifiedAt: string | null; ref: string }`.

## 2. Security and verification screens (SEC-1)

- Request: a typed error code per verification failure (not free text), so
  the screens can map each to localized copy and a next step, for example
  `STEP_UP_REQUIRED`, `VERIFICATION_EXPIRED`, `VERIFICATION_REJECTED`, with a
  support `ref`.
- Request: the step-up scope each write requires, returned with the 403, so
  the client starts the right step-up flow instead of guessing.

## 3. Unscored "this device can't play this scene" skip (mobile)

- The mobile scene fallback now offers only Save & exit and never submits an
  answer (FIX-1). If learners should be able to skip a Stage-only scene in
  place, the lesson API needs an explicit unscored skip, for example
  `POST .../steps/{stepId}/defer { reason: "device_unsupported" }`, that
  advances the ladder without a scored attempt and keeps the step queued for
  a larger screen. Until then, Save & exit is the only action.
