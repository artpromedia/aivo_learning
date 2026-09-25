## slice
P06/D01 NATIVE: LP-NATIVE-05, plus the native half of LP-RESPONSIVE-10 and the LP-STATES-07 native states. Checked on 2026-09-25 against HEAD 604a413a0 (one commit past d5540df30). `git log 118063bc..HEAD` shows no change to any file this slice touches: routeParity.ts, navigation/*, LearnerDetail.tsx, ParentBrainProfile.tsx, StateKit.tsx, theme.ts, App.tsx, web family-learning-profile.ts / learning-profile-model.ts, and the assessment-svc family-learning-profile route. I edited nothing and the working tree is clean.
## findings
- {"id": "B7-native (review: routeParity.ts:167-170)", "status": "confirmed", "evidence": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/routeParity.ts:167-170. The row is `\"learners/[learnerId]/learning-profile\": { mobileScreen: \"learner-detail\", component: \"LearnerDetail\" }, // parity-collapse-ok: no native learning-profile detail yet …`. There is no `learning-profile` mobileScreen anywhere. App.tsx has no branch for it. DESTINATION_CONTRACTS has no LearningProfile entry."}
- {"id": "D01-native-screen-absent", "status": "confirmed", "evidence": "No LearningProfile symbol exists in apps/mobile/src. The web equivalent is apps/web/src/app/parent/learners/[learnerId]/learning-profile/page.tsx. It calls `api.getLearner(learnerId)` (line 21) and renders FamilyLearningProfileView, which reads getFamilyLearningProfile and acknowledgeProfileRevision."}
- {"id": "HANDOFF-ROUTING-shape", "status": "changed", "evidence": "ROUTING.patch.md uses shapes the repo does not have. The routeParity row it shows (`{web, native, reason}`) and the destination contract it shows (`{params, deepLink, web, screen, guard}`) do not exist. Real types: MobileRouteParity {mobileScreen, component, subview?, mode?, queryKeys?, fragments?} at routeParity.ts:21-28, and DestinationContract {component, consumes, optionalQuery, fragments, subviews, evidence} at destinationContracts.ts:21-28. There is no separate deep-link config. resolveDeepRoute (routeParity.ts:601-676) resolves links from the parity table, so aivo://learners/<id>/learning-profile, aivo://parent/learners/<id>/learning-profile and https://app.aivolearning.com/parent/learners/<id>/learning-profile all resolve once the row exists. Parse is linking.ts:57-124."}
- {"id": "HANDOFF-LearnerDetail-placeholder", "status": "not-found", "evidence": "LearnerDetail.tsx has no placeholder \"Learning profile\" row to replace; grep finds no learning-profile reference. Models to follow instead: the parent-only brain-profile link at LearnerDetail.tsx:621-642 and the edit button at LearnerDetail.tsx:177-195. Both use `navigate(screen, { detail, intent: navIntent({...}) })`. Existing label key: parent.learnerProfile.tabs.learningProfile = \"Learning profile\"."}
- {"id": "HANDOFF-useRouteIntent", "status": "changed", "evidence": "There is no ../navigation/useRouteIntent module. The hook is `useRouteIntent(screen: string): RouteIntent | null` in @mobile/AppContext (AppContext.tsx:831-834), keyed by mobileScreen id (\"learning-profile\"). It returns RouteIntent {params.learnerId, query, learnerContext, …} (routeParity.ts:407-432). There are no goHome/openDiscovery/openRequestChanges members. Navigation goes through useApp().navigate(screen, NavigateOptions {detail, intent, mode, preserveStack}) (navState.ts:68-83) and setScreen."}
- {"id": "HANDOFF-StateKit-props", "status": "changed", "evidence": "Actual exports in apps/mobile/src/components/StateKit.tsx:\n- `Loading()` takes no props (:31)\n- `Skeleton({lines,card})` (:46)\n- `EmptyState({title?,body?})` (:56)\n- `ErrorState({onRetry?})` has no title/body/retryLabel (:67)\n- `PermissionDenied({title?,body?})` has no cta/onCta (:85)\n- `PermissionRestricted({title,reason?})` (:103)\n- `OfflineBanner({queued?,onSyncNow?})` has no syncedAt (:114)\n- `StaleChip({minutes,onRefresh?})` (:131)\n- `SyncPendingBadge()` has no label (:147)\n- `AccessRevoked({learner?,contact?})` (:177)\n- `ConflictPanel` (:192), `DataState` (:244)\n\nEvery slice call that passes label, title/body/retryLabel, cta/onCta or a SyncPendingBadge label is a TypeScript error."}
- {"id": "HANDOFF-theme-bridge", "status": "changed", "evidence": "theme.ts exports C, FONT, RADIUS, TARGET, JOURNEY, ART and TUTOR_COLOR, all from @aivo/design-tokens NATIVE_TOKENS (packages/design-tokens/src/generated/tokens.ts).\n- C.bg, C.card, C.ink, C.muted, C.border and C.primary exist.\n- FONT.adult and FONT.adultBold exist. FONT.display does not, so the slice fails with TS2339; the heading face is FONT.heading.\n- RADIUS.card is 24, not the slice's fallback of 20; the Card primitive uses RADIUS.xl = 18.\n- TARGET is an object ({min:48, tab, tabLearner, simple}), not a number.\n- apps/mobile/scripts/audit-design-tokens.mjs:49-51 blocks raw hex anywhere except theme.ts and tierTheme.ts; #fff/#000 are allowed. theme-bridge.ts has 16 hexes and ProfileCardsRN.tsx has #78350F and #FDE68A, so `npm run audit:design` fails.\n- Every TONE hex has an exact existing token (see the approach section)."}
- {"id": "HANDOFF-platform-modules", "status": "changed", "evidence": "The slice imports several modules that do not exist:\n- ../lib/session (useSession with learners/grantVersion)\n- ../lib/outbox (useAcknowledgeOutbox)\n- ../../lib/api (src/lib/api contains only iepCanonical.ts)\n- ../../lib/network (useNetworkStatus); the codebase notes it has no NetInfo dependency\n- @react-native-async-storage: only a transitive node_modules copy (1.24.0), not in package.json, and never imported in src\n\nWhat exists instead:\n- Offline is detected when the transport returns error.code \"SERVICE_UNREACHABLE\" (web lib/api/wire/transport.ts:50-55; pattern in ParentIepReview.tsx:77-95).\n- Durable storage is secureKeyValueStore (lib/secureStorage.ts, expo-secure-store, about a 2KB-per-value caveat).\n- The last-known-good cache pattern is IepCanonicalCache (lib/iepCanonicalCache.ts).\n- The outbox pattern is BrainCorrectionOutbox (lib/brainCorrectionOutbox.ts), composed in lib/offline.ts.\n- Sign-out purge is purgeLearnerDurableStores (offline.ts:146-157), called from beginSignOutTeardown (AppContext.tsx:755).\n- The roster comes from useGuardianLearners() (components/LearnerPicker.tsx:76)."}
- {"id": "HANDOFF-ParentBrainProfile-pattern", "status": "partially", "evidence": "ParentBrainProfile.tsx is a named export `export function ParentBrainProfile({tablet})` (:142). It uses useRouteIntent(\"brain-profile\") with a learnerId fallback (:158-159), useData, StateKit, Card/Tag, and the durable BrainCorrectionOutbox plus startOutboxAutoFlush (:183-203), as the handoff says. It keeps no offline read cache and has no grant-change or account-switch cache-clear handler. The only purge is at sign-out in lib/offline.ts. Its title is t(\"learningProfile\") = \"Learning profile\", which collides with the new screen's name."}
- {"id": "HANDOFF-i18n", "status": "changed", "evidence": "The mobile i18n catalog is the same file set as web: apps/web/messages/{en,es,fr,de,pt,zh,ja,ko,ar,hi}.json, imported via @messages (i18n.tsx:47-58). useTranslations(ns) returns t(key, vals) (i18n.tsx:208); t throws on a missing key in dev and tests. So strings.ts `s()` must be dropped for t() over parent.learningProfile.*, and Session A must merge the fragment keys into en.json before native tests can pass.\n- Existing keys that can be reused: emptyTitle/Body, unavailableTitle/Body, revisionChip, enrolledGrade, targetCurriculumGrade, bandLevel, levelUnknown, bandExplainer, newerPendingBanner, ackApprove, ackRequestChanges, ackSuperseded, ackSeatDenied, noteLabel, requestChangesNeedsNote, subjects.*, guardianStatus.*, professionalStatus.*, mobile.states.*\n- The fragment overrides the existing subjects.ela value (\"English Language Arts\" becomes \"ELA\") and approvalKinds.measuredBody.\n- apps/mobile/scripts/audit-hardcoded-copy.mjs would flag the slice's literal `with {AREA_TUTOR}`.\n- scripts/check-i18n-call-sites.mjs scans apps/mobile/src and expands template keys only against visible finite sets."}
- {"id": "HANDOFF-shared-model", "status": "changed", "evidence": "apps/web/src/lib/family/learning-profile-model.ts:1-4 already says it is \"Shared web/native through the `@/` alias\". The mobile tsconfig and babel alias @/* to ../../apps/web/src/*, so the RN screen should import the model (and Session A's v2 additions) rather than inline precisionFor. There is also a type conflict: the wire's `exactGradeEquivalent: string | null` (web lib/api/family-learning-profile.ts:33) versus the slice's and v2 model's `typeof exact === \"number\"` check, so a point value could never render. Session A or P02 must fix this, for example by accepting a finite numeric string or adding estimate.value. None of the v2 files exist yet. Within the handoff, 22-FILE-MAP says to extend the existing files while code-slices ships separate *.v2.ts files."}
- {"id": "HANDOFF-wrong-learner-contract", "status": "changed", "evidence": "In services/assessment-svc/src/routes/family-learning-profile.ts, an unknown learner returns 404 {error:\"Learner not found\"} (:177), no access returns 403 {error:\"Forbidden\"} (:180), and no revision returns 404 no_profile_revision (:194). The client maps every SVC_404 to success(null) (web family-learning-profile.ts:119-121) and 403 to SVC_403 with no reason code (transport.ts:66-80). The slice's `learner_not_in_grant` code does not exist. Wrong-learner detection has to be a client-side roster check done before fetching (useGuardianLearners().list). SVC_401 or SVC_403 on a rostered learner should be treated as revoked."}
- {"id": "B8 (review: family-learning-profile.ts:112-138,178-192)", "status": "confirmed", "evidence": "Both parts are still present. The legacy band fallback derived from the enrolled band is at :111-137 (resolveGradePrecision at :117). The governing revision is picked from `.limit(10)` newest rows at :186-191. Native inherits both; the fix is owned by P03/P05, not this slice."}
- {"id": "HANDOFF-ack-semantics", "status": "changed", "evidence": "The slice sends every Acknowledge through `outbox.enqueue`, even online, and keys it on profileVersion. The real wire is acknowledgeProfileRevision(learnerId, revisionId, decision, note?) (family-learning-profile.ts:141-154). It is replay-safe (receipt.replayed) and returns typed failures via acknowledgeFailure (:168-182): 409 revision_superseded maps to superseded, 403 to seat_denied. The web flow requires a note for changes_requested. The slice's Request changes calls a nonexistent intent.openRequestChanges."}
- {"id": "HANDOFF-fabricated-states", "status": "changed", "evidence": "Two slice defaults show states the data does not support:\n- `assessed: !!v.communicationProfile` treats any truthy 1.0 `communicationProfile: unknown` (family-learning-profile.ts:69) as assessed. It must go through parseCommunicationProfile or toV2.\n- `coverage()` defaults Math/ELA to not_started even when placements exist, because `discovery` is never served before P01. It must use legacyAreaTiles().\n\nThe slice also renders raw enum keys d.key and k.key as labels, which scripts/check-backend-values-in-ui.mjs flags as RAW_ENUM (P1 for new sites). SEL conflicts show only a chip; the spec requires both entries side by side."}
- {"id": "HANDOFF-tablet-layout", "status": "changed", "evidence": "The shell already wraps every screen body in a vertical ScrollView: tablet at App.tsx:568-571 (padding 28, maxWidth contentWidth(screen)) and phone at :579-581. Screens not in WIDE_SCREENS are capped at 760px (App.tsx:162-167). The tablet breakpoint is width >= 820 (App.tsx:592, theme.ts useResponsive:92), not 768. The tablet shell already renders NavRail. LearningProfileTabletLayout's inner flex:1 ScrollView plus scrollTo rail jumps will not work nested inside the shell ScrollView. app.json ios.supportsTablet is true."}
- {"id": "GATES-strict-parity", "status": "confirmed", "evidence": "Checks that constrain the new screen:\n- scripts/check-mobile-parity-strict.mjs needs a named `export function LearningProfile(` returning JSX (component_file_missing / no_default_export checks).\n- Its api_drift check compares `api.<read>(` calls in the screen file only. The web page calls api.getLearner, so the screen file must call `api.getLearner(`, and must not call api.listLearnersForParent itself (use the hook).\n- scripts/check-mobile-web-parity.mjs:71-80 needs `<LearningProfile` or `import { LearningProfile }` in App.tsx.\n- scripts/check-route-intent-contract.mjs check 2 needs a DESTINATION_CONTRACTS entry covering [learnerId], with evidence substrings present in the source. Check 3 requires every intent.query.<key> read to be declared. Check 7 validates navIntent canonicalPath targets.\n- src/__tests__/route-parity-runtime.test.ts:189-212 maps file basename to component, so the file must be screens/LearningProfile.tsx.\n- scripts/check-mobile-audit.mjs flags setScreen or navigate to unregistered screens and state without an api.* call."}
- {"id": "GATES-baseline", "status": "confirmed", "evidence": "I ran every gate at HEAD. Green: pnpm check:mobile-web-parity, mobile:parity:strict, route-intent:contract, mobile:audit, mobile:role-audit, mobile:i18n-consumption (86/86), i18n:call-sites (686 files, 0 defects), i18n:audit, ci:design-system, and in apps/mobile `npm run audit:design` and `npm run audit:copy`. Also green: `npx tsc --noEmit` in apps/mobile (22s). Already failing before this work: `pnpm ui:backend-values`, with 18 NEW P1s all in apps/web and apps/platform-admin (none in mobile)."}
- {"id": "GAP-native-care-team", "status": "not-found", "evidence": "The handoff has no native RoleScopedPlacementSummary. The native care-team surfaces are BrainInsights for teacher and therapist (App.tsx:452) and ParentBrain for caregiver adaptive (routeParity.ts:223). P06 acceptance names web and native care-team roles, so native care-team is unsliced and blocked on P05 care-team-view. LP-LEARNER-08 (native learner DiscoveryProgress) is also unsliced and blocked on P01."}
## keyFiles
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/routeParity.ts", "role": "Parity and deep-link table. Replace row :170 with the real destination and remove its parity-collapse-ok comment. Also holds navIntent (:720) and resolveDeepRoute (:601)."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/navigation/destinationContracts.ts", "role": "Add a {component:\"LearningProfile\", consumes:[\"learnerId\"], …, evidence:[…]} entry, modeled on ParentBrainProfile at :202-209."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/App.tsx", "role": "Screen registry. Add the named import next to :152, a `role === \"parent\" && screen === \"learning-profile\"` branch next to :451, and optionally \"learning-profile\" in WIDE_SCREENS (:162)."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/navigation/destinations.ts", "role": "Derives contextual screens from parity rows (:107-113), so no edit is needed. Listed for reviewers."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/screens/LearnerDetail.tsx", "role": "Add a parent-only link beside the edit button (:177-195), using the brain-profile link pattern at :621-642."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/screens/ParentBrainProfile.tsx", "role": "Pattern to copy: intent/learner resolution (:158-159), useData, StateKit, durable outbox (:183-203), note Modal sheet (:531-583) and styles."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/AppContext.tsx", "role": "useApp (:817), useRouteIntent (:831), useRouteCommand (:857), useSessionUserId (:878), durable-account wiring (:653-659) and sign-out teardown (:755)."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/components/StateKit.tsx", "role": "The state components the screen must use. Prop signatures are listed in the findings."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/theme.ts", "role": "Tokens C, FONT, RADIUS, TARGET(.min), JOURNEY, ART, TUTOR_COLOR, useResponsive (tablet at ≥820)."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/packages/design-tokens/src/generated/tokens.ts", "role": "NATIVE_TOKENS values: color at :70-281, font :304, radius :316, target :341, tutorColor :482, journey :6-69."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/components/ui.tsx", "role": "Card({children,style,testID}) and Tag({label,tone?:\"ok\"|\"warn\"|\"info\"}) primitives."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/components/LearnerPicker.tsx", "role": "useGuardianLearners() (:76) supplies the parent roster used by the wrong-learner guard, without an api call in the screen file."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/useData.ts", "role": "useData(fetcher, deps, empty) wraps useResult and gives {status, data, error, reload}."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/lib/offline.ts", "role": "Composition point for durable stores. Add learningProfileCache and learningProfileAckOutbox, and wire them into the flush and purge functions (:83-205)."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/lib/iepCanonicalCache.ts", "role": "Template for a pure, alias-free, storage-injected last-known-good cache (tested at src/__tests__/iep-canonical-cache.test.ts)."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/lib/brainCorrectionOutbox.ts", "role": "Template for an owner-scoped durable outbox: enqueue, pendingForLearner, flush, purgeForSignOut."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/lib/secureStorage.ts", "role": "secureKeyValueStore over expo-secure-store; values are capped at about 2KB."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/i18n.tsx", "role": "useTranslations(ns) over apps/web/messages/*.json. Throws on missing keys in dev and tests."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/src/lib/api/family-learning-profile.ts", "role": "Wire shared through @/: getFamilyLearningProfile (:110), acknowledgeProfileRevision (:141), acknowledgeFailure (:168), FamilyLearningProfileView (:53)."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/src/lib/family/learning-profile-model.ts", "role": "Shared web and native view model: placementLevelDisplay, guardianStatusKey, professionalStatusKey, subjectLeaf. Session A extends it with precisionFor, legacyAreaTiles and related helpers."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/src/lib/api/wire/transport.ts", "role": "Error codes: SERVICE_UNREACHABLE (offline), SVC_<status>, details.policy. Write path is /api/bff/<svc><path>."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/src/app/parent/learners/[learnerId]/learning-profile/page.tsx", "role": "Web twin. Its api.getLearner call defines the strict-parity read set."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/services/assessment-svc/src/routes/family-learning-profile.ts", "role": "Server family-view (403/404 semantics at :177-199, governing selection with limit 10 at :186-191) and acknowledge (:299-340)."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/__tests__/components/brain-profile-center.test.tsx", "role": "Screen test to model: mocks @/lib/api, @mobile/AppContext and @mobile/lib/offline, then uses RNTL render and waitFor."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/jest.config.cjs", "role": "jest-expo. testMatch is src/__tests__/components/**/*.test.tsx; moduleNameMapper pins react, react-native and @babel/runtime to this app's node_modules."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile/src/__tests__/read-parity.test.ts", "role": "REQUIRED_READS per screen; optionally add LearningProfile.tsx: [\"api.getLearner\"]."}
- {"path": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/scripts/check-route-intent-contract.mjs", "role": "Route-intent contract audit. Optionally add a CAPABILITY_EQUIVALENCE row for acknowledgeProfileRevision( (table at :150)."}
- {"path": "/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/f1dbea5e-df4f-542c-a180-a3ea85180861/scratchpad/lp/design_handoff_subject_levels/code-slices/apps/mobile", "role": "Handoff native slices (design intent only; they need the fixes listed in this report)."}
## dataModel
**Wire today (1.0).** GET /api/bff/assessment/api/assessments/learner/:learnerId/profile/family-view returns FamilyLearningProfileView (apps/web/src/lib/api/family-learning-profile.ts:53-90):
- Header fields: familyViewVersion, learnerId, revisionId (uuid), profileVersion, revisionReason, exactEnrolledGrade, normalizedAssessmentBand (keep it on the wire but do not render it), targetCurriculumGrade, curriculumFramework, assessmentMethod, calibrationVersion.
- academicPlacements: FamilyAcademicPlacement[] with subjectKey (today "math" and "reading"; ELA is an alias of reading), targetGrade, currentIndependentLevel, currentSupportedLevel, currentInstructionalLevel, confidence (an item-count heuristic, never to be shown as an interval), evidenceSources, calibration "point"|"band", bandLabel, exactGradeEquivalent (a string, e.g. "4.2"), precisionReason, lastUpdatedAt.
- accessProfile, accommodations, prerequisiteGaps, communicationProfile (typed unknown), regulationSupports, strengths, contradictions, missingEvidence, fieldProvenanceSummary.
- createdAt, effectiveAt, guardianReviewStatus (pending|acknowledged|changes_requested), guardianAcknowledgement, professionalReviewStatus, newerPendingRevision {revisionId, profileVersion}|null.

**Client result mapping.**
- SVC_404 becomes success(null) (the no-baseline empty state, but also an unknown learner).
- 401/403 becomes SVC_401/SVC_403.
- Offline becomes SERVICE_UNREACHABLE.

**Acknowledge.** POST …/profile/revisions/:revisionId/acknowledge with body {decision:"approved"|"changes_requested", note?}.
- 2xx returns AcknowledgeReceipt {acknowledged, replayed, revisionId, profileVersion, decision, guardianReviewStatus}.
- 409 returns {error:"revision_superseded", currentRevisionId, currentProfileVersion} in details.
- 403 returns guardian_seat_required.

**Wire 2.0 (Session A, additive).** From handoff code-slices family-learning-profile.v2.ts:
- FamilyAcademicPlacementV2 adds estimate {uncertainty?, independentCount, supportedCount, evidenceCount}, calibrationArtifact {artifactId, scope:"test_only"|"production", approvedAt?}, evidence {stale, staleSince?, assessedAt?, assessedAtLabel?}, supportedEvidence {condition}, howUsed?.
- The view adds assessment {assessedAt}.
- discovery DiscoveryBundle {bundleId, blueprintVersion, status, pausedAfterSection?, resumable, breaksTaken, areas: [{key: math|ela|speech|sel, state: CoverageState, detail?, subdomains?}]}. CoverageState is not_started|assessing|sufficient|provisional|insufficient|inaccessible|unsupported|deferred.
- communicationProfile: CommunicationProfile|null (dimensions keyed receptive|expressive|classroom_demands|speech_sounds, accessMode, supports, evidence, gradeEquivalent?).
- selProfile: SELProfile|null (strengths, skills keyed emotional_awareness|regulation|social_interaction with sources and conflict, supports, observedAt).
- Parsers: toV2, parseCommunicationProfile, parseSELProfile, parseDiscoveryBundle.
- The ✱ fields depend on P01/P02/P03. Until they land, native renders the typed pending or legacy states.

**DB (read-only for this slice; no migration needed).**
- packages/db/src/schema/adaptive.ts:34 learner_adaptive_profiles: id uuid, tenant_id, learner_id, profile_version int, enrolled_grade, target_curriculum_grade, curriculum_framework, academic_placements jsonb (Record<subject, DomainPlacement>), access_profile, accommodations, prerequisite_gaps, evidence_provenance, revision_reason, field_provenance jsonb, synthesis_profile jsonb (communicationProfile and other SynthesizedProfileExtras), review_status (pending_review|approved|superseded), guardian_review_status/by/at/note, assessment_method, calibration_version, effective_at, created_at. Indexes are (learner_id, profile_version) and (tenant_id, created_at).
- adaptive.ts:182 learner_profile_acknowledgements is the append-only receipt table (migration 0232).
- The latest migration is packages/db/drizzle/0295_campaign_job_kind_progress.sql (journal idx 295). Any P01–P03 column work would start at 0296. Native adds no migrations.

**Mobile durable storage (new, via secureKeyValueStore and secureStoreKey encoding).**
- Cache at key "@aivo/learning-profile-cache". Entries are {accountId, learnerId, revisionId, profileVersion, payload: <minimal projection of FamilyLearningProfileViewV2 actually rendered>, cachedAt:number}. Use one key per learner (e.g. "@aivo/learning-profile-cache/<learnerId>") to stay under SecureStore's ~2KB per value.
- Outbox at key "@aivo/learning-profile-ack-outbox" (plus a DLQ key). Entries are {accountId, learnerId, revisionId, profileVersion, decision, note?, queuedAt, attempts}, one per learnerId+revisionId.
- Replay URL is `${apiBase}/api/bff/assessment/api/assessments/learner/${learnerId}/profile/revisions/${revisionId}/acknowledge`.
- 409 dead-letters immediately as reason "superseded" and 403 as "seat_denied". Only 2xx removes an entry.

**Navigation contracts.**
- Parity row: `"learners/[learnerId]/learning-profile": { mobileScreen: "learning-profile", component: "LearningProfile" }`. Add queryKeys ["revisionId"] only if both web and native consume it.
- Destination contract: `{ component: "LearningProfile", consumes: ["learnerId"], optionalQuery: [], fragments: [], subviews: [], evidence: ["useRouteIntent(", "params.learnerId", "getFamilyLearningProfile(", "acknowledgeProfileRevision("] }`.
- RouteIntent fields read by the screen: intent.params.learnerId, intent.learnerContext, intent.parentDestination (derived as "learner-detail").
## tests
**Harness check (dry-run, executed).** `cd /home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/mobile && npx jest --config jest.config.cjs src/__tests__/components/brain-profile-center.test.tsx` passed: 1 suite, 3/3 tests, 5.1s. jest-expo 54, RNTL 13, asyncUtilTimeout 10s (jest.setup.ts). Only files matching src/__tests__/components/**/*.test.tsx are picked up.

**Commands (all executed at HEAD unless marked new)**
- Screen tests (new file): `cd apps/mobile && npx jest --config jest.config.cjs src/__tests__/components/learning-profile.test.tsx`. All component tests: `npm run test:components`.
- Pure node tests (no @/ aliases allowed; relative imports with .ts): `cd apps/mobile && node --experimental-strip-types --test src/__tests__/learning-profile-cache.test.ts src/__tests__/learning-profile-ack-outbox.test.ts` (new). Existing templates iep-canonical-cache, brain-correction-outbox and route-parity-runtime: 168/168 pass.
- Parity node tests: `node --experimental-strip-types --test src/__tests__/read-parity.test.ts src/__tests__/nav-registry-parity.test.ts src/__tests__/linking.test.ts`: 67/67 pass. read-parity runs the strict audit end to end.
- Full node suite: `npm test` (1116 tests). 5 fail before any change: focus-contract, focus-learner-view, focus-machine, focus-settlement-property, focus-settlement, all with ERR_MODULE_NOT_FOUND for packages/focus-contract/dist/session.js, an unbuilt package unrelated to this work. Record these as the baseline.
- Typecheck: `cd apps/mobile && npx tsc --noEmit` is clean at HEAD (22s). tsconfig excludes src/**/__tests__, so the jest run is the type proof for test files.
- Repo-root gates:
  - `pnpm check:mobile-web-parity` (App.tsx must contain `<LearningProfile` or `import { LearningProfile }`)
  - `pnpm mobile:parity:strict` (the same as `node scripts/check-mobile-parity-strict.mjs`)
  - `pnpm route-intent:contract`
  - `pnpm mobile:audit`, `pnpm mobile:role-audit`
  - `pnpm mobile:i18n-consumption`
  - `pnpm i18n:call-sites` (scans apps/mobile/src against apps/web/messages/en.json)
  - `pnpm i18n:audit` and `pnpm i18n:audit:strict` (all 10 locales)
  - `pnpm ci:design-system`
  - `pnpm ui:backend-values`: already failing with 18 NEW web/platform-admin findings. Judge by "no new apps/mobile findings".
  - `cd apps/mobile && npm run audit:design && npm run audit:copy`
  - Optional: `npm run audit:e2e` if a Maestro flow is added.
- All of these were green at HEAD except ui:backend-values. The scripts write .sweep/*.json, which does not dirty git.

**Test to write: src/__tests__/components/learning-profile.test.tsx.** Model it on brain-profile-center.test.tsx.

Mocks:
- `jest.mock("@/lib/api", () => ({ getLearner: jest.fn() }))`
- `jest.mock("@/lib/api/family-learning-profile", () => ({ ...jest.requireActual(...), getFamilyLearningProfile: jest.fn(), acknowledgeProfileRevision: jest.fn() }))`, keeping acknowledgeFailure real.
- `jest.mock("@mobile/components/LearnerPicker", () => ({ useGuardianLearners: () => ({ list:[{id:"l-ada",firstName:"Ada"}], loading:false, ... }) }))`
- `jest.mock("@mobile/lib/offline", …)` with learningProfileCache {get, put, remove} and learningProfileAckOutbox {enqueue, pendingForLearner, deadLettersForLearner} mocks, plus startOutboxAutoFlush.
- `jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ role:"parent", scenario:"populated", detail:null, activeLearnerId:null, navigate, setScreen, goBack, canGoBack:true }), useRouteIntent: (s) => s === "learning-profile" ? mockIntent : null }))`

Cases:
1. Deep-link intent for a learner outside the roster shows the wrong-learner PermissionDenied copy, and getFamilyLearningProfile is not called.
2. SVC_403 calls cache.remove("l-ada") and shows the revoked copy.
3. SERVICE_UNREACHABLE with a cached entry shows the offline banner with the synced time. Acknowledge then gets SERVICE_UNREACHABLE again and calls enqueue with {learnerId, revisionId:"rev-1", decision:"approved"}, and SyncPendingBadge ("Will sync") appears.
4. The band fixture ("3-5") renders "Grades 3-5 (range)" and no decimal.
5. The point fixture renders "(±0.4)" only when estimate.uncertainty and calibrationArtifact are present. Without them it degrades.
6. No discovery on the wire gives Speech and SEL not_started with the "Not part of this Discovery yet" copy. Math shows provisional when a placement exists.
7. 409 from acknowledgeProfileRevision triggers a reload and the superseded banner.
8. communicationProfile `{}` does not render an assessed Speech body.
9. Request changes needs a note, the draft survives a failed submit, and there is no level input.

Use the web 1.0 fixture from apps/web/src/components/parent/learning-profile/FamilyLearningProfileView.test.tsx:68-130 as the base. All i18n keys used must already exist in en.json (Session A merge) or t() throws.

**Node tests to write.**
- learning-profile-cache.test.ts: a miss returns null; put/get round-trip carries cachedAt; entries are account-scoped; remove(learnerId); clear(); a corrupt value degrades to a miss.
- learning-profile-ack-outbox.test.ts: one entry per learner+revision; 2xx removes; 409 dead-letters immediately as superseded with no retry; 403 dead-letters as seat_denied; 5xx/offline keeps the entry and stops draining; owner scoping; purgeForSignOut keeps undelivered entries.
- Optionally extend route-parity-runtime or linking tests: resolveDeepRoute("parent", ["learners","l-1","learning-profile"]) returns match, screen "learning-profile", params.learnerId "l-1", parentDestination "learner-detail". The same for the aivo:// parse of "aivo://learners/l-1/learning-profile".
## approach
Session D. Start only after Session A lands: the v2 types and model reachable through @/ (file naming, .v2 files or extended existing files, must be decided once), a precisionFor that works on the string exactGradeEquivalent wire, and the fragment keys merged into apps/web/messages/*.json. Treat the slices as design intent and rewrite them against real modules. Preserve the web band/point honesty rules, the web acknowledge semantics, and every currently green gate.

1. **Pure durable modules.** These must be alias-free so node --test can run them.
   - (a) Add apps/mobile/src/lib/learningProfileCache.ts, a copy of the IepCanonicalCache shape: `class LearningProfileCache { constructor(store: KeyValueStore, keyPrefix = "@aivo/learning-profile-cache", opts?: { accountScope?: () => string|null }); put(entry: {learnerId, revisionId, profileVersion, payload}, now?): Promise<void>; get(learnerId): Promise<Cached|null>; remove(learnerId): Promise<void>; clear(): Promise<void> }`. Use one key per learner, cache a minimal rendered projection rather than the whole view (to stay under the SecureStore ~2KB limit), and wrap writes in try/catch so a failed write degrades to "no offline copy".
   - (b) Add apps/mobile/src/lib/learningProfileAckOutbox.ts, a copy of the BrainCorrectionOutbox shape: `enqueue({learnerId, revisionId, profileVersion, decision, note?})`, `pendingForLearner(learnerId)`, `deadLettersForLearner(learnerId)` (reason "superseded"|"seat_denied"|`HTTP n`), `flush({fetchFn, apiBase, authHeader, accountId})`, `purgeForSignOut(accountId)`. Replay POSTs to `/api/bff/assessment/api/assessments/learner/:id/profile/revisions/:revisionId/acknowledge`; the server treats replays as idempotent via receipt.replayed. A 409 dead-letters immediately.
   - (c) In lib/offline.ts, export `learningProfileCache` and `learningProfileAckOutbox` built over secureKeyValueStore with accountScope `() => durableAccount`. Add `flushLearningProfileAcks()` and include it in flushAccountDurableQueues, startOutboxAutoFlush and the beginSignOutTeardown replay. In purgeLearnerDurableStores add `learningProfileCache.clear()` and `learningProfileAckOutbox.purgeForSignOut(accountId)`.

2. **Theme bridge.** Rewrite components/learning-profile/theme-bridge.ts with no hex literals, importing C, FONT, RADIUS, TARGET, JOURNEY, ART and TUTOR_COLOR from "@mobile/theme".
   - Base values:
     - T = {bg: C.bg, card: C.card, ink: C.ink, muted: C.muted, border: C.border, primary: C.primary}
     - F = {body: FONT.adult, bold: FONT.adultBold, display: FONT.heading}
     - R = {card: RADIUS.xl (18, matching the Card primitive) or RADIUS.card (24), pill: RADIUS.pill}
     - Use TARGET.min in place of the slice's TARGET constant.
   - TONE:
     - slate: {C.slateBorderSoft, C.slateInkMid}
     - violet: {JOURNEY.statusProgressBg, JOURNEY.statusProgressFg}
     - emerald: {JOURNEY.statusCompleteBg, JOURNEY.statusCompleteFg}
     - amber: {JOURNEY.statusDecisionBg, JOURNEY.statusDecisionFg}
     - orange: {JOURNEY.statusExpiredBg, JOURNEY.statusExpiredFg}
     - indigo: {JOURNEY.roleSchoolBg, JOURNEY.roleSchoolFg}
     - pink: {ART.pink100, C.dangerInkPink}
     - primarySoft: {C.primaryWash, C.primaryDeeper}
     - offline: {C.sessionOfflineBg, C.sessionOfflineFg, border C.sessionOfflineBorder}
     - newerPending: {C.warnWashCream, C.warnInkDeepest, border C.warnBorder}
   - AREA_COLOR = {math: TUTOR_COLOR.nova, ela: TUTOR_COLOR.sage, speech: TUTOR_COLOR.echo, sel: TUTOR_COLOR.harmony}.
   - Red (C.dangerInkDeep/C.dangerWash) is used only for service failure.

3. **Copy.** Delete strings.ts. Every component calls `const t = useTranslations("parent.learningProfile")`. Use explicit Record maps, not template keys, e.g. `COVERAGE_KEY: Record<CoverageState|"stale", string> = { sufficient: "fourAreas.coverage.sufficient", … }`, `SPEECH_DIM_KEY`, `SEL_SKILL_KEY`, `SEL_ROLE_KEY`, `SEL_SETTING_KEY`.
   - Slice-to-catalog key mapping:

     | Slice key | Catalog key |
     |---|---|
     | title | headerTitle ({name}) |
     | header.enrolled / header.target | enrolledGrade / targetCurriculumGrade |
     | card.independent / supported / start | fourAreas.independent / supported / start |
     | card.pointValue | fourAreas.pointValue |
     | card.bandValue | bandLevel {band} |
     | precision.none | fourAreas.precision.none (or levelUnknown) |
     | card.evidence | fourAreas.evidenceCounts |
     | card.insideEla | fourAreas.insideEla |
     | card.elaNote / card.bandNote | fourAreas.precision.elaNote / bandNote |
     | card.staleNote | fourAreas.staleNote |
     | card.expand | fourAreas.cardAria (or a new expand key) |
     | "with X" | fourAreas.withTutor |
     | coverage.* | fourAreas.coverage.* |
     | precision.* | fourAreas.precision.* |
     | discovery.* | discovery.* |
     | speech.* | speech.* (plus pending.<state>) |
     | sel.* | sel.* |
     | banner.* | banners.* |
     | ack.approve / ack.requestChanges | ackApprove / ackRequestChanges |
     | ack.note | ackBodyV2 / ackNoteFootnote |
     | state.* | states.* (wrongLearner*, revoked*, retry) |
     | state.empty* | emptyTitle / emptyBodyV2 |
     | state.error* | unavailableTitle / unavailableBody |
     | back | mobile.pages.learnerDetail.back |
     | ack.queued | mobile.states.willSync, via SyncPendingBadge |

4. **Components** (apps/mobile/src/components/learning-profile/).
   - Chips.tsx: keep CoverageChipRN and PlacementPrecisionLabelRN, using tokenized tones and t().
   - SubjectPlacementCardRN.tsx: take the Precision type from the shared model. For points, add an accessibilityLabel that spells out the uncertainty. Render the chevron with Icon name="chevron" rotated. Keep header accessibilityRole="button" with accessibilityState {expanded}. Stack rows when useWindowDimensions().fontScale >= 1.3. Never substitute a sibling subdomain value.
   - ProfileCardsRN.tsx:
     - Communication and SEL cards take parsed CommunicationProfile/SELProfile (or null) plus coverage.
     - The Speech pending body is chosen by coverage (speech.pending.<state>).
     - SEL conflict renders both conflict.entries side by side.
     - gradeEquivalent renders only when present.
     - Banner uses accessibilityLiveRegion="polite".
     - DiscoveryBundleProgressRN takes tiles from `discovery ? areaTiles(discovery) : legacyAreaTiles(view)` and shows the discovery.notServedYet copy for the pre-P01 Speech and SEL tiles.
   - useFamilyLearningProfile.ts: rewrite as a hook over `useData(() => (learnerId && inRoster ? getFamilyLearningProfile(learnerId) : present(null)), [learnerId, inRoster], null)`. Its states:
     - loading while the roster is loading (fetch nothing)
     - wrongLearner when learnerId is missing or not in the roster (no fetch)
     - empty on success(null)
     - ready(view = toV2(data)) on success, calling learningProfileCache.put
     - revoked on SVC_401/SVC_403, calling learningProfileCache.remove(learnerId)
     - offline(cached) on SERVICE_UNREACHABLE with a cache hit
     - error(reload) otherwise, including SERVICE_UNREACHABLE with no cache

5. **Screen.** Create apps/mobile/src/screens/LearningProfile.tsx exporting `export function LearningProfile({ tablet }: { tablet?: boolean })`, a named export.
   - Learner resolution: `const intent = useRouteIntent("learning-profile"); const learnerId = intent ? intent.params.learnerId : (detail?.kind === "learner" ? detail.id : activeLearnerId ?? "")`. When an intent is present, never fall back to another learner, and add the __DEV__ tripwire from LearnerDetail.
   - `const learner = useData(() => api.getLearner(learnerId), …)` is required for strict api_drift parity.
   - Take the roster from `useGuardianLearners()` and do not call api.listLearnersForParent in this file.
   - State rendering:
     - Loading uses `<Loading/>`.
     - Wrong learner uses `<PermissionDenied title={t("states.wrongLearnerTitle")} body={…}/>` plus a local CTA Pressable calling setScreen("learners").
     - Revoked uses `<AccessRevoked learner={name}/>` or PermissionDenied with the revoked copy.
     - Empty uses `<EmptyState title body/>` plus a Start Discovery CTA via navIntent to /parent/learners/${id}/readiness.
     - Error uses `<ErrorState onRetry={reload}/>`, and the error ref (e.g. AIVO-SVC-502/AIVO-FLP-503) is shown as muted text.
     - Offline uses the offline banner with syncedAt formatted from cachedAt (e.g. formatStateDate) together with the existing OfflineBanner/StaleChip semantics.
   - Header facts: enrolled grade, curriculum target, and version/effectiveAt from revisionChip/effectiveAt. Do not render normalizedAssessmentBand.
   - Banners: newerPendingRevision, the superseded banner (set after a 409), and changes requested from guardianReviewStatus with the receipt.
   - Cards in fixed order Math, ELA, Speech, SEL, followed by the acknowledge block.
   - Acknowledge:
     - Online, call acknowledgeProfileRevision(learnerId, view.revisionId, decision, note).
     - On success, reload.
     - On acknowledgeFailure(r).kind === "superseded", reload and set the superseded banner.
     - On seat_denied, show ackSeatDenied.
     - On SERVICE_UNREACHABLE, call learningProfileAckOutbox.enqueue(…revisionId…), then refreshQueued, which renders SyncPendingBadge.
   - Show dead letters with reason superseded as the superseded banner.
   - Request changes opens the Modal note sheet copied from ParentBrainProfile (TextInput maxLength 2000, required note, draft kept until success). There is no level field anywhere.
   - Hide acknowledge controls when guardianReviewStatus !== "pending", mirroring web, and show the receipt instead.
   - Call startOutboxAutoFlush() on mount.

6. **Tablet.** Use the `tablet` prop (App ≥820 via useWindowDimensions). Render a two-column row: a left summary column (learner, the four area rows with coverage chips, governance) and a right card grid (width "48%"). Do not use an inner ScrollView or scrollTo, because the shell ScrollView owns scrolling. Rail rows can toggle or expand the matching card, or be static; this needs design sign-off. Add "learning-profile" to WIDE_SCREENS in App.tsx:162.

7. **Routing.**
   - routeParity.ts:170 becomes `"learners/[learnerId]/learning-profile": { mobileScreen: "learning-profile", component: "LearningProfile" },`. Update the comment at :167-169 and drop parity-collapse-ok. Leave the memories row unchanged.
   - destinationContracts.ts: add the LearningProfile contract. Its evidence strings must match the literal source substrings.
   - App.tsx: add `import { LearningProfile } from "@mobile/screens/LearningProfile";` and the branch `role === "parent" && screen === "learning-profile" ? <LearningProfile tablet={tablet} /> :` next to brain-profile at :451.
   - LearnerDetail.tsx: after the edit button (:195), add a parent-only Pressable with label `useTranslations("parent.learnerProfile.tabs")("learningProfile")` and handler `navigate("learning-profile", { detail: { kind:"learner", id, title: name }, intent: navIntent({ canonicalPath: `/parent/learners/${id}/learning-profile`, role: "parent", screen: "learning-profile", params: { learnerId: id }, parentDestination: "learner-detail" }) })`.

8. **Optional hardening.**
   - In read-parity.test.ts REQUIRED_READS add "LearningProfile.tsx": ["api.getLearner"].
   - In check-route-intent-contract.mjs CAPABILITY_EQUIVALENCE add {id:"learning-profile-acknowledge", route:"parent/learners/[learnerId]/learning-profile", web:["apps/web/src/components/parent/learning-profile/FamilyLearningProfileView.tsx","acknowledgeProfileRevision("], mobile:["apps/mobile/src/screens/LearningProfile.tsx","acknowledgeProfileRevision("]}.
   - Add a Maestro flow if the E2E journey matrix needs one.

9. **Verification.** Run every command in the tests section, then report the results and the 5 focus-* failures that predate this work.

10. **Out of scope or blocked.** List these separately in the PR:
    - Native care-team RoleScopedPlacementSummary (P05)
    - Native learner DiscoveryProgress (P01)
    - Real point values (P02)
    - Speech/SEL sections and assessedAt (P03)
    - The governing-revision limit-10 fix and secondary guardians (P03/P05)
## risks
- **Session A dependency.** Native cannot compile or run its tests until the v2 types and model are reachable through @/ and the fragment keys are in apps/web/messages/en.json (and the other 9 locales for i18n:audit:strict). In tests, t() throws on missing keys. The fragment changes existing values: subjects.ela goes from "English Language Arts" to "ELA", and approvalKinds.measuredBody changes too. Web snapshots and tests may shift.
- **Point values never render.** The wire's exactGradeEquivalent is a string, while the slice and v2 precisionFor require a number, so points silently degrade. The existing web test fixture has a point "4.2" with no uncertainty or artifact. Under v2 it becomes band or none, which changes today's web behavior. Web and native must use one shared function so they cannot drift.
- **Wrong-learner detection is client-side.** The server returns 404 for an unknown learner, and the client turns every 404 into success(null), which renders as no-baseline. A roster that fails to load must fail closed (error state), not fetch. Secondary guardians may be missing from listLearnersForParent. That is the B8/P05 gap: a valid co-parent could see the wrong-learner state until P05 lands.
- **SecureStore limits.** SecureStore values are capped at about 2KB, and the IepCanonicalCache pattern stores everything under one key. Caching the full view can fail or be truncated on device. Cache a minimal projection per learner, and treat a failed put as "no offline copy". Offline data cannot prove current authorization: label it as last synced, disable acknowledge-now (queue only), and clear the cache on 401/403 and at sign-out. There is no grant-change hook on mobile.
- **Offline acknowledge replay.** A replay can hit 409 or 403 after reconnect. It must not show success. Surface the dead-letter as superseded, not a silent drop.
- **Tablet layout.** Nesting a ScrollView inside the shell ScrollView breaks the rail's scrollTo and the flex:1 panes. The two-pane design needs a deviation (no scroll-jump) or a shell change, which is out of scope. The app's tablet breakpoint is 820, not 768.
- **Gate details that are easy to miss:**
  - The screen file itself must call `api.getLearner(`, and must not call api.listLearnersForParent directly (strict api_drift).
  - The screen must be a named export in screens/LearningProfile.tsx.
  - Evidence strings must be literal substrings of the source.
  - Any `intent.query.revisionId` read must be declared in both queryKeys and optionalQuery.
  - Dynamic i18n keys must come from visible finite maps.
  - Raw enum rendering of dimension, skill or accessMode values is flagged by ui:backend-values.
- **Naming collision.** ParentBrainProfile's title is already "Learning profile" (parent.learnerProfile.brain.learningProfile). The new screen should title itself with headerTitle "{name}'s learning profile", or product should rename one of them.
- **Pre-existing failures.** ui:backend-values already fails with 18 web/platform-admin findings, and 5 focus-* node tests fail because packages/focus-contract is unbuilt. Neither is caused by this slice, but both will show up in gate runs.
## openQuestions
1. Should the deep link carry `?revisionId`? ROUTING.patch lists `revisionId: string?`, but the web page ignores search params. Adding it natively would need queryKeys ["revisionId"], optionalQuery ["revisionId"], and screen consumption: always show the server's governing revision, plus a banner when the link's revision differs. Recommendation: add it only in lockstep with the web page.
2. Tablet rail behavior inside the shell ScrollView: should rows filter or expand the matching card, or stay static? Or should native tablet two-pane (LP-RESPONSIVE-10 native) be deferred? This needs design sign-off.
3. Should Session A land the v2 types and model as *.v2.ts files (code-slices) or extend the existing files (22-FILE-MAP)? Native imports whichever lands; it has to be decided once.
4. How should precisionFor accept a point? Options are a finite numeric string exactGradeEquivalent (e.g. "5.5") or a new numeric estimate.value from P02. This is coordination between Session A and P02.
5. Is CommunicationProfile.accessMode a closed vocabulary (render through catalog keys) or free server text (render as data)? This decides the ui:backend-values classification.
6. Should Acknowledge offline be queued (handoff requirement) or disabled with an explanation? Queuing is implementable with the outbox pattern, but superseded dead-letters need product copy.
7. Do caregivers and co-parents get the native screen? Right now the parity row is parent-only and web has no caregiver learning-profile route. Secondary-guardian roster membership depends on P05.
8. Who owns the native care-team role-scoped summary (teacher/therapist BrainInsights, caregiver ParentBrain) and the native learner DiscoveryProgress? Neither is sliced in the handoff; they are blocked on P05 and P01 respectively.
