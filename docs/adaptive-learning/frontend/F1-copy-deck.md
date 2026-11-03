# F1 copy deck — Gate A

Synthetic adult-only approval prototypes. Source namespace: `demo.adaptiveApprovals`. All ten catalogs contain matching, translated string leaves; no English fallback is used for CJK/Arabic. Main application messages are untouched. The runtime uses next-intl on web and the existing native ICU formatter on Expo.

## Copy rules

- The current approved profile stays in place if an adult declines. Never call an unknown read empty.
- Approval is not application. Only an applied receipt supports “Changes start from the next lesson.”
- Plain-language evidence identifies synthetic lessons/observations, not diagnoses, learner labels or invented performance metrics.
- The owner’s scientific target is not embedded in UI copy. No countdowns, urgency, shop, rank or XP messages.
- Proposal submission and confirmed fixture outcomes are distinct; the permanent prototype badge says nothing is saved.
- These are adult screens. No learner route receives a level, diagnosis or this policy vocabulary.

## Actions and outcome

| Action | Outcome |
| --- | --- |
| Review suggestion | Open the proposed change, narrative evidence and required parties. |
| Approve | Inline confirmation → approved fixture or multi-party pending; never immediately applied. |
| Amend | Required proposed-change text → amended fixture; still needs review. |
| Decline | Confirmation → declined fixture, current approved profile unchanged. |
| Not now | Confirmation → deferred fixture; no hidden reminder or rejected decision. |
| Undo approval | Only eligible approved fixture → confirmation → restored-profile fixture. |
| Set reminder | Reminder choice → confirmed fixture; failed reminder is a separate state. |
| Recommend to parent / Record observation | Required comment → durable note receipt fixture, not a profile change. |
| Open IEP handoff | Explicit handoff dependency; never an approval, referral creation or meeting claim. |
| District review | Step-up and audit dependency, not saved policy. |
| Retry / Back | Refresh/select fresh fixture; not a real API retry. |

## Screen and state strings

| Key | English source |
| --- | --- |
| `title` | Adaptive approvals |
| `purpose` | Review proposed changes to learning support. |
| `prototype` | Design prototype · synthetic data · no changes are saved |
| `list` | Suggestions |
| `detail` | Suggestion detail |
| `history` | Decision history |
| `notifications` | Notifications |
| `locale` | Language |
| `state` | State |
| `type` | Suggestion type |
| `role` | Role |
| `delegation` | Teacher delegation |
| `delegationOn` | Delegation on |
| `delegationOff` | Delegation off |
| `low` | Low stimulation |
| `default` | Default |
| `review` | Review suggestion |
| `approve` | Approve |
| `amend` | Amend |
| `decline` | Decline |
| `notNow` | Not now |
| `back` | Back to suggestions |
| `retry` | Try again |
| `undo` | Undo approval |
| `confirm` | Confirm decision |
| `cancel` | Cancel |
| `amendLabel` | Your proposed change |
| `amendHelp` | Describe the change for the reviewing adult. This does not update the profile. |
| `why` | Why this is suggested |
| `change` | What would change |
| `noChange` | If you decline, the current approved profile stays in place. |
| `approvalRule` | Nothing changes until an authorized adult approves. Parent approval is always required. |
| `parties` | Who needs to decide |
| `parentPending` | Parent · waiting |
| `parentApproved` | Parent · approved |
| `teacherPending` | Teacher · waiting |
| `teacherApproved` | Teacher · approved |
| `recommendOnly` | You can recommend to the parent, but cannot decide this change. |
| `parent` | Parent |
| `teacher` | Teacher |
| `therapist` | Therapist |
| `caregiver` | Caregiver |
| `caseManager` | Case manager |
| `district` | District admin |
| `policyOnly` | District policy is reviewed separately with step-up confirmation and an audit receipt. |
| `receipt` | Confirmed receipt |
| `nextLesson` | Changes start from the next lesson. |
| `undoWindow` | Undo is available until the server-provided deadline. No countdown. |
| `historyEntry` | Parent approved a support change · synthetic receipt |
| `newSuggestion` | New suggestion ready to review |
| `reminder` | Reminder to review a suggestion |
| `someoneElse` | Another adult has made a decision |
| `linkEntry` | Preview notification entry |
| `consentAction` | Review consent |
| `iepAction` | Continue to the IEP team process |
| `syntheticLearner` | Sam · synthetic learner |
| `policy` | District policy |
| `entry` | Notification entry |
| `setReminder` | Set reminder |
| `chooseReminder` | Choose reminder |
| `tomorrow` | Tomorrow |
| `nextWeek` | Next week |
| `policyNeed` | Changes need step-up confirmation and a server audit receipt. This preview does not change district policy. |
| `reminderChoose` | Choose a reminder. The current profile is unchanged. |
| `reminderConfirmed` | Reminder confirmed by the fixture receipt. |
| `reminderError` | Reminder was not saved. Try again. |
| `automatic` | In-session supports within the approved profile are automatic, logged and visible to adults. Profile changes require approval. |
| `syntheticSubmit` | Sending a synthetic decision; no request leaves this gallery. |
| `careTeam` | Care-team note |
| `recommend` | Recommend to parent |
| `observation` | Record an observation |
| `comment` | Your comment |
| `send` | Send for review |
| `contributionSaved` | Note recorded with a durable fixture receipt. The profile has not changed. |
| `contributionFailed` | Note not saved. You can retry. |
| `handoff` | Open the IEP handoff |
| `handoffNeed` | Handoff preview only. B4 must provide the authorized IEP destination; no meeting, referral or approval is created here. |
| `states.pending` | Ready for review |
| `states.loading` | Loading. No result yet. |
| `states.empty` | No suggestions waiting. Read confirmed. |
| `states.unavailable` | Service unavailable. Suggestions could not be read. |
| `states.denied` | Permission denied for this learner. |
| `states.offline` | Offline. Decisions cannot be sent. |
| `states.stale` | Out of date. Refresh before deciding. |
| `states.submitting` | Sending decision. Awaiting confirmation. |
| `states.failed` | Decision not saved. Try again. |
| `states.uncertain` | No confirmation. Refresh before retrying to avoid duplicates. |
| `states.approved` | Approved. Application is still pending. |
| `states.applied` | Applied. Profile update confirmed by the server. |
| `states.declined` | Declined. Current profile unchanged. |
| `states.deferred` | Not now recorded. Current profile unchanged. |
| `states.amended` | Amendment recorded. Review still required. |
| `states.expired` | Expired. Approval is no longer available. |
| `states.undone` | Undo confirmed. Previous profile restored. |
| `states.elsewhere` | Another adult already decided. Read the latest receipt. |
| `states.multiparty` | Parent approved. Teacher decision still needed. Nothing applied. |
| `states.iep` | IEP-affecting. Only the IEP team process can authorize this. |
| `states.consent` | Required consent missing. Review consent first. |
| `states.amendment` | Amend the proposal. Nothing changes during review. |
| `states.reminderDue` | Choose a reminder. The current profile is unchanged. |
| `states.reminderSaved` | Reminder confirmed by the fixture receipt. |
| `states.reminderFailed` | Reminder was not saved. Try again. |
| `states.contributionSaved` | Note recorded with a durable fixture receipt. The profile has not changed. |
| `states.contributionFailed` | Note not saved. You can retry. |

## Twelve type-specific proposals

| Service type | Title | From → to | Evidence in words |
| --- | --- | --- | --- |
| `accommodation_add` | Add an access support | Optional read-aloud → read-aloud available throughout | In the sample lessons, Sam completed more steps with read-aloud available. |
| `accommodation_remove` | Review an access support | Always-on prompt → prompt available on request | Sam used the prompt less often in the sample lessons. Required supports are never removed outside the IEP process. |
| `functioning_level_change` | Review the support profile | Current support pattern → smaller guided steps | The sample observations show that short, guided steps helped Sam participate. |
| `delivery_level_change` | Review instructional placement | Current starting point → next instructional starting point | Sam independently demonstrated the current skills in the sample lessons. |
| `mastery_adjustment` | Review skill evidence | Earlier skill estimate → estimate reviewed with recent work | Recent independent work differs from the earlier estimate in this sample. |
| `preferred_surface_change` | Change the learning surface | Text-first → visual-first with text available | Sam selected visual explanations more often in the sample lessons. |
| `tutor_strategy_change` | Change the teaching approach | Explanation first → worked example first | In the sample, Sam continued independently after a worked example. |
| `self_regulation_support_add` | Add a self-regulation support | Break on request → optional break check-in | A brief pause helped Sam return to the sample activity. |
| `sensory_setting_change` | Adjust sensory settings | Animated transitions → still transitions | The sample observation notes a preference for a quieter display. |
| `language_support_change` | Adjust language support | One-language instructions → bilingual instructions available | The sample adult observation requests language access, not a change in ability. |
| `rebaseline_request` | Review a fresh starting check | Existing evidence → new check for adult review | The sample evidence is mixed. A new check could help clarify the next step. |
| `teacher_review_request` | Ask for an instructional review | Current plan → teacher review requested | The sample lesson evidence and adult observation need a teacher’s review. |

## Locale review

English, Spanish, French, German, Portuguese, Chinese, Japanese, Korean, Arabic and Hindi are supplied as separate JSON fragments. Arabic sets RTL at the gallery root; directional prose is translated rather than reversing the semantic from/to. Proper names (Sam/Aivo) and synthetic audit references are not capability labels. Qualified human localization review remains required before production, especially jurisdiction-specific IEP terminology; this is not a certified legal translation.
