# Who can see learner information

Gate A design review · 9 December 2026 · [Aivo source revision 968c6514](https://github.com/artpromedia/aivo_learning/commit/968c65146efb15f83afe0ce67d05d1ebb1875392)

The 108 rows in `permissions.json` set a proposed maximum for each adult view. They do not grant access or certify deployed behavior. Use the narrower of the design and the server decision. When authority or an appropriate data field is missing, withhold the content. The reviewer can compare roles here. A real adult must never see the names of restricted items.

| Value | Display rule |
| --- | --- |
| Sees | Show the named item only within the adult’s current, authorized scope for this learner. |
| Sees a summary | Show only a permitted summary prepared on the server. Exclude source documents and private reasons. |
| Only if granted | Require specific authority for the item, relationship, context and sensitivity. If any check is missing, deny. A grant may be an assigned duty or a verified recipient designation. |
| Never | Withhold the item in this role. Another appointment requires its own authorization and context. |

Reading never grants authority to edit, sign, activate, send, export or delete. Recheck each action on the server. A professional display changes density only. The learner preview uses learner permissions. When an assignment expires or access changes, clear prior content, filters, downloads in progress and previews. A direct link must give a generic denial without identifying the restricted item.

## What supports these boundaries

- [Learner action policy](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/packages/db/src/learner-policy/action-policy.ts#L1-L35) checks specific permissions, organization, active grants and sensitive categories. [Read policies](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/packages/db/src/learner-policy/read-policy.ts#L117-L286) separate progress, clinical profiles, goals and therapy records. An ordinary roster link does not authorize a clinical profile.
- [Caregiver and therapist permissions](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/packages/security/src/learner-permissions.ts#L68-L168) distinguish family invitations from district assignments. A clinical grant cannot be inferred from assignment access. [School support](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/family-svc/src/lib/school-support.ts#L36-L60) requires a separate school relationship.
- [Evidence rules](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/docs/adr/0009-assessment-evidence-ledger-and-profile-synthesis.md#L23-L44) distinguish direct performance from adult reports. [Plan decisions](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/docs/adr/0010-automated-iep-lifecycle.md#L95-L116) depend on named authority and the exact document version. Displaying a proposal cannot activate a change.
- [Help requests](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/family-svc/src/routes/learner-notify.ts#L156-L236) use specific recipients. Classroom enrollment can add supervising teachers and a case manager. A school nurse can receive illness or nonresponse requests. A caregiver or therapist has no automatic place on this list.
- [Protected excerpts](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/comms-svc/src/routes/safety-excerpts.ts#L53-L100) require a separate designation. [Family records requests](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/comms-svc/src/routes/safety-excerpts.ts#L195-L245) go to a records custodian. Requesting review does not grant direct access to protected evidence.

## Checks before implementation

1. Verify each row against the precise response fields for both family and school contexts. Confirm clinical authorization for diagnosis detail, therapy trials and raw media. Keep any unverified detail unavailable. Do not derive a diagnosis grant from a generic profile permission.
2. Verify family-only plans, translated documents, independent support settings, the talk board, private exclusions, step replay and download permissions. Confirm that a recipient can read a shared file before exposing its name. A capability missing from the server requires a separate decision.
3. Confirm how a school-enrolled learner studying at home is routed. The current recipient resolver checks enrollment. Verify which co-parents can receive an alert, whose delivery receipts can be shown and who can close a request. Do not infer delivery or closure.
4. Test wrong learner, wrong organization, expired assignment, revoked invitation, withdrawn consent and a second role on one account. Verify denial in direct API reads, search, cached pages, accessible labels, push text and exports. Repeat after revocation while a dialog is open. Never expose protected facts in a list, title, email subject or preview.
