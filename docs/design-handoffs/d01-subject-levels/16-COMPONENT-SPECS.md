# Component specs (sliced units — web React/TypeScript + React Native twins)

All web units live under `apps/web/src/components/parent/learning-profile/` unless noted, use `next-intl` keys from 17-COPY-DECK, Tailwind token classes (`text-ink`, `text-muted`, `border-default`, `bg-card`, `rounded-pill`, `shadow-card`, `bg-gradient-primary`), lucide icons, 44px+ targets, `focus-visible:ring-2 ring-primary ring-offset-2`, `motion-reduce` guards. No component computes a level, a band, a percentage or a date policy — everything renders server values.

## SubjectPlacementOverview
Props: `view: FamilyLearningProfileView` (2.0), `learnerName`, `onOpenEvidence(areaKey)`. Renders heading + 2×2 grid (`grid gap-3 sm:grid-cols-2`) of exactly four cards in fixed order Math · ELA · Speech · SEL. Unknown extra areas from the wire are ignored with a console warning (never rendered as a fifth tile). Empty `academicPlacements` for an area → the card renders its `not_started` body.

## SubjectPlacementCard (Math, ELA)
Props: `placement: FamilyAcademicPlacement`, `coverage: CoverageState`, `subdomains?: FamilyAcademicPlacement[]` (ELA), `evidence`, `stale?`, `tutorName`, `color`, `onOpenEvidence`. Layout (1a): header row (10px dot in area color, name 14/800, "with Nova" 11.5 muted-faint, coverage chip right) → `PlacementPrecisionLabel` → `dl` rows: Curriculum target · Independent performance (+note) · With supports (+note) · Instructional starting point (highlighted `bg-primary/5` row, `text-primary-dark` label) → optional "Inside ELA — measured separately" rows with per-row `PlacementPrecisionLabel` short form → Evidence line → stale note (amber, clock) → precision note (11.5 muted-faint) → "How Aivo uses this" panel (`bg-surface rounded-[12px]`) → link "See evidence and precision ›". Card: `rounded-[16px] border-default bg-card p-4 shadow-card`.
Invariants (unit-tested): band → never prints `exactGradeEquivalent`; point → prints uncertainty or falls back to band/unknown; supported value never replaces independent; missing subdomain → "Not yet measured", never the sibling's value.

## PlacementPrecisionLabel
Props: `calibration: "point"|"band"|"none"`, `hasUncertainty: boolean`, `artifactApproved: boolean`, `size: "chip"|"short"`. Output per 03-STATE-VOCABULARY. `point` requires `hasUncertainty && artifactApproved`; otherwise degrades to band/none. Copy suffix "(test-only contract)" comes from `calibration.artifact.scope === "test_only"`.

## CommunicationProfileCard
Props: `profile: CommunicationProfile | null`, `coverage`, `pending?: { reason: "deferred"|"inaccessible"|"unsupported"|"not_started", next: string }`. Assessed body: dimension `dl` rows, Access mode highlighted row (`bg-pink-50 text-[#BE185D]`), evidence line, note, "How Aivo uses this". Pending body (1b): dashed panel with mic-off icon, title, body, "What happens next", secondary CTA "Resume with the picture-based path". Never renders academic fields; `gradeEquivalent` only when the measure supports it.

## SELProfileCard
Props: `profile: SELProfile | null`, `coverage`, `pendingNote?`. Sections: Strengths (emerald pill chips), Skills (`dl` rows; conflict chip "Sources differ" + both descriptions), Sources & context (role · setting · date rows), pending note (amber), Supports that help (violet pill chips), note "Described, not scored…", "How Aivo uses this". No numeric field exists in props by type.

## DiscoveryBundleProgress
Props: `discovery: DiscoveryBundle`, `onResume?`. Header + status chip; 4-column grid of section tiles (`bg-surface rounded-[12px]`, 3px top border in area color, state chip, detail); footer with pause icon + copy + "Resume Discovery" ghost pill when `resumable`. Web collapses to 2 columns under 640px; native renders rows.

## SubjectEvidenceDrawer
Props: `areaKey`, `view`, `open`, `onClose`. Right-side dialog (`role=dialog aria-modal`, focus trapped, Esc closes, returns focus to the opening link), 520px on desktop / full-sheet under 768px. Sections (1d): measured values (big Fredoka numerals only for point/band values), what the numbers mean, independent vs with supports table, evidence list (counts + dates; skipped/inaccessible listed as "not counted as wrong"), "How Aivo uses this" with field anchors, footer note "Nothing in this drawer can be edited by a parent, teacher or therapist."

## ProfileRevisionBanner
Props: `kind: "newerPending"|"superseded"|"changesRequested"|"offline"|"degraded"`, `version?`, `syncedAt?`. Amber (`border-amber-200 bg-amber-50 text-amber-900`) for governance, `--session-offline-*` tokens for offline, `role=status`.

## RoleScopedPlacementSummary
Props: `summary: RoleScopedPlacementSummaryDTO`, `role: "teacher"|"therapist"|"caregiver"`, `inputHref`. Teacher (1h): 5-column table Area · Class target · Start practice at · Supports in class · Evidence; Speech/SEL show "— no grade" / "— communication profile" / "— skills & supports" in the numeric columns. Therapist (1i): discipline block first, academic access context, locked rows from `omitted[]`. Caregiver (1j): four support tiles + strengths + locked row; no levels. Footer sentence names what the projection omits. Uses `Card` primitive (`rounded-card border-subtle shadow-card p-6`).

## Native twins (`apps/mobile/src/components/learning-profile/`)
`LearningProfileScreen` (1e/1f), `DiscoveryBundleProgressRN`, `SubjectPlacementCardRN` (collapsible, chevron rotates, `accessibilityState={{expanded}}`), `CommunicationProfileCardRN`, `SELProfileCardRN`, `PlacementPrecisionLabelRN`, `ProfileRevisionBannerRN`. Styles from `@mobile/theme` (`C`, `FONT.adult/adultBold`, `RADIUS`); targets 48dp; acknowledge/request-changes go through the existing outbox pattern when offline (pinned to `revisionId`).
