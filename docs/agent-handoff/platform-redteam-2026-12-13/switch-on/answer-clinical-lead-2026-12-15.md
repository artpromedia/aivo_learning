# Clinical Lead Decisions: D23, Group C

**Responder:** Ebere Ofem, Clinical Lead  
**Date:** 2026-12-15  
**Reference:** Integration branch `f51ff16e7`

---

## Ready-to-Record Entries (`DECISIONS.md`)

### 1. The emergency exit from a native lesson lock (D17, choice 10)
> **Approved with conditions:** A learner must always be able to exit a native lock unilaterally, offline, and without adult approval using their active access method; the parent is notified immediately (or on reconnect), the lock does not re-engage until the next lesson, and no public claim is made until verified on physical iOS and Android devices. — *Ebere Ofem, Clinical Lead, 2026-12-15*

### 2. A confirmed support in a tutor session when the learner has no approved profile (D22, item 8)
> **Required (fix R2 before launch):** Any support confirmed by an adult must be enforced as required in the tutor teaching contract—even when no formal profile is approved—and the session must be refused if that support cannot be provided. — *Ebere Ofem, Clinical Lead, 2026-12-15*

### 3. Crisis resources by locale: the clinical sign-off (D4)
> **Conditional sign-off (pending list review):** Sign-off applies only after I review the exact numbers and safety copy for launch locales (starting with US/988), with a **6-month review date (2027-06-15)**; for any locale without a verified, youth-appropriate resource, show no helpline number and display a fallback directing the learner to a trusted adult or local emergency services. — *Ebere Ofem, Clinical Lead, 2026-12-15*

---

## Clinical Rationale & Conditions

### 1. Native lesson lock emergency exit (D17, choice 10)
* **Rationale:** Trapping a learner—especially a neurodivergent or disabled child—inside a locked screen for up to 120 minutes during a server outage is an unacceptable safety and sensory-distress risk.
* **Conditions for Focus Phase B:**
  * Must operate completely offline without server dependency.
  * Must be reachable via the learner's active assistive technology (e.g., switch access).
  * Must avoid complex cognitive barriers (such as math puzzles or adult PINs) while preventing accidental single-tap exits (e.g., a clear press-and-hold or two-step confirmation).
  * No product or public-site claims about an emergency exit may be published until verified on physical iOS and Android devices.

### 2. Confirmed support without an approved profile (D22, item 8)
* **Rationale:** Learners frequently begin using tools before a formal IEP or clinical profile is finalized. If an adult has already confirmed a required access method (such as switch access), launching a session that cannot honor it causes immediate frustration, exclusion, and invalid learning data.
* **Impact:** R2 is a genuine safety and accessibility defect, not intended behavior. Refusing the session with a clear explanation to the adult is the safer default.

### 3. Crisis resources by locale (D4)
* **Rationale:** Clinical sign-off cannot be granted sight-unseen. For special-education learners, verification must confirm not only that a number is active, but that it is youth-appropriate and provides non-voice options (text, chat, or TTY) where available.
* **Unverified locales:** Displaying an unverified or inactive number during a crisis is more harmful than showing none. Gate each locale behind explicit clinical sign-off and display a plain-language fallback (e.g., *"Tell a trusted adult—like a parent, teacher, or counselor—right away, or contact local emergency services"*) until verified.
* **Next Review Date:** 2027-06-15 (6-month cadence).

---

**Signed:**  
Ebere Ofem  
Clinical Lead, Aivo  
2026-12-15