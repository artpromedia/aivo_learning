# Legal Lead Decisions: D23, Group C

**Responder:** Patrick Ukata, Legal Lead

**Date:** 2026-12-15

## Ready-to-Record Entries (`DECISIONS.md`)

### 1. The licence for AAC symbols (D3)

> **Approve Mulberry Symbols (CC BY-SA) for launch; reject ARASAAC (CC BY-NC-SA):** Ship unmodified Mulberry Symbols with required CC BY-SA attribution and license notice (displaying unmodified symbols in Aivo does not trigger ShareAlike on Aivo's code or UI, provided Aivo does not modify the symbol artwork); ARASAAC is prohibited in any paid or commercial product; commercial sets (SymbolStix/PCS) require an executed distribution licence before use. — *Patrick Ukata, Legal Lead, 2026-12-15*

### 2. How the integration providers are described (D20, choice 12)

> **District-directed systems (not sub-processors):** Describe Clever, Google Classroom, Instructure (Canvas), PowerSchool, and ClassLink as third-party systems directed and contracted by the district—not as Aivo sub-processors—in the privacy policy, sub-processor list, and family notices. — *Patrick Ukata, Legal Lead, 2026-12-15*

### 3. The deletion schedule after a district disconnects (D20)

> **Immediate token revocation; 30-day purge; no orphaned guardian/student IDs:** Upon disconnect, revoke OAuth/API credentials and stop syncs immediately, then hard-delete roster data, `roster_guardian_contacts`, and PII in `integration_family_notices` within **30 days** (or immediately upon district request); upon learner erasure, immediately delete the provider's student ID and erase the guardian contact row unless that guardian is actively linked to another non-erased learner, and wire both tables into export/erase handlers before enabling production purge. — *Patrick Ukata, Legal Lead, 2026-12-15*

## Legal Rationale & Implementation Conditions

### 1. AAC Symbol Licence (D3)

* **Mulberry Symbols (CC BY-SA):** Under Creative Commons ShareAlike rules, displaying unmodified symbols inside a proprietary application is treated as a *Collection*, not an *Adaptation*, so ShareAlike does not extend to Aivo's software, UI, or platform.
  * **Condition:** Do not alter, redraw, or create derivative SVGs of Mulberry symbols unless Aivo intends to release those modified symbols under CC BY-SA. Include clear attribution and a link to the CC BY-SA licence in the app's legal/credits screen.
* **ARASAAC (CC BY-NC-SA):** The Non-Commercial clause bars use in paid SaaS products and commercial platforms. Do not install or ship ARASAAC in any environment serving paid or commercial tiers.
* **SymbolStix / PCS:** Legally clean for commercial use with no ShareAlike risk, but blocked until a commercial OEM/distribution agreement is negotiated and signed.

### 2. Integration Providers (D20, choice 12)

* **Why not sub-processors:** A sub-processor is a vendor engaged by Aivo to process data on Aivo's behalf. Districts—not Aivo—contract with Clever, Google, Instructure, PowerSchool, and ClassLink, and instruct Aivo to integrate with them. Misclassifying them as Aivo sub-processors creates unwarranted DPA flow-down and liability obligations.
* **Disclosure wording:** State in the privacy policy and family notices that Aivo receives roster/classroom data from these platforms solely at the school district's direction and under the district's own agreements with those providers.

### 3. Disconnect Deletion Schedule & Erasure Handlers (D20)

* **Immediate at disconnect:** Revoke access/refresh tokens, disable webhooks/sync jobs, and halt outbound family notices immediately so no further student data is ingested or processed.
* **30-day retention window:** Aligns with standard student data privacy agreements (e.g., NDPA) as a recovery grace period for accidental disconnects or final district exports. At day 30 (or immediately if the district requests expedited deletion), purge roster data, `roster_guardian_contacts`, and all PII (names, emails, phone numbers, provider student IDs) from `integration_family_notices`. If proof of notice delivery is needed for compliance auditing, retain only de-identified metadata (timestamp and notice type, with zero PII or external IDs).
* **Learner erasure rule:** A provider's student ID is a persistent identifier (PII under FERPA/COPPA) and must **never** remain on an orphaned row after a learner is erased. Both `roster_guardian_contacts` and `integration_family_notices` must support full DSAR/FERPA export and cascade erasure: when a learner is deleted, strip the provider student ID immediately and delete the guardian record unless it is still tied to another active learner in the same district.

**Signed:**

Patrick Ukata

Legal Lead, Aivo

2026-12-15