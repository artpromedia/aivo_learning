# 04 · Native first-run onboarding journey (board 1k)

Sequence (same services as web): Add learner → School & curriculum → Plan → Parent assessment → Contributors → Learner baseline → Brain review & consent → Learner PIN → Done.
- Server-held onboarding cursor: step + per-step truth (learner row / confirmed school write / plan ACTIVE via receipt-or-webhook / assessment COUNTED / policy saved / baseline COMPLETE / consent recorded / PIN set). Survives restart, reinstall (account-scoped), and device switch.
- Steps 2, 5 skippable exactly where web skips (school → standards fallback; contributors → system minimum). Plan step supports Free without payment UI.
- Payment paths: StoreKit (iOS), Play Billing, approved external link where policy allows; a pending webhook shows "Activating your plan…" (honest), never a fake active state; onboarding may proceed past plan only when the server marks the step complete or the user chose Free.
- Reuse: School step = CurriculumAlignment board 1b phone adaptation; Contributors = BaselineReadiness board 1c phone adaptation; Plan = existing native Billing; Care team invites = existing CareTeam.
- Deep link ?plan=pro_annual preselects the plan (intent.query honored).
