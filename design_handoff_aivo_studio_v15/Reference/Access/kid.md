# Learner entry and protected return

This is an interactive design prototype using fictitious examples. No session, credential, camera, mail or account API is used. The examples live in memory and disappear on reload. The codes below are for reviewers only.

## Review paths

| Where to start | What to try | Expected result |
|---|---|---|
| `kid` | Choose Alex and enter 2468. Choose Done. Try Jordan with 654321. | The learner reaches the Studio handoff. The app variant uses paired initials. |
| `kidpin` | Enter a short PIN, use Show and Hide, paste digits, or make five wrong attempts. | A short entry stays editable. A rejected PIN clears. The adult handoff retains the selected learner’s delay even after changing learners. |
| `kid` on web | Choose Jordan, then **I forgot my PIN**. Hand the device to an adult. Choose a sample account and verify with 135790. Enter 8642, choose Done and repeat it. | Only after verification and permission does Jordan’s reset appear. The return gate accepts 8642 for Jordan. Alex still uses 2468. The app variant saves one entry, following its existing flow. |
| `kidreset` or `kidnativereset` | Open directly. Try the account without permission. Verify, switch to the authorized example and try again. | Direct entry requires proof. A refusal does not reveal the roster or a learner name. A new verified account can try again. |
| `kidrepeat`, `kiddifferent`, `kidcancelled`, `kidrefused` | Reach these screens through the protected path. Try different PINs, then cancel. | A mismatch discards both entries. Cancellation discards the reset and returns to the same learner’s sign-in. Direct links never bypass verification. |
| `kidcreate` and `kidgate` | Enter a new four-digit PIN twice. Use different numbers to see recovery. | Setup advances automatically at four digits. The ordinary return gate accepts four to six digits with Done. The legacy return gate submits four digits automatically. |
| `kidid`, `kidbadge`, `kidqr` | Enter ALEX with 2468 or SCHOOL42. Try another ID or badge. | A neutral error allows another try. No lookup tells the learner that an ID exists. The badge image control requires compatible APIs. Its example demonstrates manual recovery only. |
| `kidstudy`, `kidexit` | Finish for now. Go back, or end learning and verify an adult. | Only the verified example can reach the adult boundary. Starting again requires a PIN. |
| `kidended`, `kidunsynced` | Return to learning and enter the PIN. | The first state has a save receipt. The second makes no save claim. A successful session resumes the activity. |
| Any learner screen | Use Talk board, Calm, or One switch. Tap Space to advance. Hold Space for at least 550 ms and release to select. | Manual scanning does not advance on a timer. The grouped keyboard supports sample IDs, badges and verification codes. The board speaks a local phrase when speech is available. It sends no alert. |

The early register uses Studio artwork and short greetings. Middle uses smaller pictures and instructional captions. Teen uses compact initials, neutral copy and the text typeface. These changes do not affect PIN length, skill, or placement. Only the instruction is read aloud. Spoken prompts use the browser voice and word boundary events where supported. Speech is suppressed in proof comparisons and automatic speech is off in calm mode.

## Repository comparison

Reviewed revision [968c651](https://github.com/artpromedia/aivo_learning/tree/968c65146efb15f83afe0ce67d05d1ebb1875392). Behavior may depend on release flags. These are source observations, not live sign-in results.

| Evidence | Consequence |
|---|---|
| [Web learner form](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/web/src/components/auth/LearnerProfileForm.tsx#L138-L233) and [picker](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/web/src/components/auth/LearnerProfileForm.tsx#L310-L341) | Paired profiles, an existing learner ID with PIN and a school badge are supported. The reviewed forgotten-PIN action returns the adult to parent home. Class-code entry is absent here. |
| [Web PIN setup](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/web/src/app/onboarding/create-pin/page.tsx#L44-L84) and [adult return gate](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/web/src/app/onboarding/pin-gate/PinGate.tsx#L71-L100) | Setup uses two four-digit entries. The adult return gate checks the learner PIN separately. A service-connected help request from an authenticated gate is different from showing an unsigned handoff. The preview sends no request. |
| [Native sign-in](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/mobile/src/screens/Login.tsx#L222-L250) and [guardian reset](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/mobile/src/screens/GuardianPinReset.tsx#L19-L40) | Native keeps the selected reset destination through adult sign-in and checks the learner against the authoritative roster. Reset uses one variable-length PIN. No school badge button was confirmed in this native picker. |
| [PIN policy](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/packages/security/src/learner-pin-policy.ts#L21-L46) and [native keypad](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/mobile/src/components/PinPad.tsx#L24-L78) | The example models five invalid attempts within ten minutes and a fifteen-minute pause. The server must remain authoritative. The learner sees a next-try time without a running countdown. |
| [Learner exit](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/web/src/app/learner/exit/page.tsx#L16-L60) | Ending the learner session precedes adult sign-in. A save receipt and a safe activity return are additional integration dependencies for session expiry. |

## Approved change and implementation dependencies

The requested web forgotten-PIN correction changes the post-verification destination for this specific intent. Normal exit still leads to ordinary adult sign-in. Preserve the provider’s existing authentication and step-up checks. Bind a short-lived, single-use reset intent to the selected learner and the intended action. Do not put a PIN, learner name or raw learner identifier in a return URL, analytics event or log. After sign-in, resolve the intent and verify current guardian authority for that learner. Recheck authorization on write. A missing link, revoked permission, stale intent or cancellation must leave the old PIN unchanged. Only a successful reset receipt should clear the intent and return the adult to the same learner’s locked entry. The prototype simulates these server decisions with an example verification code and two account outcomes.

Before implementation, check whether the existing guardian reset endpoint and safe return mechanism cover web. Add a scoped server-side intent and receipt only if missing. Confirm reliable save status, safe activity restoration and device-local availability of pre-auth supports. Keep account-specific AAC content private until authenticated. Validate the native changes in a new app build on supported devices. Speech, scanning hardware, password managers, screen readers, barcode recognition and live identity-provider returns require separate device testing.

## Scope of checks

A local synthetic harness exercised 33 routes across two languages, three registers and two platforms, giving 396 render checks. It also exercised correct and incorrect learner PINs, delay isolation, adult exit, wrong verification, mismatch, permission denial, cancellation, sibling isolation, creation, badge and ID examples, session return and native reset. These checks cover generated markup and transition logic only. They do not establish live backend behavior, visual quality, assistive-technology behavior or WCAG conformance.
