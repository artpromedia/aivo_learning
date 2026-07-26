# Caregiver app

Four labelled tabs: **Home, Progress, Assignments, Messages**; ten more behind
More. Eight destinations are learner-scoped.

## Access is a grant, not a role

A caregiver's reach is resolved from their **accepted access grants**
(`listCaregiverLearners`), never from `listLearnersForParent(caregiverUserId)`
— that would leak the family's whole roster and ignore per-grant permissions,
suspension and revocation.

Selection policy differs from the parent's on purpose: a single grant
auto-selects, but **multiple grants with no explicit choice force a pick**. No
silent first-child, so every cross-learner read is a deliberate,
permission-checked action.

Effective permissions are re-fetched on every mount and gated per data domain
using the same keys the web's `PermissionGuarded` checks. Nothing caches a
permission decision.

## The restricted state

`ScopeGate` renders the honest state instead of the data:

| Condition | What the caregiver sees |
| --- | --- |
| no accepted grants | "Nothing shared with you yet" + how to get one |
| multiple grants, none chosen | "Choose a learner" |
| active learner, domain not granted | "Not shared" + who controls it and what to ask for |

It leaks nothing — no title, no preview, no count, no cached row. The
`caregiver-restricted-section` E2E flow asserts the notice **and** the absence
of the granted version's headings and counters, so a gate that hides data
visually while still loading it fails the test.

## What a caregiver never sees

Billing, legal consent, privacy administration and unrestricted IEP content.
Caregiver IEP participation is advisory: observations, context and
acknowledgement — `CaregiverIepAdvisory` deliberately exposes no approval or
consent control, and the UI never implies legal-parent authority.

| Surface | Screen | Reads / writes |
| --- | --- | --- |
| Home | `CaregiverHome` | `getLearner`, `getActivityFeed`, `getLearnerEngagement`, `listHomework`, `listSessions`, `getIEPForLearner`, `listReports`, `getMasteryMap`, `getNotificationPreferences`, `listConversations`, `sendMessage` |
| Assignments / Goals | `CaregiverExtras` | `listHomework`, `getIEPForLearner`, `getMasteryMap`, `listSessions`, `listReports` |
| IEP advisory | `CaregiverIepAdvisory` | `getIepTeam`, `createObservation`, `recordIepDecision` |
| Progress / Calendar / Sessions / Updates / Reports | shared guardian screens | see the inventory |
