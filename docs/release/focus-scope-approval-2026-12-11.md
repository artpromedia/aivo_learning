# Focus scope approval, 2026-12-11

This file is the approval that `docs/release/focus-scope-decision.json` points
to through its `approvalRef` field.

## How this approval was recorded

On 2026-12-11 the release owner told the lead agent, in the working session
for the 2026-12-11 follow-ups, that:

- product approved leaving AIVO Focus out of this release;
- legal and accessibility ratified that decision;
- the named approvers are Ofem (product), Patrick (legal) and Nnamdi
  (accessibility);
- the approval date is 2026-12-11;
- no separate approval document or link exists.

The lead wrote this file from that statement. The three approvers did not
sign it themselves. If a signed approval is created later, add its location
here and keep this file.

## What was approved

The approvers reviewed `docs/release/focus-scope-decision-packet.md`. They
approved this scope for the release:

- **Web Focus stays off.** `AIVO_FEATURE_FOCUS_SESSIONS` is off in
  production, and no tenant override turns it on.
- **Native mobile Focus is excluded.** Mobile builds use the
  mobile-store-contract `initial` profile with `AIVO_FOCUS_IOS` off, and the
  Focus plugin (`apps/mobile/plugins/withAivoFocus.js`) leaves out the native
  module.
- **Accessibility requirements do not change** for any learner, device or
  profile that is still offered.
- **The production certificate is capped.** With Focus out of scope, the
  best certificate outcome is PARTIAL_SCOPED, never FULL_GO.

## Production state at approval

On 2026-12-11 a read-only production read-back
(`scripts/ops/focus-production-readback.mjs`) found:

- `AIVO_FEATURE_FOCUS_SESSIONS=false` on `web-learner` and on `billing-svc`;
- no tenant override that turns Focus on.

The result is recorded in
`docs/agent-handoff/followups-2026-12-11/lead-status.md`.

## Reversing the decision

To bring Focus back in a later release, delete
`docs/release/focus-scope-decision.json` from that release's candidate and
complete the full Focus physical certification (`docs/focus/rollout.md`, §6).
