# F1 screen × state matrix

The canonical captureCases export defines supported prototype scenarios. Each row is rendered by real components on web and Expo. Generic gallery selectors can inspect other combinations, but those combinations are not new backend states. No state component, script or baseline is edited.

Existing vocabulary: web `RecoveryState` and native `RecoveryCard` share the typed RecoveryKind contract. On Expo web only, a gallery-local same-prop adapter preserves that vocabulary and actions while avoiding the shared native-only findNodeHandle crash; iOS/Android still use the existing component. Confirmed receipt, pending notice, party rows, form and evidence/list are gallery-local compositions, not claims of new shared design-system exports. They reuse the existing status/alert/empty/form vocabulary. Native shared visual limitations are recorded in the report rather than edited across owners.

| Capture ID | Screen | State / policy | Reused state vocabulary / composition | Decision control |
| --- | --- | --- | --- | --- |
| `list-pending` | list | pending | Pending notice + list/evidence/history/notification rows | No new profile decision |
| `list-loading` | list | loading | RecoveryState / RecoveryCard: processing | No new profile decision |
| `list-empty` | list | empty | Confirmed empty notice (status) | No new profile decision |
| `list-unavailable` | list | unavailable | RecoveryState / RecoveryCard: upstream-unavailable | No new profile decision |
| `list-denied` | list | denied | RecoveryState / RecoveryCard: forbidden | No new profile decision |
| `list-offline` | list | offline | RecoveryState / RecoveryCard: offline | No new profile decision |
| `list-stale` | list | stale | RecoveryState / RecoveryCard: conflict | No new profile decision |
| `detail-pending` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `detail-loading` | detail | loading | RecoveryState / RecoveryCard: processing | No new profile decision |
| `detail-unavailable` | detail | unavailable | RecoveryState / RecoveryCard: upstream-unavailable | No new profile decision |
| `detail-denied` | detail | denied | RecoveryState / RecoveryCard: forbidden | No new profile decision |
| `detail-offline` | detail | offline | RecoveryState / RecoveryCard: offline | No new profile decision |
| `detail-stale` | detail | stale | RecoveryState / RecoveryCard: conflict | No new profile decision |
| `detail-submitting` | detail | submitting | RecoveryState / RecoveryCard: processing | No new profile decision |
| `detail-failed` | detail | failed | RecoveryState / RecoveryCard: server-error | Parent decision |
| `detail-uncertain` | detail | uncertain | RecoveryState / RecoveryCard: reconciliation-delayed | No new profile decision |
| `detail-approved` | detail | approved | Confirmed receipt (status) + evidence | No new profile decision |
| `detail-applied` | detail | applied | Confirmed receipt (status) + evidence | No new profile decision |
| `detail-declined` | detail | declined | Confirmed receipt (status) + evidence | No new profile decision |
| `detail-deferred` | detail | deferred | Confirmed receipt (status) + evidence | No new profile decision |
| `detail-amended` | detail | amended | Confirmed receipt (status) + evidence | No new profile decision |
| `detail-expired` | detail | expired | RecoveryState / RecoveryCard: expired | No new profile decision |
| `detail-undone` | detail | undone | Confirmed receipt (status) + evidence | No new profile decision |
| `detail-elsewhere` | detail | elsewhere | RecoveryState / RecoveryCard: cross-device-conflict | No new profile decision |
| `detail-multiparty` | detail | multiparty | Pending parties (status) + evidence | No new profile decision |
| `detail-iep` | detail | iep | RecoveryState / RecoveryCard: processing (IEP handoff) | No new profile decision |
| `detail-consent` | detail | consent | RecoveryState / RecoveryCard: forbidden (consent) | No new profile decision |
| `detail-amendment` | detail | amendment | Inline confirmation/form + notice | Parent decision |
| `detail-reminderDue` | detail | reminderDue | Pending notice + list/evidence/history/notification rows | No new profile decision |
| `detail-reminderSaved` | detail | reminderSaved | Confirmed receipt (status) + evidence | No new profile decision |
| `detail-reminderFailed` | detail | reminderFailed | RecoveryState / RecoveryCard: server-error | No new profile decision |
| `detail-contributionSaved` | detail | contributionSaved | Pending notice + list/evidence/history/notification rows | No new profile decision |
| `detail-contributionFailed` | detail | contributionFailed | Pending notice + list/evidence/history/notification rows | No new profile decision |
| `type-accommodation_remove` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-functioning_level_change` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-delivery_level_change` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-mastery_adjustment` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-preferred_surface_change` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-tutor_strategy_change` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-self_regulation_support_add` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-sensory_setting_change` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-language_support_change` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-rebaseline_request` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `type-teacher_review_request` | detail | pending | Pending notice + list/evidence/history/notification rows | Parent decision |
| `history-pending` | history | pending | Pending notice + list/evidence/history/notification rows | No new profile decision |
| `history-empty` | history | empty | Confirmed empty notice (status) | No new profile decision |
| `history-unavailable` | history | unavailable | RecoveryState / RecoveryCard: upstream-unavailable | No new profile decision |
| `notifications-pending` | notifications | pending | Pending notice + list/evidence/history/notification rows | No new profile decision |
| `notifications-empty` | notifications | empty | Confirmed empty notice (status) | No new profile decision |
| `notifications-unavailable` | notifications | unavailable | RecoveryState / RecoveryCard: upstream-unavailable | No new profile decision |
| `role-parent-false` | detail | pending · parent · delegation off | Pending notice + list/evidence/history/notification rows | Parent decision |
| `role-parent-true` | detail | pending · parent · delegation on | Pending notice + list/evidence/history/notification rows | Parent decision |
| `role-teacher-false` | detail | pending · teacher · delegation off | Pending notice + list/evidence/history/notification rows | None; recommend instead |
| `role-teacher-true` | detail | pending · teacher · delegation on | Pending notice + list/evidence/history/notification rows | Placement only |
| `role-therapist-false` | detail | pending · therapist · delegation off | Pending notice + list/evidence/history/notification rows | None; recommend instead |
| `role-therapist-true` | detail | pending · therapist · delegation on | Pending notice + list/evidence/history/notification rows | None; recommend instead |
| `role-caregiver-false` | detail | pending · caregiver · delegation off | Pending notice + list/evidence/history/notification rows | None; recommend instead |
| `role-caregiver-true` | detail | pending · caregiver · delegation on | Pending notice + list/evidence/history/notification rows | None; recommend instead |
| `role-caseManager-false` | detail | pending · caseManager · delegation off | Pending notice + list/evidence/history/notification rows | None; recommend instead |
| `role-caseManager-true` | detail | pending · caseManager · delegation on | Pending notice + list/evidence/history/notification rows | None; recommend instead |
| `role-district-false` | detail | pending · district · delegation off | Pending notice + list/evidence/history/notification rows | None; recommend instead |
| `role-district-true` | detail | pending · district · delegation on | Pending notice + list/evidence/history/notification rows | None; recommend instead |
| `policy-review` | policy | pending · district | Policy preview → verify-delay; non-admin forbidden | No new profile decision |
| `teacher-multiparty` | detail | multiparty · teacher · delegation on | Pending parties (status) + evidence | Remaining teacher placement decision |
| `careTeam-pending` | careTeam | pending · therapist | Required comment form | Note only, never approval |
| `careTeam-submitting` | careTeam | submitting · therapist | RecoveryState / RecoveryCard: processing | Note only, never approval |
| `careTeam-contributionSaved` | careTeam | contributionSaved · therapist | Confirmed note receipt (status) | Note only, never approval |
| `careTeam-contributionFailed` | careTeam | contributionFailed · therapist | Required comment form + alert | Note only, never approval |
| `careTeam-denied` | careTeam | denied · therapist | RecoveryState / RecoveryCard: forbidden | Note only, never approval |
| `careTeam-offline` | careTeam | offline · therapist | RecoveryState / RecoveryCard: offline | Note only, never approval |
| `confirm-approve` | detail | pending | Inline confirmation/form + notice | Confirm approve |
| `confirm-decline` | detail | pending | Inline confirmation/form + notice | Confirm decline |
| `confirm-notNow` | detail | pending | Inline confirmation/form + notice | Confirm notNow |
| `confirm-undo` | detail | approved | Confirmed receipt (status) + evidence | Confirm undo |

## Coverage contract

Each manifest scenario is required at web 375, 834 and 1440 and Expo-web 320×568 and 834×1194 in default, low-stimulation and Arabic. Web axe runs at 375 and 1440 for all modes/scenarios. Four explicit confirm scenarios plus the amendment form prevent screenshots of a pending summary from standing in for a real editable/confirmation state. UI interaction evidence covers notification entry, parties, amendment, decline, defer, undo, reminders, contributions and IEP handoff. Automated axe is not a substitute for native assistive-technology validation.
