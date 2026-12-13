# Account access design handoff

## What to review

Open the journey gallery. Use **Use example details** and select the action in the preview. Only sample information is stored in memory. No account, consent, school session, invitation, password or PIN is changed in a real service. The outer controls belong to the reviewer. The inner frame is the product.

| Journey | Steps and sample values | Expected boundary |
| --- | --- | --- |
| Parent | Create a family account. Fill the example email and code 246810. Review and select both confirmations. | Family setup, with onboarding outside this review. |
| Teacher | Use alex@cedar.example. Continue and return from the fictional provider. | Teacher workspace. |
| Therapist | Switch accounts. Continue with the invited email and code 246810. Accept. | Invitation accepted. |
| Learner | Choose Alex, enter 2468 and choose Done. | My Studio. |
| Parent recovery | Request an email code. Use the example code and password. Save. | Signed in with access to account security. |
| Caregiver | Request a fresh code after expiry and verify 246810. | The original invitation is accepted. |
| Web PIN reset | Choose Jordan. Choose **I forgot my PIN**. Hand over to the adult, verify the authorized sample account with 135790, then enter 8642 twice and return. | Jordan can sign in with 8642. The previous PIN no longer works. Alex’s PIN remains 2468. |

## Approved web correction

Retain the selected learner during adult verification and return to that learner’s PIN entry after reset. This is an approved change to the previous parent-home return. Refuse unauthorized, expired, replayed or mismatched intents. Cancel without changing the existing PIN. Never expose the adult workspace, a roster or a reset form before permission is confirmed. The prototype models the outcome locally. When implementing, use the existing server authority to recheck the current guardian relationship at both entry and save. Verify the current reset contract before adding any service work. Never put a PIN, learner name, code or proof token in a return URL or diagnostic log.

## Shared design values

The account shell inherits the approved adult and learner styles. No global tokens were added. The launch surface uses #FBFAFE. The adult page uses #F9F8FE, white cards, #28233F ink, #5D5671 supporting text, #6331C8 primary actions and a 4 px #1649AD focus ring. Nunito is the base family. Early learner headings use Fredoka. Use 44 px minimum adult targets and 64 px learner targets. The design review gallery is separate from product chrome. See the dimension sheet for measured rules and existing local overrides.

## Native delivery

The native examples are phone-width browser designs. No binary was built. Check application links, provider returns, credential enrollment, biometrics, OS autofill, secure storage, focus under the software keyboard, text scaling, spoken prompts and hardware switches on signed iOS and Android devices. Any change to associated domains, intent filters, app schemes, provider SDKs, native permissions, entitlement files, credential bridges or binary assets needs a new native build. Preserve supported capabilities and existing system dialogs. Do not introduce a new verification URL handler or enable unavailable methods.

## Implementation boundary

After Gate 2 approval, inspect the current repository and reconcile any changes since 968c65146efb. Start the account redesign on feat/account-access-redesign with a draft PR. Preserve auth behavior except the expressly approved web recovery correction. Keep identity, policy and provider changes out of presentation work. Report any required server or routing dependency before implementing it outside the approved scope. Work through the common shell, adult entry, recovery and security, invitations and codes, learner entry and mobile. Keep existing tests intact. Obtain approval before changing any test that asserts on wording or structure. Run unit, integration and end-to-end suites after each slice. Supply actual test output and comparable desktop, phone and RTL captures. Keep the internal platform sign-in isolated.

## Recorded prototype checks on December 9, 2026

Chromium completed 3,893 frame renders with zero issues detected by the included check. The run covered 233 routes at 390, 820, 1024 and 1280 px in English and Arabic, eight more languages on the phone, and five extra settings for 33 learner states. The page checks for a heading or launch mark, language and text direction, unresolved placeholders and horizontal document overflow. It does not inspect every visual detail or test every interaction.

All six example journeys reached their expected handoffs. In the web reset walkthrough, a verified account without permission was refused. Different PINs produced an error. Cancelling left the old PIN usable. After two matching entries, the old PIN failed and the new one opened My Studio. Jordan remained selected on return. In the native design example, one entry was sufficient after verification. Physical devices, assistive technologies, live credentials, service delivery and production redirects have not been verified.
