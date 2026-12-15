# Staff console design review (SD)

Read-only review of `apps/platform-admin` at `2ac66de66` against D1, D14 and D15. Nothing was built or run; contrast ratios are calculated from token values, not measured in a browser. Routes below drop the `/platform` prefix.

## 1. Screen map

Legend. **Shell / parts:** `P/N` = rendered in `PlatformShell` (partly the D14 shell: grouped sidebar, palette, bell, profile; no rail toggle, no pins, no visible search field below 1536 px, G-11, G-14) and no `@aivo/admin-ui` part (no file under `src/app` or `src/components` imports it). `V2 N/N` = with `AIVO_PLATFORM_CONTROL_PLANE_V2` on, the page renders in `PlaneFrame`, which is not the D14 shell. **Older style:** first raw Tailwind hue or violet class in the route's own files; "tokens only" means none there (shared parts still apply). **States:** own states found in the route's files: L loading, E empty, U failed read shown as Unavailable, RO read-only, D service-refusal message. Every route also has the shared skeleton (`app/platform/loading.tsx`) and error boundary (`app/platform/error.tsx`); route-level denial is a silent redirect home on every page (SD-9). **Flag:** V2 = page changes with the control-plane flag, which is set in no manifest (off in production). **Sample:** "pattern" = the D14 pattern sample exists but not for this subject.

| Page | Pattern | Shell / parts | Older style | States | Flag | Approved sample |
| --- | --- | --- | --- | --- | --- | --- |
| / (home) | Home | P/N; V2 N/N | `dashboard/AttentionCenter.tsx:18` text-red-700, bg-red-50 | L E U RO | V2 | yes, platform.html |
| /access | Queue + form | P/N; V2 N/N | `OperatorLifecyclePanels.tsx:23` text-red-700 | E U D | V2 | pattern, queue.html |
| /ai-governance | Queue | P/N | tokens only | E U RO | - | pattern |
| /audit | Queue | P/N | tokens only | E U RO | - | pattern |
| /billing | Queue | P/N | `OrdersQueuePanel.tsx:211` text-red-700 | L E U RO | - | pattern |
| /billing/recovery | Queue | P/N | `RecoveryClient.tsx:120` border-amber-300 | L E U RO | - | pattern |
| /billing/service-cost | Queue | P/N | `ServiceCostDetailClient.tsx:316` bg-aivo-primary button | L E U RO D | - | pattern |
| /billing/service-cost/[periodId] | Record | P/N | `[periodId]/page.tsx:17` border-amber-300 | L E U RO D | - | no |
| /collaboration-limits | Settings | P/N | `CollaborationLimitsClient.tsx:212` bg-emerald-50 | L U RO | - | pattern, settings.html |
| /compliance | Queue | P/N | `page.tsx:61` text-aivo-primary | L E U RO | - | pattern |
| /config | Settings | P/N | `ConfigClient.tsx:58` focus:border-aivo-primary-light | L E U RO D | - | pattern |
| /content | Queue | P/N | `ContentQualificationNotice.tsx:4` border-amber-200 | L E U RO | - | pattern |
| /content/[packId] | Record + approval | P/N | tokens only | U RO D | - | no |
| /content/sufficiency | Queue | P/N | `ContentSufficiencyClient.tsx:213` bg-red-50 | L E U D | - | pattern |
| /content/sufficiency/[scopeId] | Record | P/N | as parent | L E U D | - | no |
| /continuity | Queue | P/N | `PlatformContinuityClient.tsx:184` border-red-300 | L E U | - | pattern |
| /continuity/transitions/[id] | Record + approval | P/N | `ContinuityTransitionClient.tsx:116` border-red-300 | L E U D | - | no |
| /corrections | Queue | P/N | `CorrectionsClient.tsx:268` text-red-700 | L E U RO | - | pattern |
| /corrections/[incidentId] | Record | P/N | `CorrectionDetailClient.tsx:294` border-amber-200 | L E U RO D | - | no |
| /coupons | Queue + form | P/N | `CouponsClient.tsx:286` border-amber-200 | L E U RO | - | pattern |
| /coupons/campaigns | Form (editor) | P/N | `CampaignsClient.tsx:181` border-sky-200 | L E U RO D | - | no |
| /curriculum-mappings | Form (editor) | P/N | `CurriculumMappingsClient.tsx:186` text-emerald-700 | E U RO | - | no |
| /curriculum-ops | Queue | P/N | `SourceRegistryClient.tsx:184` border-amber-200 | L E U RO | - | pattern |
| /denied | State | P/N | tokens only | D | - | no |
| /emails | Queue | P/N | tokens only | E U RO | - | pattern |
| /exports | Form (wizard) | P/N | `ExportsClient.tsx:129` bg-aivo-primary button | L E U RO | - | no |
| /feature-flags | Settings | P/N | tokens only | E U RO | - | pattern |
| /focus-ops | Queue | P/N | `FocusOpsClient.tsx:357` focus:border-aivo-primary-light | E U RO | - | pattern |
| /generation-health | Home-type figures | P/N | `page.tsx:111` text-amber-800 | E U | - | parts only |
| /impersonation | Queue | P/N | `ImpersonationClient.tsx:88` bg-emerald-50 | E U RO | - | pattern |
| /impersonation/support-view-state | Record | P/N | tokens only | U RO | - | no |
| /integrations | Queue | P/N | `IntegrationsClient.tsx:238` text-emerald-700 | E U | - | pattern |
| /integrations/providers | Queue | P/N | `ProviderCatalog.tsx:209` text-red-700 | L E U | - | pattern |
| /integrations/providers/[id] | Form (editor) | P/N | `ProviderEditor.tsx:344` border-red-200 | L U | - | no |
| /intel | Pipeline | P/N; V2 N/N | tokens only | E U RO | V2 | pattern, pipeline.html |
| /intel/adaptive-health | Home-type figures | P/N; V2 N/N | tokens only | U RO | V2 | parts only |
| /intel/alerts | Queue | P/N; V2 N/N | `AlertsClient.tsx:76` border-amber-200 | E U RO | V2 | pattern |
| /intel/campaigns | Queue | P/N; V2 N/N | `campaigns/page.tsx:93` text-red-700 | E U RO | V2 | pattern |
| /intel/campaigns/[campaignId] | Record + approval | P/N; V2 N/N | `[campaignId]/page.tsx:136` text-red-700 | E U RO D | V2 | no |
| /intel/capabilities | Queue | P/N; V2 N/N | tokens only | U RO | V2 | pattern |
| /intel/datasets | Queue | P/N; V2 N/N | `datasets/page.tsx:93` text-red-700 | E U RO | V2 | pattern |
| /intel/deployments | Queue | P/N; V2 N/N | `deployments/page.tsx:78` text-red-700 | E U RO | V2 | pattern |
| /intel/evals | Queue | P/N; V2 N/N | `evals/page.tsx:116` text-red-700 | E U RO | V2 | pattern |
| /intel/licenses | Queue | P/N; V2 N/N | `LicensesCardsClient.tsx:326` text-red-700 | E U RO | V2 | pattern |
| /intel/policy | Settings | P/N; V2 N/N | `policy/page.tsx:72` text-red-700 | U RO | V2 | pattern |
| /intel/review | Queue | P/N; V2 N/N | `review/page.tsx:77` text-red-700 | E U RO | V2 | pattern |
| /intel/review/[diffId] | Record + approval | P/N; V2 N/N | `DiffReviewClient.tsx:255` text-red-700 | E U | V2 | no |
| /intel/sources | Queue | P/N; V2 N/N | `SourcesClient.tsx:294` text-red-700 | E U RO | V2 | pattern |
| /intel/state-gallery | Reference | P/N; V2 N/N | tokens only | E RO | V2 | no |
| /intel/sync | Queue | P/N; V2 N/N | `SyncRunsClient.tsx:138` text-red-700 | E U RO | V2 | pattern |
| /item-bank | Queue + approval | P/N | tokens only | L E U RO | - | pattern |
| /jobs | Queue | P/N | tokens only | E U RO | - | pattern |
| /leads | Pipeline (built as a list) | P/N | `LeadsInboxClient.tsx:398` border-red-200 | L E U RO D | - | pattern, pipeline.html |
| /leads/[leadId]/deal | Record (deal) | P/N | `DealWorkspaceClient.tsx:235` text-red-700 | L E U RO | - | no |
| /leads/district-launch | Queue | P/N | tokens only (English only, SD-12) | L U D | - | pattern |
| /leads/district-launch/[dealId]/[orderId] | Form | P/N | tokens only (English only) | L E U | - | no |
| /leads/district-launch/.../readiness | Record | P/N | tokens only (English only) | L E U | - | no |
| /learners | Queue + record drawer | P/N; V2 N/N | `LearnerProfileDrawer.tsx:126` gradient #2E1065 to violet | L E U RO D | V2 | pattern |
| /learning/evidence | Queue | P/N | tokens only | L U | - | pattern |
| /model-readiness | Home-type figures | P/N | tokens only | E U RO | - | parts only |
| /notifications | Queue | P/N; V2 N/N | `NotificationsPageClient.tsx:18` bg-red-500 | L E U | V2 | pattern |
| /pad-waitlist | Queue | P/N | `PadWaitlistClient.tsx:85` bg-emerald-50 | L E U RO D | - | pattern |
| /pilots | Queue + form | P/N | `PilotsClient.tsx:27` hex palette #7C3AED, #06B6D4 | E U RO | - | pattern |
| /privacy/jobs | Queue | P/N | tokens only | L E U RO D | - | pattern |
| /privacy/requests | Queue | P/N | `PrivacyRequestsClient.tsx:119` text-aivo-primary | L E U | - | pattern |
| /privacy/requests/[id] | Record | P/N | `RequestDetailClient.tsx:120` text-amber-700 | L U | - | no |
| /provision | Form (wizard) | P/N | `ProvisionWizard.tsx:43` bg-emerald-100 | RO | - | no |
| /seats | Queue | P/N | `SeatsClient.tsx:54` bg-rose-500 | E U RO | - | pattern |
| /security | Queue | P/N | tokens only | E U RO | - | pattern |
| /settings | Settings | P/N | `SettingsClient.tsx:172` border-amber-200 | E U RO | - | pattern |
| /status | Form (editor) | P/N | `StatusPageClient.tsx:93` border-red-200 | E U RO D | - | no |
| /subscriptions | Queue | P/N | tokens only | E U RO | - | pattern |
| /support | Queue + record drawer | P/N | `SupportClient.tsx:196` border-red-200 | L E U RO D | - | pattern; thin D1 case sample |
| /system-health | Home-type figures | P/N | `system-health/page.tsx:28` bg-emerald-500 | U | - | parts only |
| /tenants | Queue + record drawer | P/N; V2 N/N | `TenantDrawer.tsx:97` text-amber-700 | L E U RO | V2 | pattern |
| /tenants/deployments | Pipeline (built as a list) | P/N | `DeploymentsClient.tsx:81` bg-red-50 | L E U RO D | - | pattern, pipeline.html |
| /tenants/deployments/[deploymentId] | Record | P/N | `DeploymentDetailClient.tsx:115` bg-red-50 | L E U D | - | no |
| /tutor-ops | Queue | P/N | `TutorOpsClient.tsx:88` text-amber-700 | E U RO | - | pattern |
| /tutor-ops/[slug] | Record + approval | P/N | `TutorDetailClient.tsx:300` border-red-200 | E U RO | - | no |
| /tutor-ops/[slug]/traces/[traceId] | Record | P/N | tokens only | U | - | no |
| /login | Sign-in | no / no | `SignInForm.tsx:91` focus:ring-aivo-primary/20 (AU-7) | U | V2 | D15 draft only |
| /login/mfa | Sign-in | no / no | `MfaForm.tsx:282` border-red-200 | E | V2 | D15 draft only |
| Any route, SSO (workforce) session | Own console | no / no | `workforce.css:5` --purple #5d358f | L U | none | no |

`/e2e-render-error` is test-only (404 outside the fixture harness) and is left out.

## 2. Page types the staff journeys need with no approved sample

Approved: `design/samples/2026-12-admin/` (D14 Gate A: homes, shell, queue, pipeline, settings, parts, states) and `2026-12-clean/` (D1 Gate A). The D15 drafts in `2026-12-one-product/` are not approved (Phase B closed until the owner's gate, `lead-status.md:17`). `interaction-spec.md` specifies shell, KPI, charts, table, count tiles, board (section 11, names leads) and tabs only.

| Page type | Staff journeys | Approved sample | Interaction spec | Nearest draft |
| --- | --- | --- | --- | --- |
| Record detail (lead/deal, case, tenant) | sales, support, care, super | No. Only `2026-12-clean/operator-detail.html` (a case with fields, pre-D14, "too thin to build from", AD-18) | No | `2026-12-one-product/learner-record.html` |
| Activity timeline | all | No. Homes show a "Recent activity" list only | No | `iep-workspace.html#versions` |
| Form or editor (coupon, campaign, pilot, provider, deployment, status) | marketing, finance, sales, devops | No. `settings.html` is one setting per row, not a create or edit form | No | `data-entry.html`, `states.html` form states |
| Wizard (provision, export) | sales, super, compliance | No | No | No |
| Compose and log (email, call, note) | sales, support | No | No | `family-messages.html` |
| Stage pipeline for leads and deals | sales | Pattern only: `pipeline.html` is school rollout; no lead or deal stages | Section 11 names leads | No |
| Case conversation thread | support, care | No | No | `family-messages.html` |
| Approval step (reason, second approver, step-up) | finance, security, engineering, super | No | No | `iep-proposal.html` |
| Permission-denied and read-only states | all | No. `states.html` covers loading, empty, partial, stale, failed, suppressed | No | `access.html#role-denied` |
| Staff sign-in and MFA | all | No | No | `access.html#platform` |

## 3. The two consoles, and a third

- **Default (flag unset, the only one live).** Sign-in: `AuthScreenFrame` default branch (slate page, red band, 36 px icon; AU-7). Shell: `PlatformShell` (white sidebar, filled ink pill for the current item `PlatformSidebar.tsx:180`, red internal band `PlatformShell.tsx:89`). Pages as mapped above. It follows D1 through token remapping (`bg-ws-canvas` resolves to `#F9F8FE`, ink to `#28233F`, Inter, blue focus `globals.css:13,38-42`), with the divergences in SD-3 to SD-8. D14 puts the rebuilt home in this shell (`lead-status.md:720`).
- **V2 (`AIVO_PLATFORM_CONTROL_PLANE_V2="true"`, set in no manifest).** Sign-in: black brand panel with a contour engraving (`ControlLogin.module.css:13-23`, `ControlBrand.tsx`). Shell: `PlaneFrame` with a black rail (`PlaneFrame.module.css:23`), monospace upper-case captions (`:32`), white canvas. Colours come from `--admin-control-*`: rail `#0B0B0B`, ink `#101010`, rule `#D9D9D9`, canvas `#FFFFFF` (`tokens.css:392-400`), remapped over every brand and slate variable (`control-plane.css:2-90`). Home `CommandHome` at 13 px body (`Command.module.css:5`). This is a monochrome design of its own: no cool page, no violet-tinted ink, no violet selection. D14 left it out (`lead-status.md:720`), yet open PRs #578 to #590 continue the B-item service work the V2 surfaces wait on (`CONTROL_PLANE.md:49-55`).
- **Workforce console (SSO sessions, no flag).** `app/platform/layout.tsx:20-26` renders `WorkforceConsole` for any workforce session and ignores the route. It has its own stylesheet with raw hex (`workforce.css:2-9`: ink `#25233c`, page `#f7f7fb`, violet `#5d358f` as the submit colour `:201-205`) and no translation calls. The production overlay sets every `PLATFORM_SSO_*` value and the ACR (`overlays/production/kustomization.yaml:74-79`), so SSO is likely offered and lands here (Inferred: the JWT and service keys come from secrets not read).

**What it means for one product:** one staff member can meet three visual languages and two sign-in frames depending on a flag and a sign-in method. Every D1 or D14 change would have to be made three times, and three sets of baselines kept. See SD-1.

## 4. Findings

### Design system

**SD-1 (P1) Three staff consoles with three looks.** What: section 3 (`layout.tsx:20-26,33,45`). Who: every staff role. Fix: name `PlatformShell` as the one staff shell; move V2's records, scoped feed and intel wiring into `PlatformShell` pages built from D14 parts; retire `PlaneFrame`, the V2 sign-in branch and the monochrome remap; bring the workforce areas (approvals, refunds, reports, sessions) into the same shell and catalogue. Lane: Lead (flag and scope decision), Codex. Verified, except production SSO reachability (Inferred).

**SD-2 (P1) No staff page uses the D14 parts, and the app keeps a parallel kit.** What: `@aivo/admin-ui` is only declared (`package.json:17`, `next.config.mjs:16`). The app keeps `StatStrip`, `charts.tsx`, `AdminDataGrid`, `Badge` and its own primitives, two `ReadFailure` parts (`platform-admin-b/ReadFailure.tsx:7`, `CrossServiceRead.tsx:15`), shared dialog parts (`ConfirmDialog`, `Drawer`, `IntelConfirmDialog`, `TutorControlConfirm`, `StepUpDialog`) plus 15 page files with their own `role="dialog"` markup, and 21 local input styles (`const FIELD` and similar) with no shared field part. D14 Phase B plans only the home and the first use of each pattern. Who: all staff. Fix: a migration list for the other pages, page by page onto `admin-ui` (CountTiles, TableHeader, StatusPill, Board, Tabs, DashboardStates), plus field, dialog and record parts in the package. Lane: Codex, Lead (plan). Verified.

**SD-3 (P1) Violet is the mark colour and appears in many places per screen.** What: `violet`, `aivo-primary` and `plane-500/600` resolve to `--brand-600` `#7C3AED` (`tailwind.config.ts:62,85-95,123-161`; `tokens.css:78`), not D1's interface `#6331C8`. There are 285 violet-family class uses. Every secondary button is violet text and ring (`primitives/index.tsx:90-91`); 27 files draw violet filled buttons with white text (`ExportsClient.tsx:129`, `ServiceCostDetailClient.tsx:316`) while the primary primitive is ink. Avatars use a violet gradient (`PlatformSidebar.tsx:201`, `PlatformTopbar.tsx:199`), and the learner card is a `#2E1065` to violet gradient (`LearnerProfileDrawer.tsx:126`). Who: all staff. Fix: map interface violet to `--access-accent`; secondary actions to an ink outline; violet only for the selected item. Lane: Codex. Verified.

**SD-4 (P2) Status colours are raw Tailwind hues, not D1 status tokens.** What: 727 uses in 100 files (red, amber, emerald, sky, rose), including the `Badge` primitive (`primitives/index.tsx:65-69`). Shades vary page to page (amber-700 to amber-950), and `Card` gets a sky tint (`CampaignsClient.tsx:181`). The ratchet counts hex and focus utilities only (`check-design-ratchets.mjs:57-63`), so these are not counted. Contrast passes. Fix: status tokens in `Badge` and a `StatusPill` with an icon; add hue classes to the ratchet. Lane: Codex, Lead (gate). Verified.

**SD-5 (P1) Role chips show raw codes in colours that fail contrast.** What: the sidebar and profile menu print `meta.short` (`PLATFORM_SECOPS`, `PLATFORM_MKT`; `roles.ts:52-60`) as 12 px text in the team colour on an 8% tint (`PlatformSidebar.tsx:209-213`, `PlatformTopbar.tsx:214-216`). On white: sales `#F59E0B` 2.15:1, devops 2.43, care 2.49, finance 2.54, engineering 2.77, marketing 3.53, security 3.76, support 4.47. `ScopedBanner` prints the untranslated English `meta.label` (`app/platform/page.tsx:61`). Who: every role except super. Fix: catalogue role name in ink on a neutral chip. Lane: Codex. Verified (contrast calculated).

**SD-6 (P1) Type scale below the D14 floor.** What: 1,187 `text-xs` (12 px) and 855 `text-sm` (14 px) against 65 `text-base`. Buttons are 14 px (`primitives/index.tsx:98`), and the V2 home is 13 px. BRIEF rule 7 and the samples set body text at 16 px. Fix: 16 px body, 14 px metadata, in the shared parts. Lane: Codex. Verified.

**SD-7 (P1) The shared button is 40 px.** What: `BUTTON_BASE` `min-h-10` (`primitives/index.tsx:98`) sits on every page; 80 further controls are 32 to 40 px tall. G-11 to G-16 and G-21 track shell and grid controls only. Fix: 44 px in the primitive. Lane: Codex, Antigravity (test). Verified.

**SD-8 (P1) Forms fail boundary contrast and ask staff for IDs and JSON.** What: most of the 21 local field styles use `border-plane-200`, which resolves to `#E4E0EC` (`tokens.css:103`): 1.3:1 on white, against the 3:1 that WCAG 1.4.11 asks for (the samples use `#817D94`). Five inputs have a placeholder only (`CurriculumMappingsClient.tsx:145-149`). The deployment form asks for tenant, school, owner, contract and subscription IDs and four JSON blocks (`DeploymentsClient.tsx:93-105`). The case assignee is a free-text "Operator ID" (`SupportClient.tsx:548`). Who: devops, sales, support. Fix: a shared field part, pickers backed by lookup reads, and structured inputs in place of JSON; a form sample first. Lane: Codex, Devin (lookups), Antigravity. Verified.

**SD-9 (P1) Permission denied is not a state.** What: `requireConsole` redirects to `/platform` when the role lacks the page (`lib/auth/console.ts:75`). A staff member who follows a shared link lands on home with no message; `/platform/denied` is used only for unmapped roles and missing required permissions (`console.ts:53`, `lib/auth/session.ts:131`). This breaks the D15 honest-state rule. Fix: render a denied state in place (no redirect), naming who can grant access. Lane: Antigravity, Codex. Verified.

**SD-10 (P1) Record detail and timelines take four forms.** What: drawers (tenant `TenantDrawer.tsx`, case `SupportClient.tsx:495-610`, learner `LearnerProfileDrawer.tsx`), full pages (deal, correction, privacy request, pack, deployment, tutor), V2 `Records`, and workforce panels. Timelines mix events and comments and print sliced ISO times with no zone (`SupportClient.tsx:594,597`; `DealWorkspaceClient.tsx:361`). There is no approved record or timeline sample. Fix: a record-detail sample and pattern (header, facts, timeline, actions) before more detail pages are built. Lane: Codex, Antigravity (spec). Verified.

**SD-11 (P1) Pipelines are built as lists.** What: leads are cards with a per-row stage select (`LeadsInboxClient.tsx:537-641`); the deal's stages (quote, authorization, fulfilment, activation) have no stage view. `/tenants/deployments`, whose stages `pipeline.html` uses, is a list plus a JSON form (`DeploymentsClient.tsx:83-105`). BRIEF section 3 names leads as a first use of the pipeline. Fix: Board from `admin-ui` for leads and deployments. Lane: Codex. Verified; partly tracked (BRIEF section 3).

### Copy and terminology (item 4)

**SD-12 (P1) Staff copy outside the catalogue.** What: the catalogue is complete (7,089 keys in all ten locales), but these are hard-coded English: the whole workforce console (`workforce/tasks.tsx`, `access.tsx`, `governance.tsx`, `console.tsx`); the three district-launch pages with "OPS1", "OPS2" and "OPS3" eyebrows (`district-launch/page.tsx:8`, `[orderId]/page.tsx:11`, `readiness/page.tsx:10`), plus `ContractRegister.tsx` and `OrderHandoff.tsx`; `LessonContentReviewClient.tsx` (about 25 strings); "Brain Clone" (`LearnerProfileDrawer.tsx:127`); "Signed contracts" (`leads/page.tsx:27`); the role label in `ScopedBanner`. Who: non-English staff, and sales handoff in particular. Fix: catalogue keys in ten locales. Lane: Codex. Verified.

**SD-13 (P2) Internal jargon shown to staff.** What: 68 strings name services (`admin-svc`, `learning-svc`) and 10 say "BFF". Raw reason codes are upper-cased in red monospace on 11 intel pages (`intel/review/page.tsx:77`). Enums are shown with underscores swapped for spaces (32 places, for example `OrderHandoff.tsx:105`), and ISO strings are sliced as dates (56 places). The shell calls the product "control plane" (banner, tagline, crumb) and prints the current URL in the crumb (`WorkflowNav.tsx:48-52`). Copy cites the design doc ("The design asks for a 7-day window", `paA.generationHealth.theDesignAsksForA7Day`). The leads subtitle says "one canonical lead per request ... CRM handoff state". Fix: plain-language rewrite, localized dates, and reason codes behind a details toggle for engineering roles. Lane: Codex. Verified.

**SD-14 (P2) Mixed terms for the same thing.** What: people are "operator" (104 strings), "staff" (11) and "workforce" (4). Customers are "tenant" (149), "organization" (42), "district" (32) and "customer" (18). Sales uses "Sales inbox", lead, deal, "Deal & order", order, "Signed contracts", "Contract register" and "Implementation queue". Support uses "case" (40) and "ticket" (8); the export wizard shows "Case reference" or "Ticket reference" depending on the policy (`ExportWizard.tsx:321`), and placeholders say "Reason + ticket (e.g. SUP-2231)". "Pilot" is both a lead stage and a product. "Prospect" and "opportunity" are not used. Fix: a staff glossary in the catalogue, one term each. Lane: Codex. Verified.

### Accessibility basics (item 5)

**SD-15 (P2) Focus, tables and direction.** What: the focus ring is `#1649AD` everywhere via a global `!important` rule (`globals.css:38-42`), so the 102 `focus-visible:outline-action` or brand focus utilities are overridden. It is 2 px with a 2 px offset; the samples use 3 px and 3 px. Of 195 `<th>`, 139 have no `scope` and there are no row headers; `AdminDataGrid` uses `scope="col"`. There are 383 physical direction classes against 62 logical ones, so Arabic mirrors poorly (for example `LeadsInboxClient.tsx:458` `ml-auto`). Fix: 3 px ring, `scope` on all hand-built tables, logical properties. Lane: Codex, Antigravity. Verified (no browser run).

**SD-16 (P2) The internal-use band is undecided.** What: the default shell shows a red band on every page (`PlatformShell.tsx:89`). The approved platform sample has no band, AU-7's fix keeps it, and the D15 draft uses `#962A39`. Fix: one decision recorded with D14. Lane: Codex, Lead. Verified.

**SD-17 (P2) Approval steps take at least six forms.** What: `ConfirmDialog` with a reason, `StepUpDialog`, `IntelConfirmDialog`, `TutorControlConfirm` (second approver), workforce `Approvals` (`workforce/access.tsx:335`) and inline approvals in `LearnerProfileRevisions.tsx` and `ContinuityTransitionClient.tsx`. There is no sample or spec. Fix: one approval part (reason, second approver, step-up, receipt). Lane: Codex, Antigravity. Verified (behaviour not compared in a browser).

## 5. Already tracked elsewhere

- Platform sign-in, both frames: AU-7 (`evidence/one-product/auth.md:90`).
- The home switched on nowhere, and the wider flag: AD-14, AD-19; the D14 decision (`AIVO_PLATFORM_HOME_V3`, which no page reads yet).
- Shell behaviour and targets (rail, pins, drawer breakpoint, search hidden below 1536 px, bell, profile menu): G-11 to G-16.
- Charts, KPI direction, queue tables, static count tiles, no board, tabs: G-17 to G-23, AD-15, AD-17.
- No CI for the platform browser tests: AD-21.
- Hex and focus-utility counts for platform-admin: the `design-ratchets.json` ledger.
- Checkbox border `#E4E0EC`: AU-8 (consent only; SD-8 is the staff forms).
- "Nothing in apps/platform-admin imports the package yet": noted, not filed (`d14-phase-b-2026-12-14.md:251`).

## 6. Counts

P0: 0. P1: 11 (SD-1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12). P2: 6 (SD-4, 13, 14, 15, 16, 17). Total 17.
