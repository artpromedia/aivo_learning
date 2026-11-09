# Parent app

Four labelled tabs: **Home, Progress, IEP, Messages**; nine more destinations
behind More. Three tabs and Care team are learner-scoped.

## The active learner

One canonical selection lives in `AppContext`, persisted per user (so two
guardians sharing a device never inherit each other's choice) and re-checked
against the server's authorized list on every scoped read.

The rule every guardian surface follows: **explicit choice wins; the first
learner is the initial fallback only**, and the selection is re-resolved
against the roster on every read so a learner that is no longer returned cannot
stay selected.

Parent home used to be the exception — it read `learners[0]` for its
at-a-glance strip while Progress, Sessions, Calendar, Reports and Notifications
all honoured the selection. A parent of two who chose their second child came
back to a home screen summarising the first child's lessons, IEP goals,
homework and care team, captioned with the second child's name. Fixed, with a
two-learner regression suite and an E2E flow.

| Surface | Screen | Reads |
| --- | --- | --- |
| Home / learners | `ParentHome` | `listLearnersForParent`, `getLearnerDashboard`, `getIEPForLearner`, `getActivityFeed`, `listHomework`, `getMasteryMap`, `listTeamMembers`, `listRecommendations`, `getLearnerUsage`, `getLearnerEntitlements` |
| Progress | `GuardianProgress` | `getMasteryMap` |
| Living IEP | `ParentIepReview` | `getLivingIep`, `getIepTeam`, `listIepRecommendations`, `captureIepSignature`, `addIepComment`, `decideIepRecommendation`, `recordIepDecision` |
| Learning Brain | `ParentBrain`, `BrainCloneWatch`, `BrainInsights` | `listBrainTasks`, `markBrainTaskRead`, `completeBrainTask`, `getBrainCloneReadiness`, `getBrainProfile`, `approveBrainClone`, `regenerateBrainClone`, `listFindings`, `listMasteryEvidence` |
| Care team | `CareTeam` | `listTeamMembers`, `getTeamEntitlements`, `sendInvite`, `remindTeamMember`, `revokeTeamMember` |
| Messages / Calendar / Sessions / Reports / Updates | `Messages`, `ParentCalendar`, `ParentSessions`, `ParentReports`, `ParentNotifications` | see `00-current-state-inventory.md` |
| Billing | `Billing` | `getBilling`, `listPlans`, `getLearnerPlan`, `getLearnerUsage`, `getLearnerSubjects`, `setLearnerSubjects`, `startLearnerCheckout`, StoreKit adapter |
| Privacy | `Privacy` | `listAccountSessions`, `grantConsent`, `revokeConsent`, `exportLearnerData`, `eraseLearnerData` |

## Governance

Profile changes and IEP recommendations are never auto-approved or
auto-applied. Decisions carry the server's operation receipt, and the actor is
derived from the session — the client sends no `actorRole`.

## Billing

Payment goes through the approved provider flows (Stripe portal / checkout on
Android and web, StoreKit on iOS). No raw card data is collected in-app.
Unsaved subject selections register a navigation guard, so back asks before
discarding them.
